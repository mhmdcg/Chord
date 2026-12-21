const assert = require('assert');
const theory = require('./music-theory');

function eq(actual, expected, message) {
    assert.strictEqual(actual, expected, message || `${actual} !== ${expected}`);
}

function deepEq(actual, expected, message) {
    assert.deepStrictEqual(actual, expected, message);
}

function transposeAll(chords, semitones, targetKey) {
    return chords.map((chord) => theory.transposeChordName(chord, semitones, targetKey));
}

function roundTrip(scale, chords, steps) {
    let current = scale;
    let names = chords.slice();
    for (let i = 0; i < steps; i += 1) {
        current = theory.transposeScale(current, 1);
        names = transposeAll(names, 1, current);
    }
    for (let i = 0; i < steps; i += 1) {
        current = theory.transposeScale(current, -1);
        names = transposeAll(names, -1, current);
    }
    return { scale: current, chords: names };
}

eq(theory.normalizePreferredScale('Gbm'), 'F#m', 'Gb minor normalizes to F#m');
eq(theory.normalizePreferredScale('A#m'), 'Bbm', 'A# minor normalizes to Bbm');
eq(theory.normalizePreferredScale('Dbm'), 'C#m', 'Db minor normalizes to C#m');
eq(theory.normalizePreferredScale('D#m'), 'Ebm', 'D# minor normalizes to Ebm');
eq(theory.normalizePreferredScale('C#'), 'Db', 'C# major normalizes to Db');
eq(theory.normalizePreferredScale('Gb'), 'F#', 'Gb major normalizes to F#');
eq(theory.normalizePreferredScale('D#'), 'Eb', 'D# major normalizes to Eb');

eq(theory.scaleInterval('Ebm', 'F#m'), 3, 'Ebm to F#m is +3');
eq(theory.scaleInterval('Ebm', 'Gm'), 4, 'Ebm to Gm is +4');

const ebmChords = ['Ebm', 'Bbm', 'Db', 'Abm', 'Bb7', 'B', 'E', 'Db/F'];
const ebmToFshm = transposeAll(ebmChords, 3, 'F#m');
deepEq(ebmToFshm, ['F#m', 'C#m', 'E', 'Bm', 'C#7', 'D', 'G', 'E/G#'], 'Ebm -> F#m spelling');
eq(theory.transposeScale('Ebm', 3), 'F#m');

const ebmToGm = transposeAll(ebmChords, 4, 'Gm');
deepEq(ebmToGm, ['Gm', 'Dm', 'F', 'Cm', 'D7', 'Eb', 'Ab', 'F/A'], 'Ebm -> Gm spelling');
eq(theory.transposeScale('Ebm', 4), 'Gm');

eq(theory.transposeChordName('Bbm7', 3, 'C#m'), 'C#m7');
eq(theory.transposeChordName('Amaj7', 1, 'Bb'), 'Bbmaj7');
eq(theory.formatChordDisplay('Cmaj7'), 'CM7', 'Cmaj7 displays as CM7');
eq(theory.formatChordDisplay('Gbmaj7/Bb'), 'GbM7/Bb', 'slash maj7 displays with M');
eq(theory.formatChordDisplay('CM7'), 'CM7', 'CM7 stays CM7');
deepEq(theory.chordMidiNotes('CM7'), theory.chordMidiNotes('Cmaj7'), 'CM7 plays as Cmaj7');
eq(theory.transposeChordName('Fdim', 3, 'F#m'), 'G#dim');
eq(theory.transposeChordName('Gb', 3, 'F#m'), 'A');
eq(theory.transposeChordName('Cb', 3, 'F#m'), 'D');
eq(theory.transposeChordName('Dsus4', 1, 'Eb'), 'Ebsus4');
eq(theory.transposeChordName('F#m', 0, 'F#m'), 'F#m');
eq(theory.transposeChordName('Dbm', 0, 'C#m'), 'C#m', 'respell Db minor chord into C#m');

eq(theory.transposeChordName('Db/F', 2, 'Eb'), 'Eb/G', 'slash chord prefers flats in Eb');
eq(theory.transposeChordName('A/C#', 1, 'Bb'), 'Bb/D', 'slash chord prefers flats in Bb');
eq(theory.transposeChordName('D/F#', 2, 'E'), 'E/G#', 'slash chord prefers sharps in E');

