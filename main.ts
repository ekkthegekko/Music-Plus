//% color=#9B59B6 icon="\uf001" block="Song Studio"
namespace songStudio {
    const EVENT_SOURCE = 48120;
    const EVENT_SONG_STARTED = 1;
    const EVENT_NOTE_STARTED = 2;
    const EVENT_SONG_FINISHED = 3;
    const EVENT_SONG_STOPPED = 4;
    const EVENT_LOOPED = 5;
    const EVENT_NOTE_FINISHED = 6;

    let nextUid = 1;
    let registry: Song[] = [];
    let activeSong: Song = null;
    let lastEventSong: Song = null;
    let lastEventNote: SongNote = null;

    /**
     * A fraction of a bar. Use Fraction(1, 2) for half a bar.
     */
    //% block="fraction numerator %numerator denominator %denominator"
    //% blockNamespace=songStudio
    export class BarFraction {
        numerator: number;
        denominator: number;

        constructor(numerator: number, denominator: number) {
            if (denominator == 0) {
                reportError("FRACTION_DIV_ZERO", "A fraction denominator cannot be zero.");
                denominator = 1;
            }
            this.numerator = numerator;
            this.denominator = denominator;
        }
    }

    /**
     * An explicitly tagged numeric pitch, so MIDI and Hz never collide.
     */
    export class NumericPitch {
        value: number;
        isMidi: boolean;

        constructor(value: number, isMidi: boolean) {
            this.value = value;
            this.isMidi = isMidi;
        }
    }

    /**
     * A pitch value, separate from a note's duration.
     */
    export class Pitch {
        name: string;
        frequency: number;

        constructor(name: string) {
            this.name = name;
            this.frequency = pitchNameToFrequency(name);
        }
    }

    // Common note constants. These are Pitch objects, not strings.
    export const C4 = new Pitch("C4");
    export const CSharp4 = new Pitch("C#4");
    export const Db4 = new Pitch("Db4");
    export const D4 = new Pitch("D4");
    export const DSharp4 = new Pitch("D#4");
    export const Eb4 = new Pitch("Eb4");
    export const E4 = new Pitch("E4");
    export const F4 = new Pitch("F4");
    export const FSharp4 = new Pitch("F#4");
    export const Gb4 = new Pitch("Gb4");
    export const G4 = new Pitch("G4");
    export const GSharp4 = new Pitch("G#4");
    export const Ab4 = new Pitch("Ab4");
    export const A4 = new Pitch("A4");
    export const Bb4 = new Pitch("Bb4");
    export const B4 = new Pitch("B4");

    /**
     * A note or chord. Pitches can be note names, MIDI numbers, or frequencies.
     * A number passed as a Song item is interpreted as a rest duration in beats.
     */
    export class SongNote {
        pitches: number[];
        pitch: any;
        duration: number;
        durationIsBarFraction: boolean;
        rest: boolean;
        valid: boolean;

        constructor(pitches: any, duration: any) {
            this.pitches = [];
            this.pitch = pitches;
            this.duration = 1;
            this.durationIsBarFraction = false;
            this.rest = false;
            this.valid = true;

            if (duration instanceof BarFraction) {
                let fraction = duration as BarFraction;
                this.duration = fraction.numerator / fraction.denominator;
                this.durationIsBarFraction = true;
            } else if (typeof duration == "number") {
                this.duration = duration;
            } else {
                reportError("BAD_DURATION", "Note duration must be a number or Fraction(a, b).");
                this.valid = false;
            }

            if (this.duration <= 0 || isNaN(this.duration)) {
                reportError("BAD_DURATION", "Note duration must be greater than zero.");
                this.valid = false;
            }

            if (pitches instanceof Array) {
                for (let i = 0; i < pitches.length; i++) {
                    let frequency = pitchToFrequency(pitches[i]);
                    if (frequency > 0) this.pitches.push(frequency);
                    else this.valid = false;
                }
            } else {
                let frequency = pitchToFrequency(pitches);
                if (frequency > 0) this.pitches.push(frequency);
                else this.valid = false;
            }

            if (this.pitches.length == 0) {
                reportError("EMPTY_PITCH", "A note or chord must contain at least one valid pitch.");
                this.valid = false;
            }
        }
    }

