# The same game

Who plays in a browser and who plays with `Tet4.exe` 1.3.4 have the same game in the same room, and neither has an
advantage. The original is the specification, not today's Tetris: where it is odd, or has a fault, so has this one.

**The same have to be**

- time: ticks, falling, soft and hard drop, how a held key repeats, the delay until a piece locks and the next one comes;
- pieces: shapes, where they appear, how they turn and which places are tried, the bag, hold, the next pieces;
- lines: what counts as a T-Spin, a combo, back-to-back or Bravo, points, levels, the rows sent and their holes, the end;
- items and the Happy Cube: the chances, whom they hit, how long they last;
- modes: No Item, Item, Race, Survival, Painting, practice and the three of Single Mode, with their maps and clocks;
- messages: each byte, their order, who sends what and when, also for those who come late, watch or lose the connection;
- results, ranks and all figures that are kept.

**Its own may be** how the page draws, plays sounds, keeps settings, takes touches and speaks English, as long as nothing
above changes.

## Evidence

1. `Tet4.exe` 1.3.4: its functions, tables and constants. Where a decompiler is unclear, the machine code.
2. The game's other files: layouts, texts, maps.
3. `messages.txt` of [tet-hgwire], for how a message is written. What a server believes says nothing about the game.

A rule of the Tetris Guideline or of SRS is none here until it is found in the original. What cannot be found is left out.

## A change of the game

- says where in the original the rule is: an address, a table, an offset;
- has a test with the number from there, and with the bytes if a message changes. An old test may be wrong: believe the
  original;
- says what was compared, and what was not. What no reading settles is played in both clients, with the same keys on the
  same field;
- keeps the number and the order of random draws. See below.

There are no switches for another way to play.

## Chance

The original starts C's random numbers with the second in which the program starts (0x4d0c50). `rand` of its MSVCR90 is
`state = state * 214013 + 2531011`, and gives `(state >> 16) & 0x7fff`. All of these take from the one stream:

| | |
|---|---|
| 0x57ffe0, 0x56eb50 → 0x57d020 | a new round empties the bag and goes on in the stream |
| 0x4e29e0 → 0x580bd0 → 0x57fd20 | after the countdown the first tick fills all places for pieces |
| 0x57be10, 0x56ea60 → 0x4e7840 | a piece: `rand() % left` takes one out of the bag, in order; also for the last |
| 0x4c49d0, 0x4c4200 | the Happy Cube: whether one comes, and at a new bag where |
| 0x4b90d0 → 0x4b8e40 | the music of a game, once if it is on |
| 0x4e3650 | the hole of the rows that a clear or a combo sends |
| 0x4c09b0, 0x4e6260 | an item: whether, which, and in which cell |

Run from the machine code, the seed 0 begins with the pieces `3451620153` without music and `5426130604` with it. `?seed=123`
sets the beginning here.

In rooms without a map, and if all in them can, the server may give all [the same pieces][shared]. Then the pieces have a
stream of their own, with an empty bag in each round. The original alone does not know this and plays with its own.

[tet-hgwire]: https://github.com/pie27182/tet-hgwire
[shared]: https://github.com/pie27182/tet-hgwire/blob/main/PROTOCOL.md#shared-piece-seed-for-capable-clients
