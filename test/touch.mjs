import assert from "node:assert/strict";
import test from "node:test";
import { TouchGesture, gestureMetrics } from "../page/src/gesture.js";
import { Keys } from "../page/src/keys.js";

const metrics = gestureMetrics(390, 844);
const { unit } = metrics;
const rect = { left: 100, top: 50, width: 112, height: 224 };       // its middle is 156
const FRAME = 16;

/** Fingers that move evenly, a step each frame; `did` has what came of it and when. */
function hand(lean) {
    const did = [], at = new Map();
    let now = 0;
    const gesture = new TouchGesture({
        action: (action) => did.push(action), soft: (on) => did.push(on ? "soft" : "no soft"),
    }, metrics, lean);
    const wait = (time) => {
        for (const end = now + time; now < end;) gesture.update(now += Math.min(8, end - now));
    };
    return {
        gesture, did, wait,
        lean: gesture.lean,
        take: () => did.splice(0),
        down(id = 1, x = 200, y = 300, more) {
            at.set(id, [x, y]);
            gesture.down(id, x, y, now, rect, more);
        },
        /** By so many units, to the right and down. */
        go(right, down, time, id = 1) {
            const [x, y] = at.get(id), steps = Math.max(1, Math.round(time / FRAME));
            for (let step = 1; step <= steps; step++) {
                wait(time / steps);
                at.set(id, [x + right * unit * step / steps, y + down * unit * step / steps]);
                gesture.move(id, ...at.get(id), now);
            }
        },
        up(id = 1, cancelled = false) {
            return gesture.up(id, ...at.get(id), now, cancelled);
        },
        swipe(right, down, time, more) {
            this.down(1, 200, 300, more);
            this.go(right, down, time);
            this.up();
            wait(200);
            return this.take();
        },
    };
}

/** To this many degrees from straight down, to the right. */
const towards = (angle, way) => [way * Math.sin(angle * Math.PI / 180), way * Math.cos(angle * Math.PI / 180)];

test("distances come from the short side of the screen, within bounds", () => {
    assert.equal(gestureMetrics(320, 480).unit, 24);
    assert.equal(gestureMetrics(1200, 800).unit, 44);
    assert.deepEqual(gestureMetrics(844, 390), metrics);
});

test("a flick down drops before the finger leaves, and once", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0, 2, 48);
    assert.deepEqual(did, ["drop"]);
    finger.go(0, 3, 64);
    finger.up();
    assert.deepEqual(did, ["drop"]);
});

test("a flick down never moves the piece, in whatever way the thumb goes", () => {
    for (const angle of [-38, -25, -10, 0, 10, 25, 38]) {
        for (const time of [50, 80, 110]) {
            assert.deepEqual(hand().swipe(...towards(angle, 3), time), ["drop"], `${angle} degrees in ${time} ms`);
        }
    }
});

test("a flick down that starts or ends askew is a drop alone", () => {
    for (const side of [-1, 1]) {
        const finger = hand(), { did } = finger;
        finger.down();
        finger.go(0.35 * side, 0.3, 16);
        finger.go(0.1 * side, 1.2, 32);
        finger.go(-0.9 * side, 0.9, 32);
        finger.up();
        assert.deepEqual(did, ["drop"]);
    }
});

test("a short flick, and one after which the finger stays for a moment, drop too", () => {
    assert.deepEqual(hand().swipe(0.1, 0.9, 48), ["drop"]);
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0.3, 1.2, 64);
    finger.wait(40);
    finger.up();
    assert.equal(did.filter((what) => what === "drop").length, 1);
});

test("a flick drops after a drag and after a rest, without one more column", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(1.3, 0, 120);                             // the next column is near
    assert.deepEqual(finger.take(), ["right", "right"]);
    finger.go(0.4, 2.4, 64);
    assert.deepEqual(finger.take(), ["drop"]);
    finger.up();
    finger.down();
    finger.wait(600);
    finger.go(0.4, 2.4, 64);
    assert.deepEqual(did, ["drop"]);
});

test("down is what it is for the player: each hand learns from its own drops", () => {
    const askew = towards(57, 3), finger = hand();
    assert.ok(!finger.swipe(...askew, 64).includes("drop"));
    for (let time = 0; time < 12; time++) finger.swipe(...towards(40, 3), 64);
    assert.ok(finger.lean.right > 30 && finger.lean.right <= 35);
    assert.deepEqual(finger.swipe(...askew, 64), ["drop"]);
    assert.ok(!finger.swipe(...askew, 64, { hand: "left" }).includes("drop"));
    assert.ok(!finger.swipe(-askew[0], askew[1], 64).includes("drop"), "to the other side nothing changes");
    assert.ok(finger.swipe(...towards(70, 3), 64).every((what) => what === "right"));
});

test("a drag sideways moves a column at a time, both ways, and neither falls nor drops", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0.45, 0, 32);
    assert.deepEqual(finger.take(), ["right"]);
    finger.go(1.2, 0, 64);
    assert.deepEqual(finger.take(), ["right", "right"]);
    finger.go(-1.1, 0, 64);
    assert.deepEqual(finger.take(), ["left", "left"]);
    finger.up();
    assert.deepEqual(did, []);
    for (const time of [64, 300]) {
        const all = finger.swipe(...towards(65, 3.2), time);
        assert.ok(all.length > 3 && all.every((what) => what === "right"), `${all}`);
    }
});

test("a short swipe sideways is one column", () => {
    for (const way of [0.38, 0.6, 1]) assert.deepEqual(hand().swipe(-way, 0.05, 48), ["left"]);
});