eq(theory.transposeChordName('C#7', 0, 'F#m'), 'C#7');
eq(theory.transposeChordName('Db7', 0, 'F#m'), 'C#7', 'respell Db7 to C#7 in F#m');
eq(theory.transposeChordName('Gb', 0, 'Ebm'), 'Gb', 'keep Gb in Ebm');
eq(theory.transposeChordName('F#', 0, 'Ebm'), 'Gb', 'respell F# to Gb in Ebm');
eq(theory.transposeChordName('Ab', 0), 'Ab', 'original flat spelling stays');
eq(theory.transposeChordName('BbY', 0), 'BbY', 'original flat suffix stays');
eq(theory.transposeChordName('GmY', 0), 'GmY', 'original minor suffix stays');
eq(theory.transposeChordName('Ab', 1), 'A', 'flat chord still transposes up');
eq(theory.transposeChordName('Am Dm', 2), 'Bm Em', 'space-separated chords transpose together');
eq(theory.transposeChordName('F G', 1), 'F# G#', 'space-separated majors transpose up');
eq(theory.transposeChordName('Am/C F', 1), 'A#m/C# F#', 'slash chord beside a second chord');

const trip = roundTrip('Ebm', ['Ebm', 'Db', 'Abm', 'Bb7', 'Db/F', 'Gdim', 'Asus4', 'Cmaj7'], 12);
eq(trip.scale, 'Ebm', '12 semitone round trip returns Ebm');
deepEq(trip.chords, ['Ebm', 'Db', 'Abm', 'Bb7', 'Db/F', 'Gdim', 'Asus4', 'Cmaj7'], 'no spelling drift after +/− round trip');

const shortTrip = roundTrip('Ebm', ['Ebm', 'Bbm', 'Db/F'], 3);
eq(shortTrip.scale, 'Ebm');
deepEq(shortTrip.chords, ['Ebm', 'Bbm', 'Db/F']);

eq(theory.toggleScaleQuality('Ebm'), 'Eb');
eq(theory.toggleScaleQuality('F#m'), 'F#');
eq(theory.toggleScaleQuality('C#m'), 'Db', 'parallel of C#m is Db major');

deepEq(theory.preferredOptions(true), theory.PREFERRED_MINOR);
deepEq(theory.preferredOptions(false), theory.PREFERRED_MAJOR);
assert.ok(!theory.PREFERRED_MINOR.includes('Gbm'));
assert.ok(!theory.PREFERRED_MINOR.includes('A#m'));
assert.ok(!theory.PREFERRED_MAJOR.includes('C#'));
assert.ok(!theory.PREFERRED_MAJOR.includes('Gb'));

eq(theory.romanizeToLatin('خیال'), 'Khial', 'خیال romanizes to Khial');
eq(theory.romanizeToLatin('شب زده'), 'Shab Zade', 'شب زده romanizes to Shab Zade');
eq(theory.filenameToken('شب زده'), 'Shabzade');
eq(theory.filenameToken('عرفان طهماسبی'), 'Erfantahmasbi');
eq(theory.filenameToken('Ebi'), 'Ebi');
eq(theory.filenameToken('ابی'), 'Ebi');
eq(theory.exportImageFilename('شب زده', 'ابی', 'Am'), 'Shabzade_Ebi_Am.jpg');
eq(theory.exportImageFilename('خیال', 'عرفان طهماسبی', 'Ebm'), 'Khial_Erfantahmasbi_Ebm.jpg');
eq(theory.exportImageFilename('Hotel California', 'Eagles', 'Bm'), 'HotelCalifornia_Eagles_Bm.jpg');
eq(theory.exportImageFilename('خیال', '', ''), 'Khial.jpg');

