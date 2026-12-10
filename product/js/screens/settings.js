// Settings: language, how Hearth follows you, quiet hints, program sharing, privacy.

import { h, icon, toast } from '../ui.js';
import { t, LANGS, setLang } from '../i18n.js';
import { getState, update, reset, recordingsSummary, deleteAllRecordings, isLocked } from '../store.js';
import { sizeLabel } from '../voicefile.js';
import { recognitionAvailable, requestMic, checkListening, privateListening, installPrivate, canListen } from '../voice.js';
import { speechPackSize, onSpeechProgress, removeLocalSpeech, onMobileData, packBundled } from '../speech-local.js';
import { tabbar } from './home.js';
import { go, back } from '../router.js';
import { openFeedback } from '../feedback.js';
import { openCheckin } from '../checkin.js';
import { canPrompt, isStandalone, onInstallChange } from '../install.js';
import { openInstall, isPhone } from '../install-sheet.js';
import { BUILD, CHANNEL, SITE_URL } from '../config.js';
import { applyComfort, downloadReminder, googleCalendarLink, saveBackup, chooseBackup, nativeReminder, isNative } from '../household.js';

const PROGRAMS = { 'RIVER-24': 'Riverside Family Center (demo)', 'LIB-OAK': 'Oakwood Public Library (demo)', 'HS-NORTH': 'Northside Head Start (demo)' };

