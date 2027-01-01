import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { Field } from "../page/src/rules.js";
import { snapshot } from "../page/src/watch.js";

// The table that the page gets from a server. It is in tet-hgwire, which lies beside this repository or,
// as hgwire, beside this part of the hub.
const table = ["tet-hgwire", "hgwire"]
    .map((folder) => new URL(`../../${folder}/hgwire/messages.txt`, import.meta.url)).find(existsSync);
const skip = !table && "needs tet-hgwire beside this repository";

test("a player's state and field have the names and the places of the real table", { skip }, async () => {
    globalThis.fetch = async () => ({ text: async () => readFileSync(table, "utf8") });
    const { loadMessages, pack, unpack } = await import("../page/src/codec.js");
    await loadMessages("/messages.txt");
    const field = new Field();
    field.set(1, 19, 5);
    field.set(2, -1, 6);
    const sent = { seat: 1, ...snapshot({ field, team: 1, rank: 255, lines: 7, combo: 9,
                                          items: [3, 10, 22], turns: 0 }, 4, true, true) };
    const frame = pack("Room_OrderTypeBasicDataTetris", sent);

    // After length, mark, three empty layers and ID: seat, playing, leaving, team, number of items, to.
    assert.deepEqual([...frame.subarray(24, 30)], [1, 1, 1, 1, 3, 4]);
    assert.equal(frame.at(-1), 9);              // combo

    const [[name, { _9, _10, ...read }]] = unpack(frame.subarray(4));
    assert.equal(name, "Room_OrderTypeBasicDataTetris");
    for (const cells of ["_6", "_7", "_8"]) sent[cells] = [...sent[cells]];
    assert.deepEqual(read, sent);               // no name of the page is missing in the table
    assert.deepEqual([_9, _10], [[], []]);
});
