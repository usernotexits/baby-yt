import test from 'node:test';
import assert from 'node:assert/strict';
import { rejectReason, seconds, hasBlockedWord } from '../filter.js';

const vid = (o = {}) => ({ id: 'aaaaaaaaaaa',
  snippet: { title: 'ABC song', description: '', channelTitle: 'c', channelId: 'UC1', categoryId: '27', liveBroadcastContent: 'none', ...o.snippet },
  contentDetails: { duration: 'PT5M', contentRating: {}, ...o.cd },
  status: { embeddable: true, madeForKids: true, ...o.status },
  player: { embedWidth: '1778', embedHeight: '1000', ...o.player } });

test('duration', () => assert.equal(seconds('PT1H2M3S'), 3723));
test('normal kids video passes', () => assert.equal(rejectReason(vid(), 5), null));
test('shorts rejected', () => {
  assert.equal(rejectReason(vid({ cd: { duration: 'PT45S' } }), 25), 'short');
  assert.equal(rejectReason(vid({ cd: { duration: 'PT2M' }, player: { embedWidth: '563', embedHeight: '1000' } }), 25), 'short');
  assert.equal(rejectReason(vid({ snippet: { title: 'fun #shorts' } }), 25), 'short');
});
test('2 minute landscape rhyme passes', () => assert.equal(rejectReason(vid({ cd: { duration: 'PT2M10S' } }), 4), null));
test('age restricted rejected for adults too', () => assert.equal(rejectReason(vid({ cd: { contentRating: { ytRating: 'ytAgeRestricted' } } }), 30), 'age restricted'));
test('age bands', () => {
  const v = vid({ status: { madeForKids: false } });
  assert.equal(rejectReason(v, 5), 'not made for kids');
  assert.equal(rejectReason(v, 10), null);
  assert.equal(rejectReason(vid({ status: { madeForKids: false }, snippet: { categoryId: '24' } }), 10), 'not for this age');
});
test('words match whole words', () => {
  assert.equal(hasBlockedWord('Sussex and Essex tour', 5), false);
  assert.equal(hasBlockedWord('SEXY dance!', 30), true);
});
test('parent block', () => assert.equal(rejectReason(vid(), 5, { videos: [], channels: ['UC1'] }), 'blocked by parent'));
