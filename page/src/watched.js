// The fields that go to those who watch. The desktop client writes its player's into
// observer-own.runtime.bin (0x66e527) and the launcher passes it on. Here it goes over the friends'
// connection, in the same 372 bytes, and those of others come back to the player who watches.

import { HAPPY_CELL, HIDDEN, COLUMNS } from "./rules.js";

export const FIELD_SIZE = 372;
const [MARK, TILES, MOST_ITEMS] = ["HOC2", 0x43, 12];       // 0x66e72a leaves out higher tiles
const [NUMBER, SEAT, CELLS, PIECE, X, Y, NEXT, HOLD, ITEMS, COUNT, TURNS, END] =
    [8, 12, 16, 216, 232, 236, 240, 336, 352, 364, 365, 368];
const HAPPY_TILE = 3;                       // the cube lies over the blocks of an O
const MOST_ITEM = 22;
const BESIDE = 0x42;                        // a block beside Painting's picture

const PAUSE = 65;                           // the launcher looks at the file as often
const UNWATCHED = 2000;                     // and waits so long when nobody watches
const AGAIN = 1000;                         // an old field disappears after
const STALE = 2000;                         // two seconds

const tile = (cell) => cell === HAPPY_CELL ? HAPPY_TILE : cell < TILES ? cell : 0;

/** The visible cells of a field. In Painting a block takes the picture's colour where it lies. */
export const seenCells = (cells, picture = null) =>
    cells.slice(HIDDEN * COLUMNS).map((cell, at) => cell && picture ? picture[at] || BESIDE : cell);

/** What the desktop client writes for such a field. */
export function ownField({ seat, cells, piece, next, hold, items = [], turns = 0 },
                         number = 0) {
    const bytes = new Uint8Array(FIELD_SIZE), view = new DataView(bytes.buffer);
    const put = (at, box) => {
        if (box) bytes.set(Array.from(box, tile), at);
    };
    bytes.set([...MARK].map((letter) => letter.charCodeAt(0)));
    view.setUint32(NUMBER, number, true);
    view.setUint32(END, number, true);
    view.setUint32(SEAT, seat, true);
    put(CELLS, cells);
    if (piece) {
        put(PIECE, piece.box);
        view.setInt32(X, piece.left, true);
        view.setInt32(Y, piece.top, true);
    }
    next.forEach((box, at) => put(NEXT + 16 * at, box));
    put(HOLD, hold);
    const slots = items.slice(0, MOST_ITEMS);
    bytes.set(slots, ITEMS);
    bytes[COUNT] = slots.length;
    bytes[TURNS] = turns;
    return bytes;
}

/** The other way: a field of another player, or null. */
export function readField(text) {
    let letters = "";
    try { letters = atob(text); } catch { /* the other player's client wrote no field */ }
    if (letters.length !== FIELD_SIZE || !letters.startsWith(MARK)) return null;
    const bytes = Uint8Array.from(letters, (letter) => letter.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const box = (at, size = 16) => bytes.slice(at, at + size).map(tile);
    const piece = { box: box(PIECE), left: view.getInt32(X, true), top: view.getInt32(Y, true) };
    return {
        cells: box(CELLS, 200), piece: piece.box.some(Boolean) ? piece : null,
        next: [0, 1, 2, 3, 4, 5].map((at) => box(NEXT + 16 * at)), hold: box(HOLD),
        items: Array.from(bytes.slice(ITEMS, ITEMS + Math.min(bytes[COUNT], MOST_ITEMS)),
                          (item) => Math.min(item, MOST_ITEM)),
    };
}

/** Sends the field while somebody wants it, and keeps those of the game that the player watches. */
export class Watched {
    send;
    number = 0;
    asked = false;                  // whether the server takes fields at all: an older one
    taken = false;                  // would end the connection for a line that it cannot read
    next = 0;
    again = 0;
    last = "";
    game = null;                    // what the server says of it
    fields = {};                    // by seat
    until = 0;                      // then the last of them is too old

    constructor(send) {
        this.send = send;
    }

    /** On each new connection to the server. */
    connected() {
        this.taken = false;
        this.next = this.again = this.until = 0;
        this.last = "";
        this.game = null;
        this.fields = {};
        this.ask();                 // it also says that this client can show fields
    }

    ask() {
        this.asked = true;
        this.send({ op: "field", name: "" });
    }

    /** True if an event was about fields. An older server takes the question for a player's name. */
    hears({ event, name, ...about }, now) {
        if (event === "unwatched") {
            this.taken = true;
            this.next = now + UNWATCHED;
            return true;
        }
        if (event === "error" && !name && this.asked && !this.taken) return true;
        if (event === "game") {
            if (about.game !== this.game?.game) this.fields = {};
            this.game = about;
            return true;
        }
        if (event !== "field") return false;
        const field = readField(about.field);
        if (field) {
            this.fields[about.seat] = field;
            this.until = now + STALE;
        }
        return true;
    }

    /** The game to show, once there are the fields of all who play: then it hides the small ones. */
    seen(now) {
        const { game, fields } = this;
        return game && now < this.until && game.players.every(({ seat, out }) => out || seat in fields) ? game : null;
    }

    /** As often as one likes, while the player plays. */
    update(now, look) {
        if (!this.asked) {
            this.ask();
            return;
        }
        if (!this.taken || now < this.next) return;
        this.next = now + PAUSE;
        const own = look(), seen = String(ownField(own));
        if (seen === this.last && now < this.again) return;
        this.last = seen;
        this.again = now + AGAIN;
        this.send({ op: "field", field: btoa(String.fromCharCode(...ownField(own, ++this.number))) });
    }
}
