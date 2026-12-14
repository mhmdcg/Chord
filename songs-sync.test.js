const assert = require('assert');
const SongSync = require('./songs-sync');

function eq(actual, expected, message) {
    assert.strictEqual(actual, expected, message || `${actual} !== ${expected}`);
}

function deepEq(actual, expected, message) {
    assert.deepStrictEqual(actual, expected, message);
}

function song(title, extra) {
    return Object.assign({
        title,
        artist: 'Singer',
        lyrics: title + ' lyrics',
        createdAt: '2026-01-01T00:00:00.000Z-' + title
    }, extra);
}

function titles(songs) {
    return songs.map((item) => item.title);
}

function knownAndBase(songs) {
    const known = [];
    const baselines = {};
    songs.forEach((item) => {
        const key = SongSync.songKey(item);
        known.push(key);
        baselines[key] = SongSync.songSignature(item);
    });
    return { known, baselines };
}

const base = song('base', { createdAt: '2026-01-01T00:00:00.000Z' });
const memory = knownAndBase([base]);

const remoteBase = Object.assign({}, base, { lyrics: 'base edited on github' });
const remote = [remoteBase, song('w'), song('x')];
const local = [base, song('y'), song('z')];
const merged = SongSync.mergeSongLists(remote, local, memory.known, memory.baselines);

deepEq(titles(merged.songs), ['base', 'y', 'z', 'w', 'x'], 'unseen github songs stay, and this phone’s new songs are added');
eq(merged.songs[0].lyrics, 'base edited on github', 'a song this phone did not change keeps the github copy');

const editedBase = Object.assign({}, base, { lyrics: 'base edited here' });
const edited = SongSync.mergeSongLists(remote, [editedBase, song('y')], memory.known, memory.baselines);
eq(edited.songs[0].lyrics, 'base edited here', 'a song this phone changed keeps this phone’s copy');
deepEq(titles(edited.songs), ['base', 'y', 'w', 'x'], 'the other phone’s songs still stay when this phone edits one it already had');

const deleted = SongSync.mergeSongLists(
    [base, song('gone'), song('z')],
    [base],
    knownAndBase([base, song('gone')]).known,
    knownAndBase([base, song('gone')]).baselines
);
deepEq(titles(deleted.songs), ['base', 'z'], 'a song this phone removed stays removed, and a song it never saw stays');

const sharedTime = '2026-08-24T07:59:29.573Z';
const khial = song('خیال', { createdAt: sharedTime, artist: 'عرفان' });
const bahane = song('بهانه', { createdAt: sharedTime, artist: 'معین' });
const phone = knownAndBase([khial]);
const distinct = SongSync.mergeSongLists([khial, bahane], [khial, song('y')], phone.known, phone.baselines);
deepEq(titles(distinct.songs), ['خیال', 'y', 'بهانه'], 'songs created at the same time stay separate');

const renamed = Object.assign({}, base, { title: 'base renamed' });
const renameMerge = SongSync.mergeSongLists([base, song('z')], [renamed], memory.known, memory.baselines);
deepEq(titles(renameMerge.songs), ['base renamed', 'z'], 'renaming a song replaces that song and still keeps unseen songs');

const withId = song('y', { id: 's-local' });
const remoteSame = song('y renamed elsewhere', { id: 's-local', lyrics: 'remote lyrics' });
const idMerge = SongSync.mergeSongLists(
    [remoteSame],
    [withId],
    [],
    { [SongSync.songKey(withId)]: SongSync.songSignature(withId) }
);
eq(idMerge.songs.length, 1, 'the same song id is one song');
eq(idMerge.songs[0].title, 'y renamed elsewhere', 'an untouched song keeps the github title');

deepEq(
    SongSync.mergeChordColors({ C: '#111', G: '#222' }, { G: '#333', D: '#444' }),
    { C: '#111', G: '#333', D: '#444' },
    'colors from github stay, and this phone’s colors are added'
);

eq(typeof SongSync.createSongId(), 'string', 'new songs get an id');
