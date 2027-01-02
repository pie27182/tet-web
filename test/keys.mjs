import assert from "node:assert/strict";
import test from "node:test";

globalThis.devicePixelRatio = 1;
globalThis.localStorage = {};
globalThis.addEventListener = () => {};
globalThis.Worker = class { postMessage() {} };
globalThis.document = { querySelector: () => null, addEventListener() {}, createElement: () => ({ getContext: () => ({}), style: {} }) };
const { Keys, MOVES, actionOf, bindings, hasItsKey } = await import("../page/src/keys.js");
const { chosen } = await import("../page/src/keys-window.js");
const { Room } = await import("../page/src/room.js");

test("without own keys each does what it does in the original (0x4e57e0)", () => {
    const keys = { KeyQ: "place1", KeyW: "place2", KeyE: "self", KeyA: "place3", KeyS: "place4", KeyD: "place5",
                   Digit1: "seat1", Digit6: "seat6", Backquote: "auto", KeyV: "auto", KeyT: "discard", KeyR: "discard",
                   Tab: "order", KeyG: "ghost", KeyC: "hold", Space: "drop", Numpad7: "counterclockwise", F2: undefined };
    for (const [code, action] of Object.entries(keys)) assert.equal(actionOf(code), action, code);
    assert.equal(actionOf("Numpad4", { numpad: 2 }), "seat4");
});

test("a key that the player gives to another action does only that", () => {
    const keys = { left: ["KeyA"], right: ["KeyD"], down: ["KeyS"] };      // as kept before items had own keys
    const all = bindings(keys);
    assert.deepEqual([all.place3, all.place4, all.place5, all.place1], [[], [], [], ["KeyQ"]]);
    assert.equal(actionOf("KeyA", { keys }), "left");
    assert.equal(actionOf("ArrowLeft", { keys }), undefined);
    assert.deepEqual([hasItsKey("place3", keys), hasItsKey("place1", keys), hasItsKey("place3", null)], [false, true, true]);
    assert.equal(actionOf("Numpad4", { keys: { hold: ["Numpad4"] } }), "hold");    // also before the number pad's own
});

test("only the original's keys are kept as none, and a piece cannot be without keys to move it", () => {
    const all = bindings();
    assert.equal(chosen({ ...all }), null);
    assert.deepEqual(chosen({ ...all, ghost: [] }).ghost, []);
    for (const action of MOVES) assert.equal(typeof chosen({ ...all, [action]: [] }), "string");
});

test("in a game items, the ghost and the piece follow the player's keys", () => {
    const done = [], event = (code, more = {}) => ({ code, target: { closest: () => null, matches: () => false },
                                                     preventDefault() { done.push("kept"); }, ...more });
    const room = Object.assign(Object.create(Room.prototype), {
        play: {}, countdown: 0, seat: 2, isPlayingMember: () => true, viewer: { press() {} },
        keys: new Keys((action) => done.push(action), { keys: { left: ["KeyA"], drop: ["KeyS"], auto: ["ControlLeft"], ghost: ["KeyH"], counterclockwise: ["KeyG"] } }),
        useFirstItem: (seat) => done.push(seat), choose: (changes) => done.push(Object.keys(changes)[0]),
        useKey(...key) { key[0] === "auto" ? done.push("auto") : Room.prototype.useKey.apply(this, key); },
        askToStart() { assert.fail("in a game"); },
    });
    for (const [name, value] of Object.entries({ withItems: true, modeLetter: "Y", me: {} })) Object.defineProperty(room, name, { value });
    const press = (...key) => { done.length = 0; room.press(event(...key)); return done.slice(); };
    assert.deepEqual(press("KeyA"), ["left", "kept"]);
    assert.deepEqual(press("KeyS", { ctrlKey: true }), ["kept", "drop", "kept"]);          // Ctrl+S starts only between games
    assert.deepEqual(press("ControlLeft", { ctrlKey: true }), ["auto", "kept"]);
    assert.deepEqual(press("KeyE"), [2, "kept"]);
    assert.deepEqual(press("Digit4"), [3, "kept"]);
    assert.deepEqual(press("Digit4", { repeat: true }), ["kept"]);
    assert.deepEqual(press("Digit4", { ctrlKey: true }), []);                       // the browser's own
    assert.deepEqual(press("KeyH"), ["ghost", "kept"]);
    assert.deepEqual(press("KeyG"), ["counterclockwise", "kept"]);
    room.play = null;
    assert.deepEqual(press("Tab"), []);
});

test("held down and to a side, the next piece goes on down and to that side (0x4d09e8, 0x4d0a3e, 0x4c99d0)", () => {
    const own = { left: ["KeyA"], right: ["KeyD"], down: ["KeyS"] };
    for (const order of [["KeyS", "KeyA"], ["KeyA", "KeyS"]]) for (const hard of [false, true]) {
        const moves = [], keys = new Keys((action) => { moves.push(action); }, { keys: own, speeds: { das: 100, arr: 30, sdf: 30 } });
        for (const code of order) keys.press({ code });
        keys.update(100);
        if (hard) keys.press({ code: "Space" });
        keys.suppressRepeats();                     // it has landed
        moves.length = 0;
        for (let at = 0; at < 3; at++) keys.update(30);
        assert.deepEqual(moves, ["left", "left", "left"], order.join());
        assert.equal(keys.softDrop(), 30);
    }
});
