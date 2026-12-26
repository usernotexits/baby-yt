import { FEEDS, band, hasBlockedWord, seconds } from './filter.js';
import * as api from './api.js';
import { state, save, hashPin, usedToday, timeUp } from './store.js';

const $ = s => document.querySelector(s);
const main = $('#main');
let player = null, timer = null, turn = 0;

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k !== null && k !== false));
  return n;
}
const btn = (text, onclick, cls = 'btn') => el('button', { type: 'button', textContent: text, onclick, className: cls });
const msg = text => el('p', { className: 'msg', textContent: text });
const clock = s => [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].filter((x, i) => i || x).map((x, i) => i ? String(x).padStart(2, '0') : x).join(':');
const slim = v => ({ id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, channelId: v.snippet.channelId,
  thumb: v.snippet.thumbnails?.medium?.url || '', len: seconds(v.contentDetails.duration) });

function card(v) {
  const done = Math.min(100, (state.progress[v.id] || 0) / (v.len || 1) * 100);
  return el('a', { className: 'card', href: '#watch/' + v.id },
    el('div', { className: 'thumb' },
      el('img', { src: v.thumb, alt: '', loading: 'lazy' }),
      el('span', { textContent: clock(v.len) }),
      el('i', { style: `width:${done}%` })),
    el('h3', { textContent: v.title }),
    el('small', { textContent: v.channel }));
}
const grid = list => list.length ? el('div', { className: 'grid' }, ...list.map(card)) : msg('No videos here yet.');

function stopPlayer() {
  clearInterval(timer);
  try { player?.destroy(); } catch {}
  player = null;
}

async function askPin() {
  const pin = prompt('Parent PIN');
  return pin !== null && await hashPin(pin) === state.pin;
}

function setup(editing = false) {
  stopPlayer();
  document.body.classList.add('setup');
  const input = (id, label, props) => el('label', {}, label, el('input', { id, ...props }));
  const form = el('form', { className: 'form' },
    el('h2', { textContent: editing ? 'Parent settings' : 'Welcome to Baby YT' }),
    el('p', { textContent: 'A parent should fill this in.' }),
    input('age', 'Child\'s age', { type: 'number', min: 2, max: 100, required: true, value: state.age ?? '' }),
    input('pin', editing ? 'New PIN (leave empty to keep)' : 'Make a 4 digit parent PIN', { type: 'password', inputMode: 'numeric', pattern: '\\d{4}', required: !editing }),
    input('limit', 'Daily watch limit in minutes (0 = no limit)', { type: 'number', min: 0, max: 1440, value: state.limit }),
    input('key', 'YouTube Data API key', { required: true, value: state.key, autocomplete: 'off' }),
    el('button', { className: 'btn main', textContent: 'Save' }),
    editing && btn('Unblock everything', () => { state.blocked = { videos: [], channels: [] }; save(); alert('Unblocked.'); }),
    editing && btn('Add 15 minutes today', () => { usedToday().sec = Math.max(0, usedToday().sec - 900); save(); }),
    editing && btn('Clear history', () => { state.history = []; state.progress = {}; save(); }));
  form.onsubmit = async e => {
    e.preventDefault();
    const age = Number($('#age').value);
    if (!(age >= 2 && age <= 100)) return;
    if ($('#pin').value) state.pin = await hashPin($('#pin').value);
    Object.assign(state, { age, key: $('#key').value.trim(), limit: Number($('#limit').value) || 0, cache: {} });
    save();
    document.body.classList.remove('setup');
    location.hash === '#home' ? route() : location.hash = '#home';
  };
  main.replaceChildren(form);
}

