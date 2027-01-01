// The keys of a game. Those held down act again and again, as in the original: left and right
// after a while, the one pressed last. Down changes the fall interval while held.

/** What a player can do with a key, and the original's keys for it (0x4e57e0). Each can be changed (keys-window.js).
 *  The number pad comes after them: it has layouts of its own. */
const KEYS = {
    left: ["ArrowLeft"], right: ["ArrowRight"], down: ["ArrowDown"], drop: ["Space"],
    clockwise: ["ArrowUp", "KeyX"], counterclockwise: ["KeyZ", "ControlLeft", "ControlRight"],
    hold: ["ShiftLeft", "ShiftRight", "KeyC"],
    ghost: ["KeyG"],
    auto: ["Backquote", "KeyV"], order: ["Tab"], discard: ["KeyT", "KeyR"],
    self: ["KeyE"], place1: ["KeyQ"], place2: ["KeyW"], place3: ["KeyA"], place4: ["KeyS"], place5: ["KeyD"],
    seat1: ["Digit1"], seat2: ["Digit2"], seat3: ["Digit3"], seat4: ["Digit4"], seat5: ["Digit5"], seat6: ["Digit6"],
};
/** Those that move the piece. No game goes without them. */
export const MOVES = ["left", "right", "down", "drop", "clockwise", "counterclockwise", "hold"];
const TURNS = { Numpad7: "counterclockwise", Numpad9: "clockwise" };
const PAD = {
    ...TURNS, Numpad0: "hold", Numpad1: "clockwise", Numpad2: "down", Numpad3: "counterclockwise",
    Numpad4: "left", Numpad6: "right",
};
const NUMPAD = [
    { ...PAD, Numpad5: "counterclockwise", Numpad8: "clockwise" },
    { ...PAD, Numpad5: "clockwise", Numpad8: "drop" },
    { ...TURNS, Numpad1: "seat1", Numpad2: "seat2", Numpad3: "seat3", Numpad4: "seat4", Numpad5: "seat5", Numpad6: "seat6" },
];
const REVERSED = { clockwise: "counterclockwise", counterclockwise: "clockwise" };
export const SPEEDS = { das: 145, arr: 33, sdf: 33 };       // desktop launcher defaults, in milliseconds

/** The keys of every action: the player's own, and the original's where the player has chosen none and not given the
 *  key to another action. */
export function bindings(own) {
    if (!own) return KEYS;
    const taken = new Set(Object.values(own).flat());
    return Object.fromEntries(Object.entries(KEYS).map(
        ([action, codes]) => [action, own[action] ?? codes.filter((code) => !taken.has(code))]));
}

/** Whether an action still has the original's key. */
export const hasItsKey = (action, own) => bindings(own)[action].includes(KEYS[action][0]);

/** What a key does. */
export function actionOf(code, { keys, numpad = 0 } = {}) {
    const all = bindings(keys);
    return Object.keys(all).find((action) => all[action].includes(code)) ?? NUMPAD[numpad][code];
}

export class Keys {
    act;
    options;
    held;
    repeats;
    repeating;
    suppressed;
    onSoftDrop;
    downTimer;
    downRepeating;

    /** `act` does what a key means, and tells if that was possible. */
    constructor(act, options = {}) {
        this.act = act;
        this.options = options;
        this.held = [];                     // [key, action], the last pressed at the end
        this.repeats = new Map();           // by action: milliseconds until the next time
        this.repeating = new Set();         // actions that have passed DAS
        this.suppressed = new Set();        // held down keys whose auto-repeat waits for a new press
        this.downTimer = 0;
        this.downRepeating = false;
    }

    action(code) {
        const action = actionOf(code, this.options);
        return this.options.reverse && REVERSED[action] || action;
    }

    /** From the first time to the second, and from each to the next. */
    times() {
        const { das, arr } = this.options.speeds ?? SPEEDS;
        return [das ?? SPEEDS.das, arr ?? SPEEDS.arr];
    }

