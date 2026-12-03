// Tester check-in: five quick questions, one at a time, after a few nights of use
// (and any time from Settings). Every question can be read aloud and answered with
// a tap. Like feedback, nothing is sent by itself: the tester sees the exact message
// and sends it through their own share sheet, email, or copy. No names are included.

import { h, icon } from './ui.js';
import { t } from './i18n.js';
import { getState, update } from './store.js';
import { speak, stopSpeaking } from './voice.js';
import { footer, voiceRecorder, sendButtons, cleanCode } from './feedback.js';
import { CHANNEL } from './config.js';

/** Nights after which the check-in is offered: a first look, then about two weeks in. */
export const CHECKIN_AT = [3, 10];

export const QUESTIONS = [
  { id: 'easy', opts: [['easy', '😊'], ['okay', '😐'], ['hard', '😟']] },
  { id: 'sure', opts: [['more', '💪'], ['same', '😐'], ['less', '😟']] },
  { id: 'child', opts: [['loves', '😊'], ['okay', '😐'], ['not', '😟'], ['notyet', '🌙']] },
  { id: 'keep', opts: [['yes', '👍'], ['maybe', '🤔'], ['no', '👎']] },
];

export function checkinDue(st = getState()) {
  if (st.demo) return false;
  if (CHANNEL !== 'test' && !st.settings.testerCode) return false;   // the public app only asks invited testers
  const nights = st.stats?.nights || 0;
  const at = CHECKIN_AT[(st.checkins || []).length];
  return at !== undefined && nights >= at && nights >= (st.checkinSnooze || 0);
}

/** "Not now": ask again two nights later. */
export function snoozeCheckin() { update(s => { s.checkinSnooze = (s.stats?.nights || 0) + 2; }); }

/** The exact message. Questions in the tester's language, with short codes the team can count. */
export function composeCheckin({ answers = {}, change = '', voice = false, where = 'check-in' }, st = getState()) {
  const nights = st.stats?.nights || 0;
  const lines = [`Hearth check-in (${nights} ${nights === 1 ? 'night' : 'nights'} of stories)`, ''];
  QUESTIONS.forEach((q, k) => {
    const a = answers[q.id];
    lines.push(`${k + 1}. ${t(`ci_q_${q.id}`)}`, `   ${a ? t(`ci_${q.id}_${a}`) : t('ci_skipped')}  [Q${k + 1}=${a || '-'}]`);
  });
  lines.push(`5. ${t('ci_q_change')}`);
  if (change.trim()) lines.push(`   "${change.trim().slice(0, 2000)}"`);
  if (voice) lines.push('   Voice message: attached');
  if (!change.trim() && !voice) lines.push(`   ${t('ci_nothing')}  [Q5=-]`);
  lines.push('', '—', ...footer(where, st));
  return lines.join('\n');
}

