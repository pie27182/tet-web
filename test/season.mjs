import assert from "node:assert/strict";
import test from "node:test";

const noop = () => {};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = {
    documentElement: { lang: "" }, addEventListener: noop,
    createElement: () => ({ style: {}, dataset: {}, getContext: () => ({ measureText: () => ({ width: 10 }) }) }),
};

const { applyPicture } = await import("../page/src/draw.js");
const { options } = await import("../page/src/options.js");

const BUTTON = "tet4/tet4channel/images/button/btnconfirm.png";

/** The classes and words that an element gets for a picture. */
function shown(picture, season) {
    const classes = new Set(), children = [];
    const element = {
        children, dataset: {}, querySelectorAll: () => [], prepend: (...words) => children.push(...words),
        style: { setProperty: noop, removeProperty: noop },
        classList: {
            add: (...names) => names.forEach((name) => classes.add(name)),
            remove: (...names) => names.forEach((name) => classes.delete(name)),
        },
    };
    const pack = { files: { [picture]: [0, 9] }, address: () => "blob:", season };
    applyPicture(pack, picture, element, {}, { width: 73, height: 28 });
    return [[...classes].sort(), children.map(({ textContent }) => textContent)];
}

test("English draws a picture with Korean words, but shows that of a season as it is", (t) => {
    const english = options.english;
    t.after(() => { options.english = english; });
    options.english = true;
    assert.deepEqual(shown(BUTTON), [["btnconfirm", "drawn"], ["OK"]]);
    assert.deepEqual(shown(BUTTON, ["tet4/images/other.png"]), [["btnconfirm", "drawn"], ["OK"]]);
    assert.deepEqual(shown(BUTTON, [BUTTON]), [["original-picture", "press"], []]);
    options.english = false;
    assert.deepEqual(shown(BUTTON), [["original-picture", "press"], []]);
});
