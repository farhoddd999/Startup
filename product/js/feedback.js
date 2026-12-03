// Tester feedback. Hearth has no server and sends nothing by itself: the tester
// picks a face, a few words or a voice message, sees exactly what will be sent,
// then shares it through their phone's own share sheet, email, or copy/paste.

import { h, icon, toast } from './ui.js';
import { t, getLang } from './i18n.js';
import { getState } from './store.js';
import { speak, stopSpeaking, recognitionAvailable, listeningWay } from './voice.js';
import { workingStep } from '../engine/learner.js';
import { BUILD, FEEDBACK_TO, CHANNEL } from './config.js';
import { openMic } from './mic.js';
import { nativeShareFile, nativeShareText } from './native.js';

const FACES = [['good', '😊'], ['okay', '😐'], ['hard', '😟']];
const CHIPS = ['helped', 'hear', 'hard', 'easy', 'child', 'confusing', 'broke'];
const MAX_VOICE_MS = 120000;

/** A short, non-identifying description of the device: platform and browser. */
export function deviceLabel(ua = navigator.userAgent) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad|Macintosh.*Mobile/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const v = re => (re.exec(ua) || [])[1];
  const br = v(/SamsungBrowser\/(\d+)/) ? `Samsung Internet ${v(/SamsungBrowser\/(\d+)/)}`
    : v(/EdgA?\/(\d+)/) ? `Edge ${v(/EdgA?\/(\d+)/)}`
    : v(/(?:CriOS|Chrome)\/(\d+)/) ? `Chrome ${v(/(?:CriOS|Chrome)\/(\d+)/)}`
    : v(/(?:FxiOS|Firefox)\/(\d+)/) ? `Firefox ${v(/(?:FxiOS|Firefox)\/(\d+)/)}`
    : v(/Version\/(\d+)[^]*Safari/) ? `Safari ${v(/Version\/(\d+)[^]*Safari/)}` : 'other browser';
  const standalone = matchMedia?.('(display-mode: standalone)').matches || navigator.standalone ? ', home-screen app' : '';
  return `${os} · ${br}${standalone}`;
}

/** Practice summary a tester can choose to add. Counts only: no names, no audio, no words. */
export function practiceSummary(st = getState()) {
  const hist = st.history || [];
  const practice = hist.filter(x => x.mode === 'practice').length;
  const story = hist.filter(x => x.mode === 'story').length;
  const pictures = hist.filter(x => x.mode === 'pictures').length;
  const helped = hist.reduce((n, x) => n + (x.q?.helped || 0), 0);
  const words = hist.reduce((n, x) => n + (x.words || 0), 0);
  const days = new Set(hist.map(x => new Date(x.at).toDateString())).size;
  return `Practice sessions: ${practice} · Story times: ${story} · Picture nights: ${pictures} · Days used: ${days} · Words read: ${words} · Words with a hint: ${helped} · Working on step ${workingStep(st.learner)} of 40`;
}

export function composeFeedback({ face, chips = [], text = '', voice = false, summary = false, where = '' }, st = getState()) {
  const lines = ['Hearth tester feedback', ''];
  if (face) lines.push(`Feeling: ${t(`fb_${face}`)}`);
  if (chips.length) lines.push(`Notes: ${chips.map(c => t(`fb_c_${c}`)).join('; ')}`);
  if (text.trim()) lines.push('', text.trim().slice(0, 4000), '');
  if (voice) lines.push('Voice message: attached');
  if (summary) lines.push(practiceSummary(st));
  lines.push('', '—',
    `App: Hearth ${BUILD.version} · build ${BUILD.build} (${BUILD.date})`,
    ...footer(where, st));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** How Hearth follows this tester, in words the team can match to a problem. */
export function listeningLabel(st = getState()) {
  if (st.settings.mic !== 'voice') return st.settings.mic;
  const way = listeningWay(st.settings);
  if (way === 'local') return 'voice, private listening (the browser’s own, on the device)';
  if (way === 'phone') return 'voice, private listening (Hearth’s speech pack, on the phone)';
  if (way === 'cloud') return 'voice, browser speech service';
  return recognitionAvailable() ? 'voice, not ready yet, so tap' : 'voice, nothing to listen with yet, so tap';
}

/** The lines at the bottom of every message: build, screen, language, device. Never names. */
export function footer(where, st = getState()) {
  const code = cleanCode(st.settings.testerCode);
  return [
    code ? `Tester: ${code}` : null,
    `App: Hearth ${BUILD.version} · build ${BUILD.build} (${BUILD.date})`,
    `Screen: ${where || 'settings'} · Language: ${getLang()} · Follows by: ${listeningLabel(st)}`,
    `Device: ${deviceLabel()}`,
  ].filter(Boolean);
}

/** Tester codes are short labels like P03, never names. */
export const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8);