    /**
     * A song stores its notes, tempo, time signature and semitone transposition.
     */
    //% block="create song %name notes %notes tempo %tempo time signature %timeSignature key transposition %keySignature"
    //% blockNamespace=songStudio
    //% name.defl="Song"
    //% tempo.defl=120
    //% timeSignature.defl="4/4"
    //% keySignature.defl=0
    export class Song {
        uid: number;
        name: string;
        notes: any[];
        tempo: number;
        timeSignature: string;
        keySignature: number;
        isPlaying: boolean;
        isPaused: boolean;
        hasFinished: boolean;
        elapsedPlaybackTime: number;
        currentIndex: number;
        currentNote: SongNote;
        loopEnabled: boolean;
        loopCount: number;
        deleted: boolean;
        stopRequested: boolean;
        pauseRequested: boolean;

        constructor(name: string, notes: any[], tempo: number = 120, timeSignature: string = "4/4", keySignature: number = 0) {
            this.uid = nextUid++;
            this.name = name || "Untitled";
            this.notes = notes || [];
            this.tempo = tempo;
            this.timeSignature = timeSignature || "4/4";
            this.keySignature = keySignature || 0;
            this.isPlaying = false;
            this.isPaused = false;
            this.hasFinished = false;
            this.elapsedPlaybackTime = 0;
            this.currentIndex = -1;
            this.currentNote = null;
            this.loopEnabled = false;
            this.loopCount = 0;
            this.deleted = false;
            this.stopRequested = false;
            this.pauseRequested = false;

            if (findSongByName(this.name)) {
                reportError("DUPLICATE_NAME", "A song named '" + this.name + "' already exists. Song names must be unique.");
                this.deleted = true;
            } else {
                registry.push(this);
            }
            validateSong(this);
        }

        //% block="play song %this"
        //% this.shadow=variables_get
        //% this.defl="song"
        //% blockNamespace=songStudio
        play(): void {
            playSong(this);
        }

        //% block="play song %this in background"
        //% this.shadow=variables_get
        //% blockNamespace=songStudio
        playInBackground(): void {
            playSongInBackground(this);
        }

        //% block="play song %this looping in background"
        //% this.shadow=variables_get
        //% blockNamespace=songStudio
        playLoopingInBackground(): void {
            playSongLoopingInBackground(this);
        }

        //% block="pause song %this"
        //% this.shadow=variables_get
        //% blockNamespace=songStudio
        pause(): void {
            pauseSong(this);
        }

        //% block="resume song %this"
        //% this.shadow=variables_get
        //% blockNamespace=songStudio
        resume(): void {
            resumeSong(this);
        }

        //% block="stop song %this"
        //% this.shadow=variables_get
        //% blockNamespace=songStudio
        stop(): void {
            stopSong(this);
        }
    }

    function reportError(code: string, message: string): void {
        lastErrorCode = code;
        storedErrorMessage = message;
    }

    let lastErrorCode = "";
    let storedErrorMessage = "";

    function validateSong(song: Song): boolean {
        if (!song || song.deleted) return false;
        if (song.tempo <= 0 || isNaN(song.tempo)) {
            reportError("BAD_TEMPO", "Tempo must be a positive number of beats per minute.");
            return false;
        }
        let parts = song.timeSignature.split("/");
        if (parts.length != 2) {
            reportError("BAD_TIME_SIGNATURE", "Time signature must look like 4/4 or 6/8.");
            return false;
        }
        let top = parseInt(parts[0]);
        let bottom = parseInt(parts[1]);
        if (top <= 0 || bottom <= 0 || (bottom != 1 && bottom != 2 && bottom != 4 && bottom != 8 && bottom != 16 && bottom != 32)) {
            reportError("BAD_TIME_SIGNATURE", "Time signature needs a positive numerator and a denominator of 1, 2, 4, 8, 16 or 32.");
            return false;
        }
        if (song.keySignature < -11 || song.keySignature > 11) {
            if (song.keySignature != 12 && song.keySignature != -12) {
                reportError("BAD_TRANSPOSITION", "Key transposition must be between -11 and +11, or exactly -12/+12.");
                return false;
            }
        }
        return true;
    }

