// Picture night: on nights when the words feel like too much, the parent tells the
// story from the pictures, in any language. Each page has a "look together" question
// made from what's in the picture, and the page's talk question. Every question can
// be heard, so nobody has to read them. Nothing is listened to or recorded.

import { h, icon } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { getState, update, storyRecord } from '../store.js';
import { speak, stopSpeaking } from '../voice.js';
import { renderScene } from '../art.js';
import { findStory, prepare } from '../stories.js';
import { readableCount } from './sky.js';
import { go } from '../router.js';
import { rememberSession } from './reader.js';

// Things in the pictures worth pointing at: [English, Spanish with its article, plural?, animal?]
const THINGS = {
  fox: ['fox', 'el zorro', 0, 1], dog: ['dog', 'el perro', 0, 1], pup: ['puppy', 'el perrito', 0, 1], cat: ['cat', 'el gato', 0, 1],
  owl: ['owl', 'el búho', 0, 1], hen: ['hen', 'la gallina', 0, 1], frog: ['frog', 'la rana', 0, 1], duck: ['duck', 'el pato', 0, 1],
  fish: ['fish', 'el pez', 0, 1], seal: ['seal', 'la foca', 0, 1],
  moon: ['moon', 'la luna'], sun: ['sun', 'el sol'], stars: ['stars', 'las estrellas', 1], hat: ['hat', 'el sombrero'], tub: ['bathtub', 'la bañera'],
  box: ['box', 'la caja'], log: ['log', 'el tronco'], boat: ['boat', 'el barco'], ship: ['ship', 'el barco'], bed: ['bed', 'la cama'],
  bowl: ['bowl', 'el tazón'], house: ['house', 'la casa'], rug: ['rug', 'la alfombra'], pan: ['pan', 'la sartén'], tree: ['tree', 'el árbol'],
  cake: ['cake', 'el pastel'], snowman: ['snowman', 'el muñeco de nieve'], rocket: ['rocket', 'el cohete'], ball: ['ball', 'la pelota'],
  cloud: ['cloud', 'la nube'], bag: ['bag', 'la bolsa'], rock: ['rock', 'la piedra'], rainbow: ['rainbow', 'el arcoíris'], towel: ['towel', 'la toalla'],
  oven: ['oven', 'el horno'], snowball: ['snowball', 'la bola de nieve'], earth: ['Earth', 'la Tierra'], window: ['window', 'la ventana'],
  hill: ['hill', 'la colina'], branch: ['branch', 'la rama'],
};

/** The "look together" question for one page, from what's in its picture. */
export function lookPrompt(scene, page, fam, lang = getLang()) {
  const es = lang === 'es';
  const items = (scene?.items || []).map(it => it[0]);
  const thing = items.find(n => THINGS[n]);
  if (thing) {
    const [en, esName, plural, animal] = THINGS[thing];
    const name = es ? esName : en;
    if (animal && page % 2 === 1) return t('pic_doing', { thing: name });
    return t(plural ? 'pic_find_pl' : 'pic_find', { thing: name });
  }
  if (items.includes('child') && fam.childName) return t('pic_child', { child: fam.childName });
  if (items.includes('grownup') && fam.grownup) return t('pic_grownup', { grownup: fam.grownup });
  return t('pic_see');
}