/**
 * A voice message, for testers who would rather talk than write.
 * Returns { el, blob, stop, cleanup, file(name) }; el is null where the phone can't record.
 */
export function voiceRecorder({ onChange, label = t('fb_voice'), sub = t('fb_voice_sub') } = {}) {
  const can = 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;
  const box = h('div.fb-voice');
  let blob = null, recorder = null, timer = null, url = null;
  function draw(state = blob ? 'done' : 'idle') {
    box.innerHTML = '';
    if (state === 'rec') {
      box.append(h('button.btn.primary.fb-rec.live', { type: 'button', onclick: stop }, icon('record'), h('span.grow', t('fb_stop'))));
      return;
    }
    if (state === 'done') {
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      box.append(
        h('div.fb-recorded', icon('check'), h('span', t('fb_recorded'))),
        h('audio', { controls: true, src: url, preload: 'metadata' }),
        h('p.note.voice-child', t('voice_listen_first')),
        h('button.btn.ghost', { type: 'button', onclick: start }, icon('record'), h('span.grow', t('fb_again'))),
      );
      return;
    }
    box.append(h('button.btn.ghost.fb-rec', { type: 'button', say: label, onclick: start }, icon('mic'), h('span.grow', label, h('span.sub', sub))));
  }
  async function start() {
    stopSpeaking();
    try {
      const mic = await openMic();   // the shared microphone (see mic.js)
      const chunks = [];
      recorder = new MediaRecorder(mic.stream);
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        mic.close();
        clearTimeout(timer);
        if (chunks.length) blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
        recorder = null;
        draw();
        onChange?.();
      };
      recorder.start();
      timer = setTimeout(stop, MAX_VOICE_MS);
      draw('rec');
    } catch { toast(t('no_mic')); draw(); }
  }
  function stop() { try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch { /* ignore */ } }
  if (can) draw();
  const ext = () => ((blob?.type || '').includes('mp4') ? 'm4a' : (blob?.type || '').includes('ogg') ? 'ogg' : 'webm');
  return {
    el: can ? box : null,
    get blob() { return blob; },
    get url() { return url || (blob && (url = URL.createObjectURL(blob))); },
    stop,
    cleanup() { stop(); if (url) URL.revokeObjectURL(url); },
    file(name = 'hearth-feedback') { return blob && new File([blob], `${name}-${new Date().toISOString().slice(0, 10)}.${ext()}`, { type: blob.type || 'audio/webm' }); },
  };
}

/**
 * The send buttons: the phone's share sheet first, then email, or copy.
 * compose() returns the exact text; nothing is sent until the person taps.
 */
export function sendButtons({ subject, compose, voice = null, fileName = 'hearth-feedback', hasContent = () => true, onDone }) {
  const dl = h('div.fb-dl');
  const offerVoiceDownload = () => {
    if (!voice?.blob || dl.firstChild) return;
    const f = voice.file(fileName);
    dl.append(h('a.btn.ghost', { href: voice.url, download: f.name }, icon('record'), h('span.grow', t('fb_save_voice'))));
  };
  async function send() {
    if (!hasContent()) { toast(t('fb_empty')); return; }
    const text = `${compose()}\n\nTo: ${FEEDBACK_TO}`;
    const file = voice?.file(fileName);
    // iPhone app: iOS's share sheet (with the voice message as a file, if there is one)
    if (file ? await nativeShareFile(file, file.name, { title: subject(), text }) : await nativeShareText(subject(), text)) return onDone?.();
    try {
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ title: subject(), text, files: [file] }); return onDone?.(); }
      if (navigator.share) { await navigator.share({ title: subject(), text }); if (file) offerVoiceDownload(); return onDone?.(); }
    } catch (err) { if (err?.name === 'AbortError') return; }
    email();
  }
  function email() {
    if (!hasContent()) { toast(t('fb_empty')); return; }
    if (voice?.blob) offerVoiceDownload();
    location.href = `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(compose() + (voice?.blob ? '\n\n(Please attach the voice message you saved.)' : ''))}`;
    onDone?.();
  }
  async function copy(btn) {
    if (!hasContent()) { toast(t('fb_empty')); return; }
    try { await navigator.clipboard.writeText(`${compose()}\n\nTo: ${FEEDBACK_TO}`); btn.querySelector('.grow').textContent = t('fb_copied'); setTimeout(() => { btn.querySelector('.grow').textContent = t('fb_copy'); }, 1800); onDone?.(); }
    catch { toast(t('fb_copy_failed')); }
    if (voice?.blob) offerVoiceDownload();
  }
  const copyBtn = h('button.btn.ghost', { type: 'button', onclick: () => copy(copyBtn) }, h('span.grow', t('fb_copy')));
  return [
    h('button.btn.primary.fb-send', { type: 'button', onclick: send }, h('span.grow', t('fb_send')), icon('next')),
    h('div.fb-row', h('button.btn.ghost', { type: 'button', onclick: email }, h('span.grow', t('fb_email'))), copyBtn),
    dl,
  ];
}


