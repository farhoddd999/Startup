// A story's recording: play it, send it or save it as one sound file, or delete it.
// The sound file is made on the phone and leaves it only when the parent sends it.
// Before that button, the sheet says plainly where the file can end up, and that a
// child's voice may be on it.

import { h, icon, toast } from './ui.js';
import { t } from './i18n.js';
import { getState, deleteStoryRecordings } from './store.js';
import { speak, stopSpeaking } from './voice.js';
import { personalize } from '../engine/text.js';
import { go, current } from './router.js';
import { makeStoryAudio, audioFileName, sizeLabel } from './voicefile.js';
import { nativeShareFile } from './native.js';

export function openRecording(story) {
  stopSpeaking();
  const st = getState();
  const vars = { grownup: st.family.grownup, child: st.family.childName };
  const pageCount = story.pages.length;
  let file = null, busy = false;

  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const status = h('p.rec-status', { role: 'status', 'aria-live': 'polite' });
  const sendBtn = h('button.btn.primary.rec-send', { type: 'button', say: t('rec_send'), onclick: send }, icon('next'), h('span.grow', t('rec_send'), h('span.sub', t('rec_send_sub'))));
  const saveLink = h('div.rec-save');

  async function makeFile() {
    if (file) return file;
    status.textContent = t('rec_making');
    const made = await makeStoryAudio(story.id, pageCount);
    if (!made) throw new Error('none');
    file = new File([made.blob], audioFileName(story.id), { type: 'audio/wav' });
    status.textContent = t('rec_ready', { size: sizeLabel(made.blob.size), min: Math.max(1, Math.round(made.seconds / 60)) });
    return file;
  }

  async function send() {
    if (busy) return;
    busy = true; sendBtn.disabled = true;
    try {
      const f = await makeFile();
      // No names travel with it: a plain title, and a file name made from the story and the date.
      if (await nativeShareFile(f, f.name, { title: t('rec_share_title') })) return;   // iPhone app
      if (navigator.canShare?.({ files: [f] })) {
        try { await navigator.share({ files: [f], title: t('rec_share_title') }); }
        catch (e) { if (e?.name !== 'AbortError') offerSave(f); }
      } else offerSave(f);
    } catch {
      status.textContent = t('rec_failed');
    } finally { busy = false; sendBtn.disabled = false; }
  }

  // Where the phone can't share files, save it instead (to Downloads or Files).
  function offerSave(f) {
    if (saveLink.firstChild) return;
    const url = URL.createObjectURL(f);
    saveLink.append(h('a.btn.ghost', { href: url, download: f.name }, icon('record'), h('span.grow', t('rec_save'), h('span.sub', f.name))));
  }

  async function remove() {
    if (!confirm(t('rec_delete_confirm'))) return;
    await deleteStoryRecordings(story.id);
    toast(t('rec_deleted'), 3000);
    close();
    go(current(), { replace: true });
  }

  const back = h('div.sheet-backdrop', { onclick: e => { if (e.target === back) close(); } },
    h('div.sheet.rec-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'recTitle' },
      h('div.grab'),
      h('div.row', h('h3', { id: 'recTitle', style: { flex: 1 } }, t('rec_title', vars)),
        h('button.icon-btn', { type: 'button', 'aria-label': t('listen'), onclick: () => speak(`${t('rec_about')} ${t('rec_privacy')}`) }, icon('speaker')),
        h('button.icon-btn', { type: 'button', 'aria-label': t('close'), onclick: close }, icon('close'))),
      h('p.rec-story', personalize(story.title, st.family)),
      h('button.btn.ghost', { type: 'button', say: t('rec_play'), onclick: () => { close(); go(`#/read/${story.id}/listen`); } }, icon('play'), h('span.grow', t('rec_play'))),
      h('p.rec-about', t('rec_about')),
      h('p.note.rec-privacy', icon('check'), ' ', t('rec_privacy')),
      sendBtn,
      status,
      saveLink,
      h('button.btn.ghost.rec-delete', { type: 'button', say: t('rec_delete'), onclick: remove }, icon('close'), h('span.grow', t('rec_delete'))),
    ));
  document.body.append(back);
  if (st.settings.narrate) speak(t('rec_about'));
  sendBtn.focus({ preventScroll: true });
  return close;
}