    function findSongByName(name: string): Song {
        for (let i = 0; i < registry.length; i++) {
            if (!registry[i].deleted && registry[i].name == name) return registry[i];
        }
        return null;
    }

    function pitchToFrequency(pitch: any): number {
        if (pitch instanceof Pitch) return pitch.frequency;
        if (pitch instanceof NumericPitch) {
            if (pitch.isMidi) return 440 * Math.pow(2, (pitch.value - 69) / 12);
            return pitch.value;
        }
        if (typeof pitch == "number") {
            if (pitch >= 0 && pitch <= 127 && Math.floor(pitch) == pitch) {
                return 440 * Math.pow(2, (pitch - 69) / 12);
            }
            if (pitch >= 20 && pitch <= 20000) return pitch;
            reportError("BAD_PITCH_NUMBER", "Numeric pitches are MIDI values (0-127) or frequencies (20-20000 Hz). Use midiPitch() or frequencyPitch() to make the intent explicit.");
            return 0;
        }
        if (typeof pitch != "string") {
            reportError("BAD_PITCH", "Pitch must be a note name such as C4, Bb4 or F#5, a MIDI value, or a frequency.");
            return 0;
        }

        return pitchNameToFrequency(pitch);
    }

    function pitchNameToFrequency(pitch: string): number {
        // Uppercase note letters and lowercase b are intentional: b4 is invalid.
        let match = /^([A-G])([b#]?)([0-8]?)$/.exec(pitch);
        if (!match) {
            reportError("BAD_NOTE_NAME", "Invalid note '" + pitch + "'. Use uppercase A-G, lowercase b for flats, # for sharps, and an optional octave (for example Bb4 or C#5).");
            return 0;
        }
        let letters = ["C", "D", "E", "F", "G", "A", "B"];
        let semitones = [0, 2, 4, 5, 7, 9, 11];
        let letter = match[1];
        let accidental = match[2];
        let octave = match[3] == "" ? 4 : parseInt(match[3]);
        let index = letters.indexOf(letter);
        let midi = (octave + 1) * 12 + semitones[index];
        if (accidental == "#") midi++;
        if (accidental == "b") midi--;
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    function beatMilliseconds(song: Song): number {
        let parts = song.timeSignature.split("/");
        let denominator = parseInt(parts[1]);
        // BPM is quarter-note BPM. This keeps tempo intuitive across time signatures.
        return 60000 / song.tempo;
    }

    function beatsPerBar(song: Song): number {
        let parts = song.timeSignature.split("/");
        return parseInt(parts[0]) * 4 / parseInt(parts[1]);
    }

    function itemDurationMs(song: Song, item: any): number {
        let beats = 0;
        if (typeof item == "number") {
            beats = item; // Bare numbers in the notes array are rests in beats.
        } else if (item instanceof SongNote) {
            beats = item.durationIsBarFraction ? item.duration * beatsPerBar(song) : item.duration;
        } else {
            reportError("BAD_SONG_ITEM", "Song item must be a SongNote, a chord, or a numeric rest duration in beats.");
            return 0;
        }
        return beats * beatMilliseconds(song);
    }

    function playOne(song: Song, startIndex: number, startTimeMs: number, loop: boolean): void {
        if (!validateSong(song)) return;
        if (song.deleted) {
            reportError("DELETED_SONG", "This song has been deleted and can no longer be played.");
            return;
        }
        if (activeSong && activeSong != song && activeSong.isPlaying) stopSong(activeSong);
        activeSong = song;
        song.stopRequested = false;
        song.pauseRequested = false;
        song.isPlaying = true;
        song.isPaused = false;
        song.hasFinished = false;
        song.loopEnabled = loop;
        song.elapsedPlaybackTime = 0;
        song.currentIndex = -1;
        lastEventSong = song;
        control.raiseEvent(EVENT_SOURCE, EVENT_SONG_STARTED);

        let index = startIndex < 0 ? 0 : startIndex;
        let skippedMs = 0;
        while (skippedMs < startTimeMs && index < song.notes.length) {
            skippedMs += itemDurationMs(song, song.notes[index]);
            index++;
        }
        song.elapsedPlaybackTime = skippedMs > 0 ? startTimeMs : 0;

        let loops = 0;
        while (!song.stopRequested && song.notes.length > 0) {
            if (index >= song.notes.length) {
                if (!loop) break;
                index = 0;
                loops++;
                lastEventSong = song;
                control.raiseEvent(EVENT_SOURCE, EVENT_LOOPED);
            }

            let item = song.notes[index];
            song.currentIndex = index;
            let duration = itemDurationMs(song, item);
            if (duration <= 0) break;

            if (item instanceof SongNote && !item.rest) {
                let note = item as SongNote;
                song.currentNote = note;
                lastEventSong = song;
                lastEventNote = note;
                control.raiseEvent(EVENT_SOURCE, EVENT_NOTE_STARTED);

                // Apply the song transposition after the note's pitch has been converted.
                if (note.pitches.length == 1) {
                    let transposed = note.pitches[0] * Math.pow(2, song.keySignature / 12);
                    music.playTone(transposed, duration);
                } else {
                    // The micro:bit speaker is monophonic; chord pitches are arpeggiated
                    // evenly across the chord duration instead of pretending to play polyphonically.
                    let slice = duration / note.pitches.length;
                    for (let p = 0; p < note.pitches.length && !song.stopRequested; p++) {
                        let transposedPitch = note.pitches[p] * Math.pow(2, song.keySignature / 12);
                        music.playTone(transposedPitch, slice);
                    }
                }
                lastEventSong = song;
                lastEventNote = note;
                control.raiseEvent(EVENT_SOURCE, EVENT_NOTE_FINISHED);
            } else {
                music.rest(duration);
                song.currentNote = null;
            }

            song.elapsedPlaybackTime += duration;
            index++;
            while (song.pauseRequested && !song.stopRequested) {
                song.isPaused = true;
                basic.pause(20);
            }
            song.isPaused = false;
        }

        song.isPlaying = false;
        song.isPaused = false;
        song.hasFinished = !song.stopRequested;
        song.loopEnabled = false;
        if (song.stopRequested) {
            lastEventSong = song;
            control.raiseEvent(EVENT_SOURCE, EVENT_SONG_STOPPED);
        } else {
            lastEventSong = song;
            control.raiseEvent(EVENT_SOURCE, EVENT_SONG_FINISHED);
        }
        if (activeSong == song) activeSong = null;
    }

    //% block="play song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function playSong(song: Song): void {
        playOne(song, 0, 0, false);
    }

    //% block="play song %song in background"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function playSongInBackground(song: Song): void {
        control.inBackground(function () {
            playOne(song, 0, 0, false);
        });
    }

    //% block="play song %song looping in background"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function playSongLoopingInBackground(song: Song): void {
        control.inBackground(function () {
            playOne(song, 0, 0, true);
        });
    }

