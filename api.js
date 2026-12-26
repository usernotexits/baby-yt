import { rejectReason, band } from './filter.js';
import { state, save } from './store.js';

const BASE = 'https://www.googleapis.com/youtube/v3/';
const TTL = 12 * 3600e3;   // search.list is limited to 100 calls a day

async function call(path, params) {
  const url = BASE + path + '?' + new URLSearchParams({ ...params, key: state.key });
  const res = await fetch(url, { referrerPolicy: 'strict-origin-when-cross-origin' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = body.error?.errors?.[0]?.reason || res.status;
    throw new Error(why === 'quotaExceeded' || why === 'rateLimitExceeded'
      ? 'Today\'s YouTube limit is used up. Try again tomorrow.'
      : `YouTube API error: ${why}. Check the API key in Parent settings.`);
  }
  return body;
}

// Raw details are fetched again on each call, so the filter always runs on current data.
export async function videos(ids) {
  if (!ids.length) return [];
  const r = await call('videos', { part: 'snippet,contentDetails,status,player,statistics', id: ids.slice(0, 50).join(','), maxHeight: 1000 });
  return (r.items || []).filter(v => !rejectReason(v, state.age, state.blocked));
}

export async function search(q, pageToken = '') {
  const cacheKey = `${band(state.age)}|${q}|${pageToken}`;
  let hit = state.cache[cacheKey];
  if (!hit || Date.now() - hit.at > TTL) {
    const p = { part: 'id', type: 'video', q, maxResults: 50, videoEmbeddable: 'true',
      safeSearch: state.age < 18 ? 'strict' : 'moderate', regionCode: 'IN', relevanceLanguage: 'hi' };
    if (pageToken) p.pageToken = pageToken;
    const r = await call('search', p);
    hit = { at: Date.now(), ids: (r.items || []).map(i => i.id.videoId).filter(Boolean), next: r.nextPageToken || '' };
    state.cache[cacheKey] = hit;
    for (const k of Object.keys(state.cache)) if (Date.now() - state.cache[k].at > TTL) delete state.cache[k];
    save();
  }
  return { items: await videos(hit.ids), next: hit.next };
}

export async function channelVideos(channelId) {
  const c = await call('channels', { part: 'contentDetails', id: channelId });
  const list = c.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!list) return [];
  const r = await call('playlistItems', { part: 'contentDetails', playlistId: list, maxResults: 50 });
  return videos((r.items || []).map(i => i.contentDetails.videoId));
}
