const test = require('node:test');
const assert = require('node:assert');
const L = require('../src/lib.js');

test('parseTime', () => {
  assert.equal(L.parseTime('10:02'), 602);
  assert.equal(L.parseTime('1:02:03'), 3723);
  assert.equal(L.parseTime('3723'), 3723);
  assert.equal(L.parseTime(12.5), 12.5);
  assert.equal(L.parseTime('1:75'), null);
  assert.equal(L.parseTime('abc'), null);
  assert.equal(L.parseTime(''), null);
});

test('formatTime', () => {
  assert.equal(L.formatTime(602), '10:02');
  assert.equal(L.formatTime(3723), '1:02:03');
  assert.equal(L.formatTime(5), '0:05');
  assert.equal(L.formatTime(NaN), '--:--');
});

test('castIdFromPath / timeFromHash', () => {
  assert.equal(L.castIdFromPath('/jp/cast/7059213'), '7059213');
  assert.equal(L.castIdFromPath('/jp/live/@251.'), null);
  assert.equal(L.timeFromHash('#t=10:02'), 602);
  assert.equal(L.timeFromHash('#scj=602'), 602);
  assert.equal(L.timeFromHash('#foo'), null);
});

test('normalizeData accepts both shapes and sorts', () => {
  const { casts, errors } = L.normalizeData({
    schema: L.SCHEMA,
    casts: {
      '7059213': { title: 'いい25の日', songs: [
        { title: 'B', artist: 'x', start: '5:00', end: '9:00' },
        { title: 'A', start: '1:00', end: '0:30' },
        { title: '', start: '2:00' }
      ] },
      bad: []
    }
  });
  assert.deepEqual(casts['7059213'].songs.map((s) => s.title), ['A', 'B']);
  assert.equal(casts['7059213'].songs[0].end, undefined); // end before start dropped
  assert.equal(casts['7059213'].songs[1].end, 540);
  assert.equal(errors.length, 2);
  const bare = L.normalizeData({ '123': [{ t: 'S', s: 10 }] });
  assert.equal(bare.casts['123'].songs[0].start, 10);
});

test('resolveCast precedence', () => {
  const own = { '1': { songs: [{ title: 'mine', start: 0 }] } };
  const sources = [{ url: 'a', casts: { '1': { songs: [] }, '2': { songs: [{ title: 'a2', start: 0 }] } } },
                   { url: 'b', casts: { '2': { songs: [] } } }];
  assert.equal(L.resolveCast('1', own, sources).from, 'own');
  assert.equal(L.resolveCast('2', own, sources).from, 'a');
  assert.equal(L.resolveCast('3', own, sources), null);
});

test('songAt', () => {
  const s = [{ start: 10, end: 20 }, { start: 30 }];
  assert.equal(L.songAt(s, 5), -1);
  assert.equal(L.songAt(s, 15), 0);
  assert.equal(L.songAt(s, 25), -1);
  assert.equal(L.songAt(s, 100), 1);
});

test('endAction', () => {
  const it = { start: 0, end: 10 };
  assert.equal(L.endAction(it, 5, 'stop', false), 'none');
  assert.equal(L.endAction(it, 10, 'stop', true), 'pause');
  assert.equal(L.endAction(it, 10, 'continue', true), 'none');
  assert.equal(L.endAction(it, 10, 'queue', true), 'next');
  assert.equal(L.endAction(it, 10, 'queue', false), 'pause');
  assert.equal(L.endAction({ start: 0 }, 99, 'stop', false), 'none');
});
