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

test('moveItem keeps the current position on the same song', () => {
  const a = ['A', 'B', 'C'];
  assert.equal(L.moveItem(a, 0, 0, 1), 1); assert.deepEqual(a, ['B', 'A', 'C']);
  assert.equal(L.moveItem(a, 0, 1, -1), 1); assert.deepEqual(a, ['A', 'B', 'C']);
  assert.equal(L.moveItem(a, 2, 0, 1), 2);
  assert.equal(L.moveItem(a, 1, 0, -1), 1); // out of range: no change
});

test('removeItem adjusts the current position', () => {
  let a = ['A', 'B', 'C'];
  assert.equal(L.removeItem(a, 2, 0), 1); assert.deepEqual(a, ['B', 'C']);
  a = ['A', 'B', 'C'];
  assert.equal(L.removeItem(a, 0, 2), 0);
  a = ['A', 'B', 'C'];
  assert.equal(L.removeItem(a, 1, 1), 0);
});

test('normalizePlaylists', () => {
  const out = L.normalizePlaylists([
    { id: 'x', name: ' Ballads ', items: [{ castId: '7059213', title: '糸', artist: '中島みゆき', start: '42:38', end: '47:13' }, { castId: 'bad', title: 'x', start: 1 }] },
    { id: 'x', name: 'dup id', items: [] },
    { name: '' }
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].name, 'Ballads');
  assert.deepEqual(out[0].items, [{ castId: '7059213', title: '糸', artist: '中島みゆき', start: 2558, end: 2833 }]);
  assert.notEqual(out[1].id, 'x');
  assert.ok(L.normalizeData({ casts: {}, playlists: [] }).errors.length === 0);
});

test('sameItems', () => {
  const a = [{ castId: '1', title: 'A', start: 1, end: 2 }];
  assert.ok(L.sameItems(a, [{ ...a[0] }]));
  assert.ok(!L.sameItems(a, []));
  assert.ok(!L.sameItems(a, [{ ...a[0], start: 3 }]));
});

test('reorder (drag and drop) keeps the current song', () => {
  let a = ['A', 'B', 'C', 'D'];
  assert.equal(L.reorder(a, 1, 0, 2), 0); assert.deepEqual(a, ['B', 'C', 'A', 'D']); // B was current, now index 0
  a = ['A', 'B', 'C', 'D'];
  assert.equal(L.reorder(a, 0, 0, 3), 3); assert.deepEqual(a, ['B', 'C', 'D', 'A']);
  a = ['A', 'B', 'C', 'D'];
  assert.equal(L.reorder(a, 2, 3, 0), 3); assert.deepEqual(a, ['D', 'A', 'B', 'C']);
  a = ['A', 'B', 'C', 'D'];
  assert.equal(L.reorder(a, 3, 0, 1), 3);
  assert.equal(L.reorder(a, 1, 2, 2), 1);
});

test('playlistNow / prevIndex', () => {
  const items = [{ castId: '1', start: 10, end: 20 }, { castId: '2', start: 5 }];
  assert.equal(L.playlistNow(items, 0, '1', 15), 0);
  assert.equal(L.playlistNow(items, 0, '1', 25), -1);
  assert.equal(L.playlistNow(items, 0, '2', 15), -1);
  assert.equal(L.playlistNow(items, 1, '2', 999), 1);
  assert.equal(L.playlistNow(items, -1, '1', 15), -1);
  assert.equal(L.prevIndex(2, 50, 40), 2);   // 10 s in: restart
  assert.equal(L.prevIndex(2, 41, 40), 1);   // just started: previous song
  assert.equal(L.prevIndex(0, 41, 40), 0);
  assert.equal(L.prevIndex(-1, 0, 0), 0);
});

test('endAction with repeat', () => {
  const it = { start: 0, end: 10 };
  assert.equal(L.endAction(it, 10, 'queue', true, 'one'), 'again');
  assert.equal(L.endAction(it, 10, 'continue', false, 'one'), 'again');
  assert.equal(L.endAction(it, 10, 'queue', false, 'all'), 'first');
  assert.equal(L.endAction(it, 10, 'queue', true, 'all'), 'next');
  assert.equal(L.endAction(it, 10, 'continue', false, 'all'), 'none');
  assert.equal(L.endAction(it, 9, 'queue', false, 'one'), 'none');
  assert.equal(L.endAction({ start: 0 }, 99, 'queue', false, 'one'), 'none');
  assert.equal(L.nextRepeat('off'), 'all');
  assert.equal(L.nextRepeat('all'), 'one');
  assert.equal(L.nextRepeat('one'), 'off');
  assert.equal(L.nextRepeat(undefined), 'off');
});

test('fetchSource / upsertSource', async () => {
  const ok = async () => ({ ok: true, json: async () => ({ name: 'n', casts: { '1': { songs: [{ title: 'a', start: '0:10' }] } } }) });
  const src = await L.fetchSource('https://x/a.json', ok);
  assert.equal(src.error, null);
  assert.equal(src.name, 'n');
  assert.equal(src.casts['1'].songs[0].start, 10);
  const bad = await L.fetchSource('https://x/b.json', async () => ({ ok: false, status: 404 }));
  assert.equal(bad.error, 'HTTP 404');
  const thrown = await L.fetchSource('https://x/c.json', async () => { throw new Error('offline'); });
  assert.equal(thrown.error, 'offline');
  let list = L.upsertSource([], src);
  list = L.upsertSource(list, Object.assign({}, src, { name: 'm' }));
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'm');
  assert.ok(/^https:/.test(L.SAMPLE.url));
});