export function render(root) {
  const st = getState();
  const toggle = (on, fn, label = '') => { const b = h(`button.toggle${on ? '.on' : ''}`, { type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': on ? 'true' : 'false', onclick: () => { fn(); b.classList.toggle('on'); b.setAttribute('aria-checked', b.classList.contains('on')); } }); return b; };
  const radio = h('div.radio', [['voice', t('mic_mode_voice')], ['tap', t('mic_mode_tap')], ['demo', t('mic_mode_demo')]].map(([id, label]) =>
    h(`button${st.settings.mic === id ? '.on' : ''}`, {
      onclick: async e => {
        if (id === 'voice' && !(canListen() && await requestMic())) { toast(t('no_mic')); return; }
        update(s => { s.settings.mic = id; });
        [...radio.children].forEach(c => c.classList.toggle('on', c === e.currentTarget));
      },
    }, label)));
  // private listening: what this device can do, the download, and the parent's choice about the browser's service
  const listen = h('div.set-group.listen-group');
  let packSize = '', offProgress = null;
  speechPackSize().then(n => { if (n) { packSize = sizeLabel(n); drawListen(); } });
  function drawListen() {
    offProgress?.(); offProgress = null;
    listen.innerHTML = '';
    if (!canListen()) { listen.append(h('div.set-row', h('div.txt', t('listen_title'), h('small', t('mic_none'))))); return; }
    const { status, kind } = privateListening();
    const pack = kind === 'phone';
    const small = h('small', { role: status === 'downloading' ? 'status' : null }, status === 'on' ? (pack ? t('listen_on_pack') : t('listen_on'))
      : status === 'download' ? (pack ? (packBundled() ? t('listen_dl_bundled') : t('listen_dl_pack', { size: packSize || t('size_about_30') })) : t('listen_dl'))
      : status === 'downloading' ? t('listen_downloading') : status === 'none' ? t('listen_none') : t('mic_checking'));
    const row = h('div.set-row.listen-row', h('div.txt', t('listen_title'), small));
    if (status === 'on') row.prepend(h('span.listen-ok', { 'aria-hidden': 'true' }, icon('check')));
    if (status === 'download') row.append(h('button.btn.dark.small-btn.listen-get', { type: 'button', onclick: () => {
      installPrivate(kind).then(async ok => {
        if (kind === 'browser') await checkListening('en-US', { fresh: true });
        toast(t(ok ? 'listen_ready' : 'listen_failed'), 4800);
        if (listen.isConnected) drawListen();
      });
      drawListen();
    } }, pack && packBundled() ? t('listen_set_up') : pack && packSize ? t('listen_get_size', { size: packSize }) : t('listen_get')));
    if (status === 'downloading' && pack) {
      offProgress = onSpeechProgress(({ loaded, total, unpacking }) => {
        if (unpacking) small.textContent = t('listen_unpacking');
        else if (total) small.textContent = t('listen_progress', { pct: Math.min(100, Math.round(loaded / total * 100)) });
      });
    }
    listen.append(row);
    if (status === 'download' && pack && onMobileData()) listen.append(h('p.note.mobile-data', t('listen_mobile_data', { size: packSize || t('size_about_30') })));
    if (status === 'on' && pack) {
      listen.append(h('div.set-row', h('div.txt', t('listen_remove'), h('small', t('listen_remove_sub'))),
        h('button.btn.ghost.small-btn.listen-remove', { type: 'button', onclick: async () => {
          if (!confirm(t('listen_remove_confirm'))) return;
          await removeLocalSpeech();
          toast(t('listen_removed'), 3600);
          drawListen();
        } }, t('remove'))));
    }
    if (status !== 'on' && recognitionAvailable()) {
      listen.append(h('div.set-row', h('div.txt', t('service'), h('small', t('service_sub'))),
        toggle(getState().settings.voiceService, () => update(s => { s.settings.voiceService = !s.settings.voiceService; }), t('service'))));
    }
  }
  drawListen();
  checkListening('en-US', { fresh: true }).then(() => drawListen());

  const code = h('input.small-input', { value: st.settings.program, placeholder: 'RIVER-24', maxlength: 12 });
  const joined = h('small');
  const showJoined = () => { const name = PROGRAMS[code.value.trim().toUpperCase()]; joined.textContent = name ? `${t('joined')}: ${name}` : t('settings_program_sub'); };
  code.oninput = () => { update(s => { s.settings.program = code.value.trim().toUpperCase(); }); showJoined(); };
  showJoined();

  // home-screen install: shown on phones (and where the browser offers it) until Hearth is installed
  const install = h('div.set-group', { hidden: true });
  const drawInstall = () => {
    install.innerHTML = '';
    install.hidden = isStandalone() || !(isPhone() || canPrompt());
    if (install.hidden) return;
    install.append(h('div.set-row',
      h('div.txt', t('install'), h('small', t('install_sub'))),
      h('button.btn.dark.small-btn', { type: 'button', say: t('inst_btn'), onclick: () => openInstall() }, t('inst_btn')),
    ));
  };
  drawInstall();
  const offInstall = onInstallChange(drawInstall);

  // reading comfort: bigger story text, slower read-aloud voice
  const choice = (cls, key, opts) => h(`div.seg.${cls}`, { role: 'group' }, opts.map(([id, label]) => {
    const on = (st.settings[key] || opts[0][0]) === id;
    return h(`button${on ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(on), onclick: e => {
      update(s => { s.settings[key] = id; });
      applyComfort();
      [...e.currentTarget.parentNode.children].forEach(c => { const me = c === e.currentTarget; c.classList.toggle('on', me); c.setAttribute('aria-pressed', String(me)); });
    } }, label);
  }));
  const comfort = h('div.set-group',
    h('div.set-row.col', h('div.txt', t('text_size')), choice('size-choice', 'textSize', [['m', t('size_m')], ['l', t('size_l')], ['xl', t('size_xl')]])),
    h('div.set-row.col', h('div.txt', t('voice_speed')), choice('pace-choice', 'speechPace', [['normal', t('speed_normal')], ['slow', t('speed_slow')]])));

  // bedtime reminder in the phone's own calendar
  const time = h('input.small-input', { id: 'remindTime', type: 'time', value: st.settings.remindTime || '19:30' });
  const gLink = h('a.btn.ghost.remind-google', { href: googleCalendarLink(time.value), target: '_blank', rel: 'noopener' }, h('span.grow', t('remind_add_g')));
  time.addEventListener('input', () => { update(s => { s.settings.remindTime = time.value; }); gLink.href = googleCalendarLink(time.value); });
  // In the iPhone app, a notification scheduled on the phone; on the web, the phone's own calendar.
  const nativeToggle = isNative() ? toggle(!!st.settings.remindOn, async () => {
    const on = !getState().settings.remindOn;
    const ok = await nativeReminder(time.value, on);
    if (on && !ok) { toast(t('remind_native_denied'), 6000); drawToggleOff(); return; }
    update(s => { s.settings.remindOn = on; });
    toast(on ? t('remind_native_on', { time: time.value }) : t('remind_native_off'), 4200);
  }, t('remind_native')) : null;
  function drawToggleOff() { nativeToggle?.classList.remove('on'); nativeToggle?.setAttribute('aria-checked', 'false'); }
  if (isNative()) time.addEventListener('change', () => { if (getState().settings.remindOn) nativeReminder(time.value, true); });
  const remind = h('div.set-group', h('div.set-row.col',
    h('div.txt', t('remind'), h('small', t(isNative() ? 'remind_native_sub' : 'remind_sub'))),
    h('label.remind-time', { for: 'remindTime' }, t('remind_time'), time),
    isNative()
      ? h('div.set-row.remind-native', h('div.txt', t('remind_native')), nativeToggle)
      : h('div.two', gLink, h('button.btn.ghost', { type: 'button', onclick: () => downloadReminder(time.value) }, h('span.grow', t('remind_add_file'))))));

  // recordings kept on this phone: how many, how much room, and a way to delete them all
  const recs = h('div.set-group.recs-group');
  function drawRecs({ stories, bytes }) {
    recs.innerHTML = '';
    const row = h('div.set-row.col', h('div.txt', t('rec_settings'),
      h('small', stories ? t(stories === 1 ? 'rec_settings_one' : 'rec_settings_some', { n: stories, size: sizeLabel(bytes) }) : t('rec_settings_none'))));
    if (stories) row.append(h('button.btn.ghost.rec-delete-all', { type: 'button', onclick: async () => {
      if (!confirm(t('rec_delete_all_confirm'))) return;
      await deleteAllRecordings();
      toast(t('rec_deleted_all'), 3000);
      drawRecs(await recordingsSummary());
    } }, icon('close'), h('span.grow', t('rec_delete_all'))));
    recs.append(row);
  }
  drawRecs({ stories: 0, bytes: 0 });
  recordingsSummary().then(drawRecs);

  // moving to another phone
  const move = h('div.set-group', h('div.set-row.col',
    h('div.txt', t('backup'), h('small', t('backup_sub'))),
    h('div.two', h('button.btn.ghost', { type: 'button', onclick: saveBackup }, h('span.grow', t('backup_save'))), h('button.btn.ghost', { type: 'button', onclick: chooseBackup }, h('span.grow', t('backup_load'))))));

  root.append(h('div.screen.with-tabs',
    h('h2', { style: { margin: '8px 0 16px' } }, t('settings')),
    h('button.btn.ghost.fb-open', { type: 'button', say: t('feedback'), onclick: () => openFeedback({ where: 'settings' }) },
      icon('chat'), h('span.grow', t('feedback'), h('span.sub', t('feedback_sub'))), icon('next')),
    CHANNEL === 'test' || st.settings.testerCode ? h('button.btn.ghost.ci-open', { type: 'button', say: t('ci_settings'), onclick: () => openCheckin({ where: 'settings' }) },
      icon('star'), h('span.grow', t('ci_settings'), h('span.sub', t('ci_settings_sub'))), icon('next')) : null,
    install,
    h('div.set-group',
      h('div.set-row', h('div.txt', t('settings_lang')), h('div.seg', LANGS.map(l => h(`button${st.family.lang === l.id ? '.on' : ''}`, { onclick: () => { setLang(l.id); update(s => { s.family.lang = l.id; }); root.innerHTML = ''; render(root); } }, l.label)))),
      h('div.set-row', h('div.txt', t('settings_narrate')), toggle(st.settings.narrate, () => update(s => { s.settings.narrate = !s.settings.narrate; }), t('settings_narrate'))),
    ),
    h('div.set-group', h('div.set-row', { style: { flexDirection: 'column', alignItems: 'stretch' } }, h('div.txt', t('settings_mic')), radio)),
    listen,
    h('div.set-group',
      h('div.set-row', h('div.txt', t('settings_whisper'), h('small', t('settings_whisper_sub'))), toggle(st.settings.whisperHints, () => update(s => { s.settings.whisperHints = !s.settings.whisperHints; }), t('settings_whisper'))),
    ),
    h('div.label', t('comfort')),
    comfort,
    remind,
    h('div.set-group',
      h('div.set-row', { style: { flexDirection: 'column', alignItems: 'stretch', gap: '8px' } }, h('div.txt', t('settings_program'), joined), code),
      h('div.set-row', h('div.txt', t('settings_share'), h('small', t('settings_share_sub'))), toggle(st.settings.share, () => update(s => { s.settings.share = !s.settings.share; }), t('settings_share'))),
    ),
    move,
    h('div.label', t('settings_privacy')),
    recs,
    h('p.note', t('privacy_note')),
    isLocked() ? h('p.note', '🔒 ', t('privacy_locked')) : null,
    h('div', { style: { height: '14px' } }),
    h('button.btn.ghost', { onclick: () => { if (confirm(t('reset_confirm'))) { reset(); go('#/welcome'); } } }, icon('back'), h('span.grow', t('settings_reset'))),
    h('p.set-links', h('a', { href: `${SITE_URL}/privacy-policy/`, target: isNative() ? '_blank' : null, rel: 'noopener' }, t('privacy_policy')), ' · ',
      h('a', { href: `${SITE_URL}/help/`, target: isNative() ? '_blank' : null, rel: 'noopener' }, t('help'))),
    h('p.fb-build', `${CHANNEL === 'test' ? `${t('test_version')} · ` : ''}Hearth ${BUILD.version} · build ${BUILD.build} · ${BUILD.date}`),
    tabbar('settings'),
  ));
  return () => { offInstall(); offProgress?.(); };
}
