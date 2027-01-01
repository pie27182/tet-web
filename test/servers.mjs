import assert from "node:assert/strict";
import test from "node:test";
import { addresses, arrival, comeBack, remember } from "../page/src/servers.js";

const storage = (kept = {}) => ({ getItem: (key) => kept[key] ?? null, setItem: (key, text) => kept[key] = text,
                                  removeItem: (key) => delete kept[key] });

/** A browser at the first of these servers, of which only some are there. */
function browser(there, path = "/") {
    const gone = [];
    globalThis.localStorage = storage();
    globalThis.sessionStorage = storage();
    globalThis.location = Object.assign(new URL(path, "https://one.example"), {
        reload: () => gone.push("again"), replace: (address) => gone.push(address) });
    globalThis.history = { replaceState: (state, title, address) => location.href = new URL(address, location.href).href };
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

test("who comes from the web site stays with the tab, and not in the address", async () => {
    const gone = browser(["two.example"], "/play/?seed=1#name=alice&ticket=a1&channel=2");
    assert.deepEqual(arrival(), { name: "alice", ticket: "a1", channel: "2" });
    assert.equal(location.href, "https://one.example/play/?seed=1");
    assert.equal(arrival().ticket, "a1");
    remember(["one.example", "two.example"]);
    await comeBack();
    assert.deepEqual(gone, ["https://two.example/play/#name=alice&ticket=a1&channel=2"]);
});

test("and leaves for the web site", async () => {
    const gone = browser(["one.example"], "/play/#name=alice&ticket=a1");
    arrival();
    await comeBack();
    assert.deepEqual(gone, ["/"]);
    assert.equal(arrival(), null);
});
