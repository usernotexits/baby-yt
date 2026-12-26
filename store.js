const KEY = 'babyyt.v1';
const fresh = () => ({ key: '', age: null, pin: '', limit: 0, used: { day: '', sec: 0 },
  history: [], later: [], liked: [], subs: [], blocked: { videos: [], channels: [] }, progress: {}, cache: {}, theme: '' });

function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return fresh(); }
}
export const state = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { state.cache = {}; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
}
export async function hashPin(pin) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('babyyt:' + pin));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function usedToday() {
  const day = new Date().toLocaleDateString('en-CA');
  if (state.used.day !== day) state.used = { day, sec: 0 };
  return state.used;
}
export const timeUp = () => state.limit > 0 && usedToday().sec >= state.limit * 60;
