# Song Studio

A compact music composition and playback extension for **Microsoft MakeCode for micro:bit**.

Song Studio adds typed notes, chords, rests, tempo and time-signature-aware durations, transposition, song editing, playback controls, reporters and playback events.

> **Status:** Initial implementation (0.1.0). This package has been authored as a MakeCode extension, but it has not yet been compiled or tested on physical micro:bit hardware. Please import it into MakeCode and test it before relying on it in a project.

## Add to MakeCode

1. Create or open a micro:bit project at <https://makecode.microbit.org/>.
2. Open **Extensions** from the gear menu.
3. Paste the GitHub repository URL after you publish this folder to a repository.
4. Alternatively, use **Import** / the local extension workflow supported by your MakeCode editor.

## Basic TypeScript

```typescript
let tune = new songStudio.Song(
    "Tune",
    [
        songStudio.createNote(songStudio.C4, 1),
        songStudio.createNote(songStudio.D4, 1),
        songStudio.createNote(songStudio.E4, 2),
        1, // one-beat rest
        songStudio.createChord(["C4", "E4", "G4"], 2)
    ],
    120,       // tempo in quarter-note beats per minute
    "4/4",     // time signature
    0          // semitone transposition from C
)

tune.play()
```

The constructor takes **all song properties**:

```typescript
new songStudio.Song(name, notes, tempo, timeSignature, keySignature)
```

Defaults are `120`, `"4/4"` and `0` respectively, but they can all be supplied explicitly.

## Notes, chords and rests

```typescript
songStudio.createNote(songStudio.C4, 1)
songStudio.createNote(songStudio.Bb4, 0.5)
songStudio.createNote("F#5", songStudio.Fraction(1, 2))

songStudio.createChord(["C4", "E4", "G4"], 1)
songStudio.createRest(2)
```

- `Pitch` is its own data type. Common octave-4 values are supplied as `songStudio.C4`, `songStudio.D4`, `songStudio.Bb4`, etc.
- Note letters are uppercase: `A` to `G`.
- `b` is a lowercase flat; `#` is a sharp.
- Examples: `"Bb4"`, `"F#5"`, `"C4"`.
- Octaves are optional. An octave-less note such as `"C"` defaults to C4.
- `"b4"` is invalid; it is not interpreted as B-flat.
- `createNote` accepts a single pitch. `createChord` accepts an array of pitches.
- A bare number in the song's `notes` array is a rest duration in beats.
- Use `midiPitch(60)` or `frequencyPitch(440)` when you want to make numeric pitch units explicit.

### Duration rules

| Duration | Meaning |
|---|---|
| `1` | One quarter-note beat |
| `0.5` | Half a beat |
| `0.25` | Quarter of a beat |
| `Fraction(1, 2)` | Half a bar |
| `Fraction(1, 4)` | Quarter of a bar |

`Fraction(a, b)` is deliberately a separate object because JavaScript evaluates `1 / 2` to `0.5` before a function receives it. A decimal and a bar fraction therefore remain distinguishable.

Tempo is measured in quarter-note beats per minute. A bar's quarter-note beat count is `numerator * 4 / denominator`. For example, a 6/8 bar contains three quarter-note beats for duration calculations.

## Editing songs

```typescript
songStudio.addNote(tune, songStudio.createNote("G4", 1))
songStudio.insertNote(tune, 4, songStudio.createNote("A4", 1))
songStudio.removeNote(tune, 2)
songStudio.replaceNote(tune, 0, songStudio.createNote("C5", 2))
songStudio.clearSong(tune)
songStudio.rename("Tune", "New Tune")
songStudio.deleteSong(tune)
```

`insertNote(song, index, note)` inserts **before** the given zero-based index. Existing items at that index and after it move one position to the right. An index equal to the current note count appends to the end.

Song names are unique in this initial version, so `rename(oldSongName, newSongName)` is unambiguous. Each song also has an internal UID. Deleting a song removes it from the extension's registry and marks that object as deleted; references still held by your program are not magically erased, and attempting to play a deleted song reports an error.

## Properties

