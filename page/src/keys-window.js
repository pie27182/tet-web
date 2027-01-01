// The player's own keys and speeds, as in the desktop launcher: a part of the settings.

import { MOVES, SPEEDS, actionOf, bindings } from "./keys.js";
import { options } from "./options.js";

/** The rows: a box for each key, or for each of several targets. */
const MOVING = {
    left: "Move left", right: "Move right", down: "Soft drop", drop: "Hard drop",
    clockwise: "Rotate right", counterclockwise: "Rotate left", hold: "Hold", ghost: "Ghost on / off",
};
const ITEMS = { auto: "Use on anyone", self: "Use on self", order: "Next item first", discard: "Throw away" };
const TARGETS = {
    "Use on player": { seat1: "Player 1", seat2: "Player 2", seat3: "Player 3", seat4: "Player 4", seat5: "Player 5", seat6: "Player 6" },
    "Use on field": { place1: "Upper left field", place2: "Upper right field", place3: "Lower left field",
                      place4: "Lower middle field", place5: "Lower right field" },
};
const NAMES = { ...MOVING, ...ITEMS, ...Object.assign({}, ...Object.values(TARGETS)) };
const LIMITS = {
    das: ["DAS", 1000, "ms  until a held key repeats"],
    arr: ["ARR", 500, "ms  between moves, 0: to the wall"],
    sdf: ["SDF", 500, "ms  between rows, 0: to the ground"],
};
const PLACES = 3;                           // keys for an action
const FIXED = { Enter: "writes in the chat", F1: "ends Painting", F2: "opens these settings" };
const SHORT = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Control: "Ctrl", Backquote: "~",
                Numpad: "Num ", Key: "", Digit: "", Left: "L", Right: "R" };
const HINT = "Click a box and press a key. Esc or a right click empties it. The number pad: in a room, under Keys.";

/** KeyX: X, ShiftLeft: L Shift. */
function nameOf(code) {
    if (code in SHORT) return SHORT[code];
    const [, side] = code.match(/^(?:Shift|Control|Alt|Meta)(Left|Right)$/) ?? [];
    const name = (side ? code.slice(0, -side.length) : code).replace(/^(Key|Digit|Numpad|Control)/, (word) => SHORT[word]);
    return side ? `${SHORT[side]} ${name}` : name;
}

const make = (tag, values = {}, ...inside) => {
    const element = Object.assign(document.createElement(tag), values);
    element.append(...inside);
    return element;
};

/** What the boxes say, as the options keep it: null for the original's keys. Or what is missing. */
export function chosen(keys) {
    const empty = MOVES.find((action) => !keys[action].length);
    if (empty) return `Set a key for: ${NAMES[empty]}`;
    const own = bindings();
    return Object.keys(own).every((action) => own[action].join() === keys[action].join()) ? null : keys;
}

export function keysEditor() {
    const boxes = {}, speeds = {};
    const note = make("output", { className: "keys-note" });
    let waiting;                            // the box that the next key goes into

    const fill = (box, code) => {
        box.code = code;
        box.textContent = code ? nameOf(code) : "—";
        box.classList.remove("waiting");
    };
    const show = (keys, times) => {
        waiting = null;
        note.textContent = HINT;
        for (const [action, codes] of Object.entries(bindings(keys))) {
            boxes[action].forEach((box, at) => fill(box, codes[at]));
        }
        for (const name in LIMITS) speeds[name].value = times?.[name] ?? SPEEDS[name];
    };
    const stop = () => {
        if (waiting) fill(waiting, waiting.code);
        waiting = null;
    };
    const wait = (box) => {
        stop();
        waiting = box;
        box.textContent = "key?";
        box.classList.add("waiting");
    };
    const box = (action, title = "") => {
        const element = make("button", { type: "button", className: "key", title, ariaDescription: NAMES[action] });
        element.action = action;
        element.onclick = () => wait(element);
        element.oncontextmenu = (event) => { event.preventDefault(); stop(); fill(element); };
        (boxes[action] ??= []).push(element);
        return element;
    };
    const row = (words, ...inside) => make("div", { className: "key-row" }, make("span", {}, words), make("div", {}, ...inside));
    const rows = (names) => Object.entries(names).map(
        ([action, words]) => row(words, ...Array.from({ length: PLACES }, () => box(action))));
    const targets = Object.entries(TARGETS).map(
        ([words, names]) => row(words, ...Object.entries(names).map(([action, title]) => box(action, title))));
    const times = Object.entries(LIMITS).map(([name, [words, most, about]]) => {
        speeds[name] = make("input", { type: "number", min: 0, max: most, required: true });
        return make("label", { className: "speed-row" }, words, speeds[name], make("small", {}, about));
    });
    const part = (words, ...inside) => make("fieldset", { className: "settings-group" }, make("legend", {}, words), ...inside);
    const element = make("div", { className: "keys-editor" },
        part("Keys", ...rows(MOVING)), part("Items", ...rows(ITEMS), ...targets), note, part("Speed", ...times));

    /** A key does one thing: who gives it another sees what it did until then. */
    function give(box, code) {
        const all = Object.values(boxes).flat();
        const before = all.find((other) => other.code === code) ?? { action: actionOf(code, { keys: {}, numpad: options.numpad }) };
        const pad = code.startsWith("Numpad");
        const was = before.code || pad ? before.action : undefined;
        if (before.code) fill(before);
        fill(box, code);
        note.textContent = was && was !== box.action
            ? `${nameOf(code)} is now “${NAMES[box.action]}”, no longer “${NAMES[was]}”.` : HINT;
    }

    element.addEventListener("keydown", (event) => {
        if (!waiting) return;
        event.stopPropagation();            // do not close the window while choosing a key
        event.preventDefault();
        const { code } = event, box = waiting;
        if (!code) return;
        if (code in FIXED) return note.textContent = `${nameOf(code)} always ${FIXED[code]}. Press another key.`;
        stop();
        if (code === "Escape") fill(box);
        else give(box, code);
    });
    show(options.keys, options.speeds);
    return {
        element, reset: () => show(null, null),
        /** The options to keep, or what is missing. */
        read() {
            const keys = chosen(Object.fromEntries(Object.entries(boxes).map(
                ([action, row]) => [action, row.map(({ code }) => code).filter(Boolean)])));
            return typeof keys === "string" ? keys : {
                keys, speeds: Object.fromEntries(Object.keys(LIMITS).map((name) => [name, Number(speeds[name].value)])),
            };
        },
    };
}