    //% block="play song %song from note index %index"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function playSongFromIndex(song: Song, index: number): void {
        if (index < 0 || index >= song.notes.length) {
            reportError("BAD_INDEX", "Starting note index is outside the song.");
            return;
        }
        control.inBackground(function () {
            playOne(song, Math.floor(index), 0, false);
        });
    }

    //% block="play song %song from elapsed time %beats beats"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function playSongFromTime(song: Song, beats: number): void {
        if (beats < 0) {
            reportError("BAD_START_TIME", "Starting playback time cannot be negative.");
            return;
        }
        control.inBackground(function () {
            playOne(song, 0, beats * beatMilliseconds(song), false);
        });
    }

    //% block="pause song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function pauseSong(song: Song): void {
        if (song && song.isPlaying) song.pauseRequested = true;
    }

    //% block="resume song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function resumeSong(song: Song): void {
        if (song && song.isPlaying) song.pauseRequested = false;
    }

    //% block="stop song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function stopSong(song: Song): void {
        if (song && song.isPlaying) {
            song.stopRequested = true;
            song.pauseRequested = false;
            music.stopAllSounds();
        }
    }

    //% block="create note pitches %pitches duration %duration"
    //% blockNamespace=songStudio
    export function createNote(pitch: any, duration: any): SongNote {
        return new SongNote(pitch, duration);
    }

    //% block="create chord pitches %pitches duration %duration"
    //% blockNamespace=songStudio
    export function createChord(pitches: any[], duration: any): SongNote {
        return new SongNote(pitches, duration);
    }

    //% block="create rest for %beats beats"
    //% blockNamespace=songStudio
    export function createRest(beats: number): number {
        if (beats <= 0) reportError("BAD_REST", "Rest duration must be greater than zero.");
        return beats;
    }

    //% block="fraction %numerator / %denominator of a bar"
    //% blockNamespace=songStudio
    export function Fraction(numerator: number, denominator: number): BarFraction {
        return new BarFraction(numerator, denominator);
    }

    //% block="MIDI pitch %midi"
    //% blockNamespace=songStudio
    export function midiPitch(midi: number): NumericPitch {
        if (midi < 0 || midi > 127 || Math.floor(midi) != midi) {
            reportError("BAD_MIDI", "MIDI pitch must be a whole number from 0 to 127.");
            return new NumericPitch(0, true);
        }
        return new NumericPitch(midi, true);
    }

    //% block="frequency pitch %hz Hz"
    //% blockNamespace=songStudio
    export function frequencyPitch(hz: number): NumericPitch {
        if (hz < 20 || hz > 20000) {
            reportError("BAD_FREQUENCY", "Frequency must be between 20 and 20000 Hz.");
            return new NumericPitch(0, false);
        }
        return new NumericPitch(hz, false);
    }

    //% block="add note %note to song %song"
    //% note.shadow=variables_get
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function addNote(song: Song, note: any): void {
        if (!song || song.deleted) return;
        song.notes.push(note);
    }

    //% block="insert note %note into song %song before index %index"
    //% note.shadow=variables_get
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function insertNote(song: Song, index: number, note: any): void {
        if (!song || song.deleted) return;
        if (index < 0 || index > song.notes.length) {
            reportError("BAD_INDEX", "Insert index must be from 0 to the current note count. The new note is inserted before that index.");
            return;
        }
        song.notes.insertAt(Math.floor(index), note);
    }

    //% block="remove note at index %index from song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function removeNote(song: Song, index: number): void {
        if (!song || index < 0 || index >= song.notes.length) {
            reportError("BAD_INDEX", "Cannot remove a note: index is outside the song.");
            return;
        }
        song.notes.removeAt(Math.floor(index));
    }

    //% block="replace note at index %index in song %song with %note"
    //% song.shadow=variables_get
    //% note.shadow=variables_get
    //% blockNamespace=songStudio
    export function replaceNote(song: Song, index: number, note: any): void {
        if (!song || index < 0 || index >= song.notes.length) {
            reportError("BAD_INDEX", "Cannot replace a note: index is outside the song.");
            return;
        }
        song.notes[index] = note;
    }

    //% block="clear song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function clearSong(song: Song): void {
        if (song) song.notes = [];
    }

    //% block="rename song from %oldSongName to %newSongName"
    //% blockNamespace=songStudio
    export function rename(oldSongName: string, newSongName: string): void {
        let song = findSongByName(oldSongName);
        if (!song) {
            reportError("SONG_NOT_FOUND", "No song named '" + oldSongName + "' exists.");
            return;
        }
        if (findSongByName(newSongName)) {
            reportError("DUPLICATE_NAME", "A song named '" + newSongName + "' already exists.");
            return;
        }
        song.name = newSongName;
    }

    //% block="delete song %song"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function deleteSong(song: Song): void {
        if (!song) return;
        stopSong(song);
        song.deleted = true;
        for (let i = registry.length - 1; i >= 0; i--) {
            if (registry[i].uid == song.uid) registry.removeAt(i);
        }
    }

    //% block="song %song note count"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function noteCount(song: Song): number {
        return song ? song.notes.length : 0;
    }

    //% block="song %song duration in milliseconds"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function songDuration(song: Song): number {
        if (!song) return 0;
        let total = 0;
        for (let i = 0; i < song.notes.length; i++) total += itemDurationMs(song, song.notes[i]);
        return total;
    }

    //% block="song %song is playing"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function isSongPlaying(song: Song): boolean {
        return !!song && song.isPlaying;
    }

    //% block="song %song is paused"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function isSongPaused(song: Song): boolean {
        return !!song && song.isPaused;
    }

    //% block="song %song has finished"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function hasSongFinished(song: Song): boolean {
        return !!song && song.hasFinished;
    }

    //% block="song %song elapsed playback time in milliseconds"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function elapsedPlaybackTime(song: Song): number {
        return song ? song.elapsedPlaybackTime : 0;
    }

    //% block="song %song current note index"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function currentNoteIndex(song: Song): number {
        return song ? song.currentIndex : -1;
    }

    //% block="song %song current note"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function currentNote(song: Song): SongNote {
        return song ? song.currentNote : null;
    }

    //% block="song %song contains rests"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function containsRests(song: Song): boolean {
        if (!song) return false;
        for (let i = 0; i < song.notes.length; i++) if (typeof song.notes[i] == "number") return true;
        return false;
    }

    //% block="note %note pitch frequency"
    //% note.shadow=variables_get
    //% blockNamespace=songStudio
    export function noteFrequency(note: SongNote): number {
        if (!note || note.pitches.length == 0) return 0;
        return note.pitches[0];
    }

    //% block="note %note pitch count"
    //% note.shadow=variables_get
    //% blockNamespace=songStudio
    export function chordPitchCount(note: SongNote): number {
        return note ? note.pitches.length : 0;
    }

    //% block="transpose song %song by %semitones semitones"
    //% song.shadow=variables_get
    //% blockNamespace=songStudio
    export function transposeSong(song: Song, semitones: number): void {
        if (!song) return;
        song.keySignature += semitones;
        if (song.keySignature > 12 || song.keySignature < -12) {
            reportError("BAD_TRANSPOSITION", "Song transposition is limited to -12 through +12 semitones.");
            song.keySignature -= semitones;
        }
    }

    //% block="song studio has error"
    //% blockNamespace=songStudio
    export function hasError(): boolean {
        return lastErrorCode != "";
    }

    //% block="song studio last error code"
    //% blockNamespace=songStudio
    export function lastError(): string {
        return lastErrorCode;
    }

    //% block="song studio last error message"
    //% blockNamespace=songStudio
    export function lastErrorText(): string {
        return storedErrorMessage;
    }

    //% block="clear song studio error"
    //% blockNamespace=songStudio
    export function clearError(): void {
        lastErrorCode = "";
        storedErrorMessage = "";
    }

    //% block="last event song"
    //% blockNamespace=songStudio
    export function eventSong(): Song {
        return lastEventSong;
    }

    //% block="last event note"
    //% blockNamespace=songStudio
    export function eventNote(): SongNote {
        return lastEventNote;
    }

    //% block="on song started"
    //% blockNamespace=songStudio
    export function onSongStarted(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_SONG_STARTED, handler);
    }

    //% block="on note started"
    //% blockNamespace=songStudio
    export function onNoteStarted(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_NOTE_STARTED, handler);
    }

    //% block="on note finished"
    //% blockNamespace=songStudio
    export function onNoteFinished(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_NOTE_FINISHED, handler);
    }

    //% block="on song finished"
    //% blockNamespace=songStudio
    export function onSongFinished(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_SONG_FINISHED, handler);
    }

    //% block="on song stopped"
    //% blockNamespace=songStudio
    export function onSongStopped(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_SONG_STOPPED, handler);
    }

    //% block="on song looped"
    //% blockNamespace=songStudio
    export function onSongLooped(handler: () => void): void {
        control.onEvent(EVENT_SOURCE, EVENT_LOOPED, handler);
    }
}