Song properties are ordinary fields:

```typescript
tune.name = "New name"
tune.tempo = 96
tune.timeSignature = "3/4"
tune.keySignature = 2
```

`keySignature` is implemented as semitone transposition from C, not as a traditional written key signature. Values from -11 to +11 are accepted, as are +12 and -12.

## Playback

```typescript
tune.play()                              // foreground, waits until finished
songStudio.playSongInBackground(tune)    // background
songStudio.playSongLoopingInBackground(tune)

songStudio.playSongFromIndex(tune, 4)    // from note index 4
songStudio.playSongFromTime(tune, 10)    // from 10 quarter-note beats in

songStudio.pauseSong(tune)
songStudio.resumeSong(tune)
songStudio.stopSong(tune)
```

The two `playSongFrom...` functions are deliberately separate, so a start position is never ambiguous.

The micro:bit's built-in speaker is monophonic. Chords are therefore arpeggiated evenly across the chord's duration; they are not truly simultaneous/polyphonic. Playback uses the existing `music` API.

## Reporters

Examples:

```typescript
songStudio.noteCount(tune)
songStudio.songDuration(tune)
songStudio.isSongPlaying(tune)
songStudio.isSongPaused(tune)
songStudio.hasSongFinished(tune)
songStudio.elapsedPlaybackTime(tune)
songStudio.currentNoteIndex(tune)
songStudio.currentNote(tune)
songStudio.containsRests(tune)

songStudio.noteFrequency(tune.currentNote)
songStudio.chordPitchCount(tune.currentNote)
```

The `currentNote` reporter returns a `SongNote`, whose `pitches` array can be inspected in TypeScript. The first pitch frequency reporter is `noteFrequency(note)`.

## Playback events

```typescript
songStudio.onSongStarted(() => {
    basic.showString("START")
})

songStudio.onNoteStarted(() => {
    // The current event's song and note are available through reporters.
    let playingSong = songStudio.eventSong()
    let playingNote = songStudio.eventNote()
})

songStudio.onNoteFinished(() => {})
songStudio.onSongFinished(() => {})
songStudio.onSongStopped(() => {})
songStudio.onSongLooped(() => {})
```

Event handlers receive no direct parameters because MakeCode's event blocks are easiest to use without callback arguments. Use `eventSong()` and `eventNote()` inside the handler to retrieve the event context.

## Error reporting

```typescript
if (songStudio.hasError()) {
    basic.showString(songStudio.lastError())
    basic.showString(songStudio.lastErrorText())
    songStudio.clearError()
}
```

Errors are recorded rather than thrown. The latest error replaces the previous one. Validation includes note names, durations, tempo, time signatures, transposition, array indices and song names.

## Blocks editor notes

Song Studio marks its public functions for Blocks and provides variable sockets for song and note objects. MakeCode's Blocks editor does not provide a runtime-generated dropdown listing every object variable in the project. Instead, create a Song variable and plug it into the song input, or use the standard Variables flyout. Song properties such as `tempo`, `timeSignature` and `keySignature` are directly editable in TypeScript; use the variable/property blocks generated by MakeCode where available.

## Known limitations in this first version

- This is an initial source package and needs a MakeCode compile pass. Some advanced TypeScript features can differ between standard TypeScript and PXT's compiler.
- Playback is single-song-at-a-time within Song Studio. Starting another Song Studio song stops the previous one.
- Chords are arpeggiated because the built-in micro:bit speaker is monophonic.
- Pause is checked between notes, so it takes effect at a note boundary rather than cutting a tone at an arbitrary instant.
- Seeking by elapsed time starts at the first note whose end reaches or passes the requested time; it does not begin part-way through a note.
- `songDuration()` reports the notated duration and does not include hardware scheduling overhead.
- Song names are unique. The internal UID is available as `song.uid` for identity checks.
- Error handling stores the most recent error; it does not throw exceptions.

## Repository contents

- `pxt.json` — MakeCode extension metadata.
- `main.ts` — extension implementation.
- `README.md` — API reference and usage examples.

## Licence

MIT
