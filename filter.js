// Pure rules: no DOM, no network.
const SEXUAL = ['sex','sexy','porn','xxx','nude','naked','18+','lingerie','bikini','onlyfans','hot girl','hot bhabhi','seductive','kissing','item song','adult'];
const MATURE = ['horror','scary','bhoot','ghost','gore','blood','murder','suicide','betting','casino','gambling','satta','liquor','beer','vodka','vape','cigarette','drugs','gun','prank'];

export const band = age => age < 8 ? 'little' : age < 13 ? 'kid' : age < 18 ? 'teen' : 'adult';

const norm = s => ` ${String(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}+#]+/gu, ' ')} `;

export function hasBlockedWord(text, age) {
  const words = age >= 13 ? SEXUAL : [...SEXUAL, ...MATURE];
  const t = norm(text);
  return words.some(w => t.includes(` ${w} `));
}

export function seconds(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || '');
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}

export function isShort(v) {
  const s = seconds(v.contentDetails?.duration);
  const w = Number(v.player?.embedWidth), h = Number(v.player?.embedHeight);
  const tagged = /#shorts?\b/i.test(`${v.snippet?.title} ${v.snippet?.description}`);
  if (tagged || s <= 60 || h > w) return true;
  return s <= 180 && !(w > 0 && h > 0);   // unknown shape: reject
}

// Returns null when allowed, otherwise the reason. Missing data rejects.
export function rejectReason(v, age, blocked = { videos: [], channels: [] }) {
  if (!v?.snippet || !v.contentDetails || !v.status) return 'incomplete';
  const sn = v.snippet, b = band(age);
  if (blocked.videos.includes(v.id) || blocked.channels.includes(sn.channelId)) return 'blocked by parent';
  if (v.contentDetails.contentRating?.ytRating === 'ytAgeRestricted') return 'age restricted';
  if (v.status.embeddable !== true) return 'not embeddable';
  if (sn.liveBroadcastContent !== 'none') return 'live';
  if (isShort(v)) return 'short';
  if (hasBlockedWord([sn.title, sn.description, sn.channelTitle, ...(sn.tags || [])].join(' '), age)) return 'blocked word';
  const kids = v.status.madeForKids === true;
  if (b === 'little' && !kids) return 'not made for kids';
  if (b === 'kid' && !kids && !['27', '28'].includes(sn.categoryId)) return 'not for this age';
  return null;
}

export const FEEDS = {
  little: { All: 'nursery rhymes for kids', Cartoons: 'kids cartoon full episode hindi', Learn: 'abc numbers colours learning for kids', Stories: 'moral stories for kids in hindi', Animals: 'animals for toddlers' },
  kid:    { All: 'fun learning videos for kids', Cartoons: 'cartoon full episodes for kids', Science: 'science experiments for kids', Maths: 'maths for kids', Drawing: 'drawing and craft for kids', Stories: 'panchatantra stories' },
  teen:   { All: 'educational videos for students', Science: 'science explained', Tech: 'technology for students', Sports: 'sports highlights', Music: 'study music', Gaming: 'minecraft gameplay family friendly' },
  adult:  { All: 'popular videos india', Music: 'new songs', Tech: 'technology', Sports: 'sports highlights', News: 'news today', Gaming: 'gaming' },
};