export function openCheckin({ where = 'check-in' } = {}) {
  stopSpeaking();
  const st = getState();
  const answers = {};
  let step = 0;                       // 0 intro, 1-4 tap questions, 5 one change, 6 review
  const voice = voiceRecorder({ label: t('ci_say_it'), sub: t('ci_say_it_sub'), onChange: () => draw() });
  const change = h('textarea.fb-text', { rows: 3, maxlength: 2000, placeholder: t('ci_write_it'), 'aria-label': t('ci_q_change') });
  const code = h('input.small-input.ci-code', { id: 'ciCode', value: cleanCode(st.settings.testerCode), maxlength: 8, autocomplete: 'off', placeholder: 'P01', oninput: () => {
    update(s => { s.settings.testerCode = cleanCode(code.value); });
    if (preview) preview.value = message();
  } });
  let preview = null;
  const message = () => composeCheckin({ answers, change: change.value, voice: !!voice.blob, where }, getState());

  const close = () => { voice.cleanup(); stopSpeaking(); back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const body = h('div.ci-body', { 'aria-live': 'polite' });
  const title = h('h3', { id: 'ciTitle', style: { flex: 1 } }, t('ci_title'));
  let sayNow = '';
  const back = h('div.sheet-backdrop', { onclick: e => { if (e.target === back) close(); } },
    h('div.sheet.fb-sheet.ci-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ciTitle' },
      h('div.grab'),
      h('div.row', title,
        h('button.icon-btn', { type: 'button', 'aria-label': t('listen'), onclick: () => speak(sayNow) }, icon('speaker')),
        h('button.icon-btn', { type: 'button', 'aria-label': t('close'), onclick: close }, icon('close'))),
      body));

  const progress = () => h('div.ci-progress', h('span', t('ci_progress', { n: Math.min(step, 5), total: 5 })),
    h('div.progress-thin', h('i', { style: { width: `${Math.min(step, 5) * 20}%` } })));
  const nav = (...btns) => h('div.ci-nav', ...btns);
  const backBtn = () => h('button.btn.ghost', { type: 'button', onclick: () => { step -= 1; draw(true); } }, icon('back'), h('span.grow', t('back')));

  function draw(announce = false) {
    body.innerHTML = '';
    if (step === 0) {
      sayNow = `${t('ci_title')}. ${t('ci_intro')}`;
      body.append(h('p.ci-intro', t('ci_intro')),
        nav(h('button.btn.primary', { type: 'button', onclick: () => { step = 1; draw(true); } }, h('span.grow', t('ci_start')), icon('next'))));
    } else if (step <= QUESTIONS.length) {
      const q = QUESTIONS[step - 1];
      const question = t(`ci_q_${q.id}`);
      sayNow = `${question} ${q.opts.map(([a]) => t(`ci_${q.id}_${a}`)).join('. ')}.`;
      const opts = h('div.ci-opts', { role: 'group', 'aria-label': question }, q.opts.map(([a, emo]) =>
        h('button.fb-face.ci-opt', { type: 'button', 'aria-pressed': String(answers[q.id] === a), say: t(`ci_${q.id}_${a}`), 'data-a': a, onclick: () => {
          answers[q.id] = a;
          [...opts.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.a === a)));
          setTimeout(() => { step += 1; draw(true); }, 260);   // a moment to see the choice land
        } }, h('span.e', { 'aria-hidden': 'true' }, emo), h('span', t(`ci_${q.id}_${a}`)))));
      body.append(progress(), h('p.ci-q', question), opts,
        nav(backBtn(), h('button.btn.ghost', { type: 'button', onclick: () => { step += 1; draw(true); } }, h('span.grow', t('ci_skip')))));
    } else if (step === 5) {
      sayNow = `${t('ci_q_change')} ${t('ci_change_sub')}`;
      body.append(progress(), h('p.ci-q', t('ci_q_change')), h('p.muted', t('ci_change_sub')), voice.el, change,
        nav(backBtn(), h('button.btn.primary', { type: 'button', onclick: () => { step = 6; draw(true); } }, h('span.grow', t('next')), icon('next'))));
    } else {
      sayNow = `${t('ci_review')}. ${t('ci_review_sub')}`;
      preview = h('textarea.fb-preview', { readonly: true, rows: 10, 'aria-label': t('ci_review') });
      preview.value = message();
      const thanks = h('p.fb-thanks', { hidden: true }, t('ci_thanks'));
      body.append(
        h('p.ci-q', t('ci_review')), h('p.muted', t('ci_review_sub')),
        h('label.ci-code-row', { for: 'ciCode' }, h('span', t('ci_code')), code),
        preview,
        ...sendButtons({
          subject: () => `Hearth check-in${cleanCode(getState().settings.testerCode) ? ` (${cleanCode(getState().settings.testerCode)})` : ''}`,
          compose: message, voice, fileName: 'hearth-check-in',
          onDone: () => {
            update(s => { s.checkins.push({ at: Date.now(), nights: s.stats?.nights || 0 }); s.checkinSnooze = 0; });
            thanks.hidden = false; speak(t('ci_thanks'));
          },
        }),
        thanks,
        nav(backBtn()));
    }
    if (announce && getState().settings.narrate) speak(sayNow);
    body.querySelector('.ci-opt[aria-pressed="true"], .ci-opt, .btn.primary')?.focus({ preventScroll: true });
  }

  draw();
  document.body.append(back);
  if (st.settings.narrate) speak(sayNow);
  return close;
}

/** The card on the home screen when a check-in is due. */
export function checkinCard(onChange) {
  if (!checkinDue()) return null;
  const card = h('div.card.ci-card',
    h('div.ci-card-txt', h('b', t('ci_card')), h('span', t('ci_card_sub'))),
    h('div.two',
      h('button.btn.primary', { type: 'button', onclick: () => openCheckin({ where: 'home' }) }, h('span.grow', t('ci_start'))),
      h('button.btn.ghost', { type: 'button', onclick: () => { snoozeCheckin(); card.remove(); onChange?.(); } }, h('span.grow', t('ci_later')))));
  return card;
}

