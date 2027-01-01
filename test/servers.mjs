import assert from "node:assert/strict";
import test from "node:test";
import { addresses, comeBack, remember } from "../page/src/servers.js";

/** A browser at the first of these servers, of which only some are there. */
function browser(there) {
    const kept = {}, gone = [];
    globalThis.localStorage = { getItem: (key) => kept[key] ?? null, setItem: (key, text) => kept[key] = text };
    globalThis.location = { href: "https://one.example/?touch=1", reload: () => gone.push("again"),
                            replace: (address) => gone.push(address) };
    globalThis.Image = class {
        set src(address) {
            queueMicrotask(() => there.includes(new URL(address).hostname) ? this.onload() : this.onerror());
        }
    };
    return gone;
}

test("the addresses have the page's own port and protocol", () => {
    assert.deepEqual(addresses("http://a.example:8080/?touch=1", ["b.example", "a.example"]),
                     ["http://a.example:8080/", "http://b.example:8080/"]);
});

test("the page comes again from its own server if that is there", async () => {
    const gone = browser(["one.example", "two.example"]);
    remember(["one.example", "two.example"]);
    assert.equal(await comeBack(), true);
    assert.equal(await comeBack(false), false);
    assert.deepEqual(gone, ["again"]);
});

test("or else from the next that is there", async () => {
    const gone = browser(["three.example"]);
    remember(["one.example", "two.example", "three.example"]);
    remember();                                             // an older server tells of none
    assert.equal(await comeBack(false), true);
    assert.deepEqual(gone, ["https://three.example/"]);
});

test("or tries its own once more", async () => {
    const gone = browser([]);
    assert.equal(await comeBack(false), false);
    assert.equal(await comeBack(), true);
    assert.deepEqual(gone, ["again"]);
});
