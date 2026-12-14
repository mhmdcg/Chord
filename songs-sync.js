(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SongSync = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    function isSong(song) {
        return !!song && typeof song === 'object';
    }

    function songKey(song) {
        if (!isSong(song)) return '';
        if (song.id != null && String(song.id) !== '') return 'id:' + String(song.id);
        const title = String(song.title || '').trim();
        const artist = String(song.artist || '').trim();
        if (song.createdAt) return 'c:' + String(song.createdAt) + '\n' + title + '\n' + artist;
        return 'b:' + title + '\n' + artist + '\n' + String(song.lyrics || '');
    }

    function songSignature(song) {
        const text = JSON.stringify(song);
        let a = 2166136261;
        let b = 2166136261;
        for (let i = 0; i < text.length; i += 1) {
            const code = text.charCodeAt(i);
            a ^= code;
            a = Math.imul(a, 16777619);
            b ^= code + i;
            b = Math.imul(b, 16777619);
        }
        return (a >>> 0).toString(16) + ':' + (b >>> 0).toString(16);
    }

    function createSongId() {
        return 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

    function groupIndexes(songs, used, valueOf) {
        const groups = new Map();
        songs.forEach((song, index) => {
            if (used.has(index)) return;
            const value = valueOf(song);
            if (!value) return;
            if (!groups.has(value)) groups.set(value, []);
            groups.get(value).push(index);
        });
        return groups;
    }

    // Keep every GitHub song this phone has not seen. Add songs that exist only
    // on this phone. A song both sides have stays as on GitHub unless this phone
    // changed it after it last loaded that song.
    function mergeSongLists(remoteSongs, localSongs, knownKeys, baselines) {
        const remote = Array.isArray(remoteSongs) ? remoteSongs.filter(isSong) : [];
        const local = Array.isArray(localSongs) ? localSongs.filter(isSong) : [];
        const known = new Set(knownKeys || []);
        const base = baselines && typeof baselines === 'object' ? baselines : {};
        const remoteUsed = new Set();
        const pair = new Map();
        const baselineUpdates = {};

        function pairWith(localIndex, remoteIndex) {
            if (remoteUsed.has(remoteIndex) || pair.has(localIndex)) return;
            pair.set(localIndex, remoteIndex);
            remoteUsed.add(remoteIndex);
        }

        const remoteById = new Map();
        remote.forEach((song, index) => {
            if (song.id == null || String(song.id) === '' || remoteById.has(String(song.id))) return;
            remoteById.set(String(song.id), index);
        });
        local.forEach((song, index) => {
            if (song.id == null || String(song.id) === '') return;
            const remoteIndex = remoteById.get(String(song.id));
            if (remoteIndex == null) return;
            pairWith(index, remoteIndex);
        });

        const localCreated = groupIndexes(local, new Set(pair.keys()), (song) => (
            song.createdAt ? String(song.createdAt) : ''
        ));
        const remoteCreated = groupIndexes(remote, remoteUsed, (song) => (
            song.createdAt ? String(song.createdAt) : ''
        ));
        localCreated.forEach((localIndexes, created) => {
            const remoteIndexes = remoteCreated.get(created);
            if (localIndexes.length === 1 && remoteIndexes && remoteIndexes.length === 1) {
                pairWith(localIndexes[0], remoteIndexes[0]);
            }
        });

        const remoteByKey = new Map();
        remote.forEach((song, index) => {
            if (remoteUsed.has(index)) return;
            const key = songKey(song);
            if (key && !remoteByKey.has(key)) remoteByKey.set(key, index);
        });
        local.forEach((song, index) => {
            if (pair.has(index)) return;
            const key = songKey(song);
            const remoteIndex = key && remoteByKey.get(key);
            if (remoteIndex == null) return;
            pairWith(index, remoteIndex);
        });

        const seen = new Set();
        const songs = [];
        local.forEach((song, index) => {
            const key = songKey(song);
            if (key && seen.has(key)) return;
            const remoteIndex = pair.get(index);
            if (remoteIndex == null) {
                songs.push(song);
                if (key) seen.add(key);
                return;
            }
            const remoteSong = remote[remoteIndex];
            const remoteKey = songKey(remoteSong);
            if (key && base[key] && songSignature(song) === base[key]) {
                songs.push(remoteSong);
                const keptKey = remoteKey || key;
                baselineUpdates[keptKey] = songSignature(remoteSong);
                if (key !== keptKey) baselineUpdates[key] = songSignature(remoteSong);
                seen.add(key);
                if (remoteKey) seen.add(remoteKey);
                return;
            }
            songs.push(song);
            if (key) seen.add(key);
        });

        remote.forEach((song, index) => {
            if (remoteUsed.has(index)) return;
            const key = songKey(song);
            if (key && (seen.has(key) || known.has(key))) return;
            songs.push(song);
            if (!key) return;
            seen.add(key);
            baselineUpdates[key] = songSignature(song);
        });

        return { songs, baselineUpdates };
    }

    function mergeChordColors(remoteColors, localColors) {
        return Object.assign({}, remoteColors || {}, localColors || {});
    }

    function librarySignature(songs, chordColors, nextColorIndex) {
        return JSON.stringify({
            songs: songs || [],
            chordColors: chordColors || {},
            nextColorIndex: Number(nextColorIndex) || 0
        });
    }

    return {
        songKey,
        songSignature,
        createSongId,
        mergeSongLists,
        mergeChordColors,
        librarySignature
    };
}));