async function home(chip = 'All', query = '') {
  const mine = ++turn;
  const feeds = FEEDS[band(state.age)];
  const chips = el('nav', { className: 'chips' }, ...Object.keys(feeds).map(c => btn(c, () => home(c), c === chip && !query ? 'chip on' : 'chip')));
  const out = el('div', {}, msg('Loading…'));
  main.replaceChildren(chips, out);
  if (query && hasBlockedWord(query, state.age)) return out.replaceChildren(msg('That search is not allowed.'));
  try {
    const q = query || feeds[chip];
    let page = await api.search(q);
    if (mine !== turn) return;
    const list = el('div', { className: 'grid' }, ...page.items.map(v => card(slim(v))));
    const more = btn('Load more', async () => {
      more.disabled = true;
      try { page = await api.search(q, page.next); list.append(...page.items.map(v => card(slim(v)))); }
      catch (e) { alert(e.message); }
      more.disabled = false; more.hidden = !page.next;
    });
    more.hidden = !page.next;
    out.replaceChildren(page.items.length ? list : msg('Nothing safe found on this page.'), more);
  } catch (e) { if (mine === turn) out.replaceChildren(msg(e.message)); }
}

const toggle = (arr, item, same = x => x.id === item.id) => {
  const i = arr.findIndex(same);
  i < 0 ? arr.unshift(item) : arr.splice(i, 1);
  save();
  return i < 0;
};
function toggleBtn(key, item, on, off, same = x => x.id === item.id) {
  const b = btn(state[key].some(same) ? on : off, () => { b.textContent = toggle(state[key], item, same) ? on : off; });
  return b;
}

let ytReady;
const loadYT = () => ytReady ||= new Promise((ok, no) => {
  window.onYouTubeIframeAPIReady = ok;
  document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api', onerror: () => { ytReady = null; no(new Error('Player could not load. Check the internet.')); } }));
});

async function watch(id) {
  const mine = ++turn;
  if (timeUp()) return main.replaceChildren(msg('Watch time is over for today. See you tomorrow!'));
  main.replaceChildren(msg('Loading…'));
  try {
    const [raw] = await api.videos([id]);
    if (mine !== turn) return;
    if (!raw) return main.replaceChildren(msg('This video is not available for this profile.'));
    const v = slim(raw);
    state.history = [v, ...state.history.filter(x => x.id !== id)].slice(0, 100);
    save();
    const box = el('div', { className: 'player' }, el('div', { id: 'yt' }));
    const next = el('div', {}, msg('Loading more…'));
    main.replaceChildren(box,
      el('h2', { textContent: v.title }),
      el('a', { className: 'channel', href: '#channel/' + v.channelId, textContent: v.channel }),
      el('div', { className: 'actions' },
        toggleBtn('liked', v, '♥ Liked', '♡ Like'),
        toggleBtn('later', v, '✓ Saved', '+ Watch later'),
        toggleBtn('subs', { id: v.channelId, name: v.channel }, 'Subscribed', 'Subscribe'),
        btn('Share', async () => {
          const url = 'https://youtu.be/' + id;
          try { navigator.share ? await navigator.share({ title: v.title, url }) : (await navigator.clipboard.writeText(url), alert('Link copied')); } catch {}
        }),
        btn('Block (parent)', async () => {
          if (!await askPin()) return;
          const all = confirm('OK = block the whole channel. Cancel = block only this video.');
          (all ? state.blocked.channels : state.blocked.videos).push(all ? v.channelId : id);
          for (const k of ['history', 'later', 'liked']) state[k] = state[k].filter(x => all ? x.channelId !== v.channelId : x.id !== id);
          if (all) state.subs = state.subs.filter(s => s.id !== v.channelId);
          save(); location.hash = '#home';
        })),
      el('h4', { textContent: 'More from this channel' }), next);

    api.channelVideos(v.channelId)
      .then(l => mine === turn && next.replaceChildren(grid(l.filter(x => x.id !== id).map(slim))))
      .catch(e => mine === turn && next.replaceChildren(msg(e.message)));

    await loadYT();
    if (mine !== turn) return;
    const start = state.progress[id] < v.len - 15 ? state.progress[id] : 0;
    player = new YT.Player('yt', {
      host: 'https://www.youtube-nocookie.com', videoId: id,
      playerVars: { playsinline: 1, rel: 0, start: Math.floor(start || 0), origin: location.origin },
      events: {
        // Replace the player at the end so YouTube's end screen is not offered.
        onStateChange: e => { if (e.data === 0) { delete state.progress[id]; save(); stopPlayer(); box.replaceChildren(el('div', { className: 'ended' }, btn('↻ Watch again', () => route()))); } },
        onError: () => { stopPlayer(); box.replaceChildren(msg('This video cannot be played here.')); },
      },
    });
    timer = setInterval(() => {
      if (player?.getPlayerState?.() !== 1) return;
      if (document.hidden) return player.pauseVideo();
      usedToday().sec += 1;
      state.progress[id] = player.getCurrentTime();
      save();
      if (timeUp()) { stopPlayer(); main.replaceChildren(msg('Watch time is over for today. See you tomorrow!')); }
    }, 1000);
  } catch (e) { if (mine === turn) main.replaceChildren(msg(e.message)); }
}