export function openFeedback({ where = '' } = {}) {
  stopSpeaking();
  const st = getState();
  const sel = { face: null, chips: new Set(), summary: false };

  const close = () => { voice.cleanup(); stopSpeaking(); back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const faces = h('div.fb-faces', { role: 'group', 'aria-label': t('fb_title') }, FACES.map(([id, emo]) =>
    h('button.fb-face', { type: 'button', 'aria-pressed': 'false', say: t(`fb_${id}`), 'data-face': id, onclick: () => {
      sel.face = sel.face === id ? null : id;
      [...faces.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.face === sel.face)));
      refresh();
    } }, h('span.e', { 'aria-hidden': 'true' }, emo), h('span', t(`fb_${id}`)))));

  const chips = h('div.chips', CHIPS.map(id => h('button.chip-btn', { type: 'button', 'aria-pressed': 'false', 'data-chip': id, onclick: e => {
    sel.chips.has(id) ? sel.chips.delete(id) : sel.chips.add(id);
    e.currentTarget.classList.toggle('on', sel.chips.has(id));
    e.currentTarget.setAttribute('aria-pressed', String(sel.chips.has(id)));
    refresh();
  } }, t(`fb_c_${id}`))));

  const voice = voiceRecorder({ onChange: () => refresh() });
  const more = h('textarea.fb-text', { rows: 3, maxlength: 4000, placeholder: t('fb_more'), 'aria-label': t('fb_more'), oninput: () => refresh() });
  const sumToggle = h('button.toggle', { type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-label': t('fb_summary'), onclick: () => {
    sel.summary = !sel.summary;
    sumToggle.classList.toggle('on', sel.summary);
    sumToggle.setAttribute('aria-checked', String(sel.summary));
    refresh();
  } });
  const preview = h('textarea.fb-preview', { readonly: true, rows: 8, 'aria-label': t('fb_preview') });
  const thanks = h('p.fb-thanks', { hidden: true }, t('fb_thanks'));

  const current = () => ({ face: sel.face, chips: [...sel.chips], text: more.value, voice: !!voice.blob, summary: sel.summary, where });
  const hasContent = () => !!(sel.face || sel.chips.size || more.value.trim() || voice.blob);
  function refresh() { preview.value = composeFeedback(current(), st); }

  const back = h('div.sheet-backdrop', { onclick: e => { if (e.target === back) close(); } },
    h('div.sheet.fb-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fbTitle' },
      h('div.grab'),
      h('div.row', h('h3', { id: 'fbTitle', style: { flex: 1 } }, t('fb_title')),
        h('button.icon-btn', { type: 'button', 'aria-label': t('listen'), onclick: () => speak(t('fb_say')) }, icon('speaker')),
        h('button.icon-btn', { type: 'button', 'aria-label': t('close'), onclick: close }, icon('close'))),
      faces,
      chips,
      voice.el,
      more,
      h('div.set-row.fb-sum', h('div.txt', t('fb_summary'), h('small', t('fb_summary_sub'))), sumToggle),
      h('details.fb-details', h('summary', t('fb_preview')), preview),
      ...sendButtons({
        subject: () => `Hearth feedback${sel.face ? ` (${t(`fb_${sel.face}`)})` : ''}`,
        compose: () => composeFeedback(current(), st),
        voice, hasContent,
        onDone: () => { thanks.hidden = false; speak(t('fb_thanks')); },
      }),
      thanks,
      h('p.note', t('fb_note'), ' ', FEEDBACK_TO),
      h('p.fb-build', `${CHANNEL === 'test' ? `${t('test_version')} · ` : ''}${BUILD.version} · ${BUILD.build}`),
    ));
  refresh();
  document.body.append(back);
  if (st.settings.narrate) speak(t('fb_say'));
  back.querySelector('.fb-face')?.focus();
  return close;
}