const scales = theory.scaleCatalog();
eq(scales.length, 144, 'twelve keys of twelve scales');
function scaleNames(title) {
    return scales.find((scale) => scale.title === title).notes.map((note) => note.name).join(' ');
}
eq(scaleNames('C major'), 'C D E F G A B', 'C major');
eq(scaleNames('F# major'), 'F# G# A# B C# D# E#', 'F# major');
eq(scaleNames('Bb minor'), 'Bb C Db Eb F Gb Ab', 'Bb natural minor');
eq(scaleNames('C harmonic minor'), 'C D Eb F G Ab B', 'C harmonic minor');
eq(scaleNames('C melodic minor'), 'C D Eb F G A B', 'C melodic minor');
eq(scaleNames('C blues'), 'C Eb F Gb G Bb', 'C blues');
eq(scaleNames('Db dorian'), 'Db Eb Fb Gb Ab Bb Cb', 'Db dorian');
const cMajorKeys = theory.scaleKeyboardNotes(scales[0], 60, 72).map((note) => note.name);
deepEq(cMajorKeys, ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'], 'C major across one octave');

const sharpMajors = theory.filterScales(scales, { types: ['major'], accidentals: ['#'] }).map((scale) => scale.root);
deepEq(sharpMajors, ['F#'], 'sharp button is only sharp roots');
const flatMajors = theory.filterScales(scales, { types: ['major'], accidentals: ['b'] }).map((scale) => scale.root);
deepEq(flatMajors, ['Db', 'Eb', 'Ab', 'Bb'], 'flat button is only flat roots');
const flatMinors = theory.filterScales(scales, { types: ['minor'], accidentals: ['b'] }).map((scale) => scale.root);
deepEq(flatMinors, ['Eb', 'Bb'], 'flat minor roots');
eq(theory.filterScales(scales, { types: ['harmonic-minor', 'melodic-minor'], accidentals: ['b', '#'] }).length, 10, 'harmonic and melodic on flat and sharp roots');
eq(theory.filterScales(scales, { types: ['major'], accidentals: [] }).map((scale) => scale.root).join(' '), 'C D E F G A B', 'no accidental buttons leaves natural roots');
eq(theory.filterScales(scales, { types: ['minor'], accidentals: [] }).some((scale) => scale.root === 'G#'), false, 'G# minor stays hidden while sharp is off');
eq(theory.filterScales(scales, { types: ['minor'], accidentals: [] }).some((scale) => scale.root === 'E'), true, 'E minor stays because its base note is natural');
eq(theory.filterScales(scales, { types: ['minor'], accidentals: ['b'] }).some((scale) => scale.title === 'Bb minor'), true, 'Bb minor follows the flat base note');
eq(theory.filterScales(scales, { types: ['minor'], accidentals: [] }).some((scale) => scale.root === 'Bb'), false, 'Bb minor stays hidden while flat is off');
eq(theory.filterScales(scales, { types: [], accidentals: ['#'] }).length, 0, 'a sharp filter does not add scale types that are off');
eq(theory.filterScales(scales, { types: ['major'], accidentals: ['#'] }).some((scale) => scale.title.includes('pentatonic')), false, 'pentatonic stays out while its button is off');
eq(theory.scaleFilterButtons().map((filter) => filter.label).slice(0, 6).join(','), 'b,#,Minor,Major,Harmonic,Melodic', 'filter button order');

eq(theory.transposeScaleId('phrygian:C', 1), 'phrygian:Db', 'C phrygian up a half step is Db phrygian');
eq(theory.transposeScaleId('phrygian:C', -1), 'phrygian:B', 'C phrygian down a half step is B phrygian');
eq(theory.transposeScaleId('phrygian:C', 12), 'phrygian:C', 'twelve half steps returns to C phrygian');
eq(theory.transposeScaleId('minor:Cm', 1), 'minor:C#m', 'C minor up a half step is C# minor');
eq(theory.transposeScaleId('harmonic-minor:Dm', 2), 'harmonic-minor:Em', 'D harmonic minor up a whole step is E harmonic minor');
eq(theory.transposeScaleId('major:F#', -1), 'major:F', 'F# major down a half step is F major');
eq(theory.transposeScaleId('', 1), '', 'empty scale id stays empty');
eq(theory.transposeScaleId('phrygian:C', 0), 'phrygian:C', 'zero steps keeps the same scale id');

eq(theory.bestScaleForChords([]), null, 'no chords means no scale');
eq(theory.bestScaleForChords(['Cm', 'Bbm', 'Fm', 'Db', 'Cm']).id, 'phrygian:C', 'C phrygian chords resolve to C phrygian');
eq(theory.bestScaleForChords(['Gm', 'Bb', 'A', 'Gm', 'Bb', 'A']).id, 'harmonic-minor:Dm', 'A major over Gm and Bb resolves to D harmonic minor');
eq(theory.bestScaleForChords(['F#m', 'C#7', 'Bm', 'F#m']).id, 'harmonic-minor:F#m', 'major dominant resolves to harmonic minor');
eq(theory.bestScaleForChords(['Dm', 'Eb', 'Cm', 'Gm', 'Dm', 'Dm']).id, 'phrygian:D', 'flat second resolves to D phrygian');
eq(theory.bestScaleForChords(['C', 'F', 'G', 'Am', 'C']).id, 'major:C', 'C major cadence resolves to C major');
eq(theory.bestScaleForChords(['C', 'F', 'G', 'Am', 'C']).notes.length >= 7, true, 'a full major scale beats its pentatonic subset');

console.log('All transposition spelling tests passed.');