async function channel(id) {
  const mine = ++turn;
  main.replaceChildren(msg('Loading…'));
  try {
    const l = (await api.channelVideos(id)).map(slim);
    if (mine !== turn) return;
    const name = l[0]?.channel || 'Channel';
    main.replaceChildren(el('h2', { textContent: name }), toggleBtn('subs', { id, name }, 'Subscribed', 'Subscribe'), grid(l));
  } catch (e) { if (mine === turn) main.replaceChildren(msg(e.message)); }
}

function subscriptions() {
  main.replaceChildren(el('h2', { textContent: 'Subscriptions' }),
    state.subs.length ? el('div', { className: 'list' }, ...state.subs.map(s => el('a', { href: '#channel/' + s.id, textContent: s.name })))
      : msg('Subscribe to a channel to see it here.'));
}

// Saved items carry no ratings, so they are checked again before being shown.
async function library() {
  const mine = ++turn;
  main.replaceChildren(msg('Loading…'));
  const sections = [['History', state.history], ['Watch later', state.later], ['Liked', state.liked]];
  try {
    const parts = [];
    for (const [title, list] of sections) parts.push(el('h2', { textContent: title }), grid((await api.videos(list.map(v => v.id))).map(slim)));
    if (mine === turn) main.replaceChildren(...parts);
  } catch (e) { if (mine === turn) main.replaceChildren(msg(e.message)); }
}

async function route() {
  stopPlayer();
  turn++;
  if (!state.age || !state.key || !state.pin) return setup();
  document.body.classList.remove('setup');
  const [page, arg = ''] = location.hash.slice(1).split('/');
  scrollTo(0, 0);
  for (const a of document.querySelectorAll('#tabs a')) a.classList.toggle('on', a.hash === '#' + (page || 'home'));
  if (page === 'watch' && /^[\w-]{11}$/.test(arg)) return watch(arg);
  if (page === 'channel' && /^[\w-]+$/.test(arg)) return channel(arg);
  if (page === 'subs') return subscriptions();
  if (page === 'library') return library();
  if (page === 'search') { let q = ''; try { q = decodeURIComponent(arg); } catch {} $('#q').value = q; return home('All', q); }
  return home();
}

$('#search').onsubmit = e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  const h = '#search/' + encodeURIComponent(q);
  location.hash === h ? route() : location.hash = h;
};
$('#mic').hidden = !(window.SpeechRecognition || window.webkitSpeechRecognition);
$('#mic').onclick = () => {
  const r = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
  r.lang = 'hi-IN';
  r.onresult = e => { $('#q').value = e.results[0][0].transcript; $('#search').requestSubmit(); };
  r.start();
};
const theme = () => { document.documentElement.dataset.theme = state.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
$('#theme').onclick = () => { state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save(); theme(); };
$('#parent').onclick = async () => { if (!state.pin || await askPin()) { turn++; setup(Boolean(state.pin)); } };

addEventListener('hashchange', route);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
theme();
route();