test("a slow drag down is a soft drop until the finger goes back up, and moves nothing", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0.5, 1.5, 300);
    finger.wait(300);
    assert.deepEqual(finger.take(), ["soft"]);
    finger.go(0, -0.6, 100);
    assert.deepEqual(finger.take(), ["no soft"]);
    finger.up();
    assert.deepEqual(did, []);
    assert.deepEqual(finger.swipe(0, 2, 400), ["soft", "no soft"]);
});

test("a quick pull down that stops is a soft drop, though the finger is still", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0, 2, 90);
    assert.deepEqual(did, []);
    finger.wait(100);
    assert.deepEqual(did, ["soft"]);
});

test("from a soft drop one can go sideways, and flick", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0, 1.5, 300);
    finger.go(1.5, 0, 200);
    assert.equal(did[0], "soft");
    assert.ok(did.slice(1).length >= 2 && did.slice(1).every((what) => what === "right"));
    finger.take();
    finger.go(0, 3, 64);
    assert.deepEqual(did, ["no soft", "drop"]);
});

test("a flick up holds, and the way back from a soft drop does not", () => {
    for (const angle of [-25, 0, 25]) assert.deepEqual(hand().swipe(...towards(180 + angle, 2.5), 64), ["hold"]);
    assert.deepEqual(hand().swipe(0, -2.5, 500), []);
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0, 1.5, 300);
    finger.go(0, -2.5, 64);
    finger.up();
    assert.deepEqual(did, ["soft", "no soft"]);
});

test("the way back after a flick does nothing; after a rest the finger plays on", () => {
    const finger = hand(), { did } = finger;
    finger.down();
    finger.go(0, 2.5, 64);
    finger.go(0.5, -2.5, 64);
    assert.deepEqual(finger.take(), ["drop"]);
    finger.wait(100);
    finger.go(0.5, 0, 32);
    assert.deepEqual(finger.take(), ["right"]);
    finger.up();
    assert.deepEqual(did, []);
});

test("what was begun with one piece does not drop the next", () => {
    const finger = hand(), { did, gesture } = finger;
    finger.down();
    finger.go(0, 1.5, 300);
    gesture.pieceChanged();                             // it landed
    assert.deepEqual(finger.take(), ["soft", "no soft"]);
    finger.go(0, 3, 64);
    assert.deepEqual(did, []);
    finger.go(1.5, 0, 100);                             // but it can be steered
    assert.ok(did.length && did.every((what) => what === "right"));
    finger.up();

    finger.take();
    finger.down();
    finger.go(0, 1, 32);
    gesture.pieceChanged();
    finger.go(0, 3, 64);
    finger.up();
    assert.deepEqual(did, []);

    finger.down();
    finger.go(1, 0, 60);
    finger.take();
    gesture.pieceChanged();
    finger.go(0.75, 0, 32);
    assert.deepEqual(did, ["right"]);
});

test("a tap turns to its side of the field; a long one and one that moved do not", () => {
    const finger = hand(), { did } = finger;
    for (const x of [150, 162]) {
        finger.down(1, x);
        finger.go(0.1, 0.1, 50);
        finger.up();
    }
    assert.deepEqual(finger.take(), ["counterclockwise", "clockwise"]);
    finger.down();
    finger.wait(500);
    finger.up();
    finger.down();
    finger.go(0, 0.6, 100);
    finger.go(0, -0.6, 100);
    finger.up();
    assert.deepEqual(did, []);
});

test("one finger steers while the other turns, drops and holds", () => {
    const finger = hand(), { did } = finger;
    finger.down(1, 60);
    finger.go(1.2, 0, 60);
    assert.deepEqual(finger.take(), ["right", "right"]);
    finger.down(2, 300);
    finger.wait(40);
    finger.up(2);
    assert.deepEqual(finger.take(), ["clockwise"]);
    finger.down(2, 300);
    finger.go(-0.5, 2, 48, 2);
    finger.up(2);
    assert.deepEqual(finger.take(), ["drop"]);
    finger.gesture.pieceChanged();
    finger.go(-1.1, 0, 60);
    assert.deepEqual(finger.take(), ["left", "left"]);
    finger.down(2, 300);
    finger.go(0, -2, 48, 2);
    assert.deepEqual(did, ["hold"]);
});

test("the soft drop lasts until the last finger that holds it leaves", () => {
    const finger = hand(), { did } = finger;
    finger.down(1);
    finger.down(2, 300);
    finger.go(0, 1.2, 200, 1);
    finger.go(0, 1.2, 200, 2);
    finger.wait(100);
    finger.up(1);
    assert.deepEqual(finger.take(), ["soft"]);
    finger.gesture.cancelAll();
    assert.deepEqual(did, ["no soft"]);
    assert.equal(finger.gesture.pointerCount, 0);
});

test("a button is pressed by a tap, and not by a swipe over it; what the system takes away does nothing", () => {
    const finger = hand(), { did } = finger;
    finger.down(1, 150, 200, { taps: false });
    assert.equal(finger.up(), false);
    finger.down(1, 150, 200, { taps: false });
    finger.go(0.5, 0, 32);
    assert.equal(finger.up(), true);
    assert.deepEqual(finger.take(), ["right"]);
    finger.down();
    finger.go(0, 1, 32);
    assert.equal(finger.up(1, true), false);
    assert.deepEqual(did, []);
});

test("touch soft drop is held through Keys without an initial action", () => {
    const actions = [];
    const keys = new Keys((action) => actions.push(action), { speeds: { das: 145, arr: 33, sdf: 33 } });
    keys.pressAction("down", "touch:gesture:down");
    assert.deepEqual(actions, []);
    assert.equal(keys.softDrop(), 33);
    keys.releaseAction("touch:gesture:down");
    assert.equal(keys.softDrop(), undefined);
});
