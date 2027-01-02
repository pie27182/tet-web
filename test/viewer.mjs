import assert from "node:assert/strict";
import test from "node:test";

globalThis.devicePixelRatio ??= 1;
const { Field, Piece } = await import("../page/src/rules.js");
const { Watched, ownField, readField } = await import("../page/src/watched.js");
const { Viewer, blocksOf, inMiddle, inOrder } = await import("../page/src/viewer.js");

const sent = (field) => btoa(String.fromCharCode(...ownField(field)));
const empty = { seat: 0, cells: new Uint8Array(200), next: [], hold: null };
const players = [0, 2, 3].map((seat) => ({ seat, out: false }));

test("a field comes back as it went out", () => {
    const field = new Field(), piece = Object.assign(new Piece(0), { left: 3, top: -1 });
    field.set(9, 19, 15);
    const read = readField(sent({
        seat: 3, cells: field.cells.slice(200), piece, next: [1, 2, 3, 4, 5, 6].map((type) => new Piece(type).box),
        hold: new Piece(2).box, items: [4, 0, 30],
    }));
    assert.equal(read.cells[199], 15);
    assert.deepEqual([read.piece.left, read.piece.top, [...read.piece.box]], [3, -1, [...piece.box]]);
    assert.deepEqual([...read.next[0]], [...new Piece(1).box]);
    assert.deepEqual([...read.hold], [...new Piece(2).box]);
    assert.deepEqual(read.items, [4, 0, 22]);
    assert.equal(readField(sent(empty)).piece, null);
});

test("what is no field is left out", () => {
    for (const text of [undefined, "", "?", btoa("HOC2"), btoa("x".repeat(372))]) assert.equal(readField(text), null);
});

test("a game is shown once all who play are there, until two seconds after the last field", () => {
    const watched = new Watched(() => {}), hear = (seat, now) =>
        watched.hears({ event: "field", seat, field: sent(empty) }, now);
    watched.hears({ event: "game", game: 5, players: [{ seat: 0 }, { seat: 2 }, { seat: 3, out: true }] }, 0);
    hear(0, 10);
    assert.equal(watched.seen(20), null);
    hear(2, 30);
    assert.equal(watched.seen(2029).game, 5);
    assert.equal(watched.seen(2030), null);
    watched.hears({ event: "game", game: 6, players: [{ seat: 0 }, { seat: 2 }] }, 2100);
    hear(0, 2100);
    assert.equal(watched.seen(2101), null);                 // the field of the game before is not one of this
});

test("the chosen field is the large one, else the first (0x666508)", () => {
    const seats = (seat) => inOrder(players, seat).map((player) => player.seat);
    assert.deepEqual(seats(null), [0, 2, 3]);
    assert.deepEqual(seats(3), [3, 0, 2]);
    assert.deepEqual(seats(1), [0, 2, 3]);
});

test("the large field has the piece and its ghost, the small ones only what has landed (0x66eeb6)", () => {
    const cells = new Uint8Array(200);
    cells[190] = 9;
    const box = new Uint8Array(16);
    box.set([2, 2], 0);
    const field = { cells, piece: { box, left: 0, top: 3 } };
    assert.deepEqual(blocksOf({}, field, true),
                     [[0, 19, 9], [0, 18, 2, true], [1, 18, 2, true], [0, 3, 2], [1, 3, 2]]);
    assert.deepEqual(blocksOf({}, field, false), [[0, 19, 9]]);
    assert.deepEqual(blocksOf({ out: true }, field, true), [[0, 19, 47]]);
    field.piece.top = -1;                                   // above the field
    assert.equal(blocksOf({}, field, true).length, 3);
    field.piece.left = -1e9;
    assert.equal(blocksOf({}, field, true).length, 1);
});

test("a next piece stands in the middle of its cells (0x66e7b6)", () => {
    assert.deepEqual(inMiddle([0, 7, 0, 0, 7, 7, 7], 12), [[18, 12, 7], [6, 24, 7], [18, 24, 7], [30, 24, 7]]);
});

test("the keys 1 to 6 choose the seat of somebody who plays", () => {
    const viewer = new Viewer({ watch: { own: true }, lobby: { social: { watched: { game: { players } } } } });
    viewer.update = () => {};
    viewer.press("Digit3");
    assert.equal(viewer.seat, null);                        // nothing is shown
    viewer.shown = true;
    viewer.press("Digit3");
    assert.equal(viewer.seat, 2);
    viewer.press("Digit2");                                 // nobody plays there
    viewer.press("KeyQ");
    assert.equal(viewer.seat, 2);
    viewer.press("Numpad4");
    assert.equal(viewer.seat, 3);
});