    /** The launcher's SDF, the gravity threshold while down is held (0x6593a6). The 10 ms floor in
     *  0x659370 belongs to the key's own repeat event, not to gravity. */
    softDrop() {
        if (!this.held.some(([, action]) => action === "down")) return;
        return this.options.speeds?.sdf ?? SPEEDS.sdf;
    }

    /** True if the key moves the piece. */
    press({ code, repeat }) {
        const action = this.action(code);
        if (!MOVES.includes(action)) return false;
        if (repeat) return true;
        this.pressAction(action, code);
        return true;
    }

    /** Press an action directly (touch soft drop bypasses custom key bindings). */
    pressAction(action, key) {
        this.suppressed.delete(key);
        this.held.push([key, action]);
        const das = this.times()[0];
        if (action === "left" || action === "right") {
            this.repeats.set(action, das);
            this.repeating.delete(action);
        }
        if (action === "down") {
            // Action 4: The launcher's 0x659370 waits 0x1c ms before the first repeat.
            this.downTimer = 0x1c;
            this.downRepeating = false;
            this.onSoftDrop?.();
        } else {
            // Launcher hook 0x6595c4 sends left/right twelve times when DAS is 0.
            const count = (action === "left" || action === "right") && das === 0 ? 12 : 1;
            for (let at = 0; at < count; at++) this.act(action);
        }
        return true;
    }

    release({ code }) {
        this.releaseAction(code);
    }

    releaseAction(key) {
        this.suppressed.delete(key);
        const before = this.sideways();
        this.held = this.held.filter(([held]) => held !== key);
        const side = this.sideways();
        if (side && side !== before) {
            this.repeats.set(side, this.times()[0]);
            this.repeating.delete(side);
        }
        if (!this.held.some(([, action]) => action === "down")) {
            this.downTimer = 0;
            this.downRepeating = false;
        }
    }

    releaseAll() {
        this.held = [];
        this.repeating.clear();
        this.suppressed.clear();
        this.downTimer = 0;
        this.downRepeating = false;
    }

    /** The matrix calls 0x4c99d0 when no polyomino is active: the keys of the list at +0x1614 stop
     *  auto-repeating until they are released and pressed again. Only down is in it (0x4d0a3e); left and
     *  right are in the one at +0x15fc (0x4d09e8), and go on with the next piece. The held state itself
     *  remains, so SDF gravity still sees the down key (0x6593a6). */
    suppressRepeats() {
        for (const [key, action] of this.held) if (action === "down") this.suppressed.add(key);
    }

    sidewaysEntry() {
        return this.held.findLast(([, action]) => action === "left" || action === "right");
    }

    sideways() {
        return this.sidewaysEntry()?.[1];
    }

    update(time) {
        const downHeld = this.held.some(([key, action]) => action === "down" && !this.suppressed.has(key));
        if (this.onSoftDrop && downHeld) {
            this.downTimer -= time;
            if (this.downTimer <= 0) {
                this.onSoftDrop();
                const interval = Math.max(this.options.speeds?.sdf ?? SPEEDS.sdf, 10);
                if (!this.downRepeating) {
                    // 0x4c8ca0 first transition stores the current time; repeats use the ARR.
                    this.downRepeating = true;
                    this.downTimer = interval;
                } else {
                    const overshoot = -this.downTimer;
                    this.downTimer = interval - (overshoot % interval);
                }
            }
        }
        const side = this.sidewaysEntry();
        if (!side) return;
        const action = side[1];
        const [das, interval] = this.times();
        let left = (this.repeats.get(action) ?? das) - time;
        if (left > 0) {
            this.repeats.set(action, left);
            return;
        }
        const repeating = this.repeating.has(action);
        this.act(action);                   // Desktop emits at most one repeat per input update.
        if (!repeating) {
            // 0x4c8ca0 / 0x659650: the DAS repeat sets its next start to the current time.
            this.repeating.add(action);
            this.repeats.set(action, interval);
            return;
        }
        if (!interval) {
            this.repeats.set(action, 0);
            return;
        }
        const overshoot = -left;
        this.repeats.set(action, interval - (overshoot % interval));
    }
}