export function render(root, { id }) {
  const st = getState();
  const story = findStory(id);
  if (!story) { go('#/home'); return; }
  const P = prepare(story);
  const fam = st.family;
  const es = getLang() === 'es';
  root.classList.add('bedtime');
  let i = 0, showWords = false;
  const started = Date.now();

  const art = h('div.page-art.pic-art');
  const words = h('div.page-text.pic-words', { hidden: true, lang: 'en' });
  const wordsBtn = h('button.link-btn.pic-words-btn', { type: 'button', 'aria-expanded': 'false', onclick: () => {
    showWords = !showWords;
    words.hidden = !showWords;
    wordsBtn.setAttribute('aria-expanded', String(showWords));
    wordsBtn.lastChild.textContent = showWords ? t('pic_hide_words') : t('pic_show_words');
  } }, icon('book'), h('span', t('pic_show_words')));
  const prompts = h('div.pic-prompts', { 'aria-live': 'polite' });
  const dotsEl = h('div.pagedots');
  const backBtn = h('button.ctl', { type: 'button', say: t('back'), onclick: () => { if (i > 0) show(i - 1); } }, icon('back'), h('span', t('back')));
  const hearBtn = h('button.link-btn.pic-hear', { type: 'button', say: t('pic_hear_page'), onclick: () => speak(P.pages[i].text, { lang: 'en', rate: 0.85 }) }, icon('speaker'), h('span', t('pic_hear_page')));
  const nextBtn = h('button.ctl.next.ready', { type: 'button', say: t('next'), onclick: () => (i < P.pages.length - 1 ? show(i + 1) : finishNight()) }, h('span', t('next')), icon('next'));

  root.append(h('div.screen.reader.pictures',
    h('div.topbar',
      h('button.icon-btn', { type: 'button', 'aria-label': t('close'), say: t('close'), onclick: () => go('#/home') }, icon('close')),
      h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', flex: 1 } }, h('span.mode-chip', h('span.dot'), t('mode_pictures')), dotsEl),
      h('span', { style: { width: '48px' } })),
    art, prompts, words, h('div.pic-tools', hearBtn, wordsBtn),
    h('div.controls.pic-controls', backBtn, nextBtn)));

  const promptCard = (label, text, lang, ic) => h('div.talk.pic-q', icon(ic, 'ic ic-chat'),
    h('div', { style: { flex: 1 } }, h('b', label), h('span.talk-q', { lang }, text)),
    h('button.say-btn', { type: 'button', 'aria-label': `${t('listen')}: ${label}`, onclick: () => speak(text, { lang, rate: 0.95 }) }, icon('speaker')));

  function show(k) {
    stopSpeaking();
    i = k;
    const page = P.pages[k];
    art.innerHTML = renderScene(page.scene, fam.look, { title: page.text });
    words.textContent = page.text;
    dotsEl.innerHTML = '';
    P.pages.forEach((_, n) => dotsEl.append(h(`i${n === k ? '.on' : n < k ? '.done' : ''}`)));
    backBtn.disabled = k === 0;
    prompts.innerHTML = '';
    if (k === 0) prompts.append(h('p.pic-intro', t('pic_intro')));
    const lang = es ? 'es' : 'en';
    prompts.append(promptCard(t('pic_look'), lookPrompt(page.scene, k, fam), lang, 'star'));
    const talk = es && page.talkEs ? page.talkEs : page.talk;
    if (talk) prompts.append(promptCard(t('pic_talk'), talk, es && page.talkEs ? 'es' : 'en', 'chat'));
    if (k === P.pages.length - 1) prompts.append(promptCard(t('pic_talk'), t('pic_fav'), lang, 'sparkle'));
    nextBtn.querySelector('span').textContent = k === P.pages.length - 1 ? t('done') : t('next');
    window.scrollTo(0, 0);
  }

  function finishNight() {
    stopSpeaking();
    const today = new Date().toDateString();
    update(s => {
      const r = storyRecord(story.id);
      r.lastAt = Date.now();
      r.pictureNights = (r.pictureNights || 0) + 1;
      s.stats.nightDates ||= [];
      if (!s.stats.nightDates.includes(today)) { s.stats.nightDates.push(today); s.stats.nights += 1; }
      s.history.push({ at: Date.now(), id: story.id, mode: 'pictures', words: 0, q: { fluent: 0, effortful: 0, helped: 0, skipped: 0 }, ms: Date.now() - started, readable: readableCount(s.learner) });
      if (s.history.length > 400) s.history.shift();
    });
    rememberSession({ id: story.id, mode: 'pictures', words: 0, q: null, watch: [] });
    go(`#/done/${story.id}/pictures`);
  }

  show(0);
  if (st.settings.narrate) speak(t('pic_intro'));
  return () => stopSpeaking();
}
