// What a player sees of a game that it watches, in the place of its own field: a large field,
// with what belongs to it, and the others beside it (0x666000). The keys 1 to 6 choose.

import { GREY } from "./board.js";
import { canvasOf, drawBlock } from "./blocks.js";
import { ITEM_CELL } from "./items.js";
import { COLUMNS, ROWS, cellsOf } from "./rules.js";

const SEATS = 6, NEXT = 6;
const GHOST = 0x50 / 0xFF;                  // 0x6666e4: less faint than one's own
const TEAMS = 4, GRADES = 26;
const TITLE = "관전 중 · 숫자 1~6 화면 선택";
const WORDS = ["name", "title", "points"];
const COVERED = [                           // it takes the place of these (0x667fac)
    ...["group_field_matrix", "rank", "group_player_info"].flatMap((name) =>
        ["main", "sub", "sub1", "sub2", "sub3", "sub4"].map((place) => `${name}_${place}`)),
    "group_id", "button_start", "button_practice", "button_practice_stop", "button_mapselect",
    "group_map_wnd", "group_map", "button_invite", "group_my_result", "group_result",
];

/** The chosen one comes first, into the large field; without one the first is chosen. */
export function inOrder(players, seat) {
    const chosen = players.find((player) => player.seat === seat) ?? players[0];
    return [chosen, ...players.filter((player) => player !== chosen)];
}

/** The blocks of a field, [column, row, cell, ghost]. Small fields do without the piece (0x66eeb6). */
export function blocksOf({ out }, { cells, piece }, large) {
    const blocks = [];
    cells.forEach((cell, at) => {
        if (cell) blocks.push([at % COLUMNS, Math.floor(at / COLUMNS), out ? GREY : cell]);
    });
    if (!large || out || !piece) return blocks;
    const squares = [...cellsOf(piece.box)].map(([x, y, cell]) => [piece.left + x, piece.top + y, cell]);
    const fits = (down) => squares.every(([x, y]) => x >= 0 && x < COLUMNS && y + down < ROWS
        && (y + down < 0 || !cells[(y + down) * COLUMNS + x]));
    let down = 0;
    while (down < 2 * ROWS && fits(down + 1)) down++;
    if (down) blocks.push(...squares.map(([x, y, cell]) => [x, y + down, cell, true])
        .filter(([x, y]) => !squares.some(([column, row]) => column === x && row === y)));
    blocks.push(...squares);
    return blocks.filter(([x, y]) => x >= 0 && x < COLUMNS && y >= 0 && y < ROWS);
}

/** A next piece in the middle of its 4 x 4 cells (0x66e7b6): the blocks' places in pixels. */
export function inMiddle(box, size) {
    const cells = [...cellsOf(box)];
    const [left, top] = [0, 1].map((axis) => {
        const places = cells.map((cell) => cell[axis]);
        return (3 - Math.min(...places) - Math.max(...places)) * size >> 1;
    });
    return cells.map(([x, y, cell]) => [left + x * size, top + y * size, cell]);
}

export class Viewer {
    constructor(room) {
        this.room = room;
        this.shown = false;
        this.seat = null;                   // whose field is the large one
        this.game = null;                   // in which game
        this.drawn = [];                    // what each place shows
    }

    get watched() {
        return this.room.lobby?.social?.watched;
    }

    /** There is something new, or the last is old. */
    update() {
        clearTimeout(this.timer);
        const now = performance.now(), { watched } = this;
        const game = this.room.watch.own && watched?.seen(now);
        if (!game) return this.hide();
        this.timer = setTimeout(() => this.update(), watched.until - now + 1);
        this.frame ??= requestAnimationFrame(() => {
            this.frame = null;
            this.draw(game, watched.fields);
        });
    }

    hide() {
        clearTimeout(this.timer);
        if (this.frame) cancelAnimationFrame(this.frame);
        this.frame = null;
        if (this.shown) this.cover(false);
    }

    /** Only while the chat has not the focus. */
    press(code) {
        const [, number] = /^(?:Digit|Numpad)([1-6])$/.exec(code) ?? [];
        if (number && this.shown) this.choose(number - 1);
    }

    choose(seat) {
        if (!this.watched.game.players.some((player) => player.seat === seat)) return;
        this.seat = seat;
        this.update();
    }

    cover(shown) {
        const { screen } = this.room;
        this.shown = shown;
        this.drawn = [];
        this.places ??= this.makePlaces();
        for (const name of COVERED) {
            if (name in screen.items) screen.get(name).classList.toggle("covered", shown);
        }
        this.room.updateAllItemUI();
        screen.text("observe_title", shown ? TITLE : "");
        if (!shown) for (let at = 0; at < SEATS; at++) this.clear(at);
    }

    /** The layout has a tile for every block. Here these are canvases, where the first of them is. */
    makePlaces() {
        const { screen, touch } = this.room;
        const canvas = (name, columns, rows) => {
            const { element, at, size: [size] } = screen.items[name];
            const canvas = canvasOf(columns * size, rows * size);
            Object.assign(canvas.style, { left: `${at[0]}px`, top: `${at[1]}px` });
            element.before(canvas);
            return { canvas, size, context: canvas.getContext("2d") };
        };
        const number = (count, digits) => String(count).padStart(digits, "0");
        const fields = Array.from({ length: SEATS }, (_, at) =>
            canvas(`observe_cell_${number(at * ROWS * COLUMNS, 4)}`, COLUMNS, ROWS));
        // No keys on a phone: there one touches a field.
        if (touch) fields.forEach(({ canvas }, at) => {
            canvas.style.pointerEvents = "auto";
            canvas.onclick = () => { if (this.drawn[at]) this.choose(this.drawn[at].player.seat); };
        });
        return {
            fields, items: canvas("observe_item_00", 12, 1),
            previews: Array.from({ length: NEXT + 1 }, (_, at) => canvas(`observe_preview_${number(at * 16, 3)}`, 4, 4)),
        };
    }

    draw(game, fields) {
        if (this.game !== game.game) Object.assign(this, { game: game.game, seat: null });
        if (!this.shown) this.cover(true);
        const players = inOrder(game.players, this.seat);
        this.seat = players[0].seat;
        for (let at = 0; at < SEATS; at++) {
            const player = players[at], field = player && fields[player.seat] || NO_FIELD;
            const last = this.drawn[at];
            if (last?.player === player && last?.field === field) continue;
            this.clear(at);
            if (!player) continue;
            this.drawn[at] = { player, field };
            this.drawPlayer(at, player);
            paint(this.places.fields[at], blocksOf(player, field, !at));
            if (!at) this.drawMore(field, game.items);
        }
    }

    clear(at) {
        const { screen } = this.room;
        this.drawn[at] = null;
        wipe(this.places.fields[at]);
        for (const name of ["rank_", "profile_"]) {
            for (const part of name === "rank_" ? [""] : ["_pad", "_medal"]) screen.show(`observe_${name}${at}${part}`, false);
        }
        screen.text(`observe_name_${at}`, "");
        for (const word of WORDS) screen.text(`observe_profile_${at}_${word}`, "");
        if (!at) for (const place of [...this.places.previews, this.places.items]) wipe(place);
    }

    drawPlayer(at, { seat, name, title, rating, grade, team, out, place }) {
        const { screen } = this.room;
        const tile = (name, part, parts) => {
            if (part >= 0 && part < parts) screen.tile(name, part);
            screen.show(name, part >= 0 && part < parts);
        };
        screen.text(`observe_name_${at}`, `${seat + 1}P ${name}${out ? " · 탈락" : ""}`);
        [name, title, rating].forEach((text, word) => screen.text(`observe_profile_${at}_${WORDS[word]}`, text));
        tile(`observe_rank_${at}`, place - 1, SEATS);
        tile(`observe_profile_${at}_pad`, team, TEAMS);
        tile(`observe_profile_${at}_medal`, grade, GRADES);
    }

    /** The next pieces, the one on hold and the items, of the large field only. */
    drawMore({ next, hold, items }, withItems) {
        const { previews, items: row } = this.places;
        [...next, hold].forEach((box, at) => {
            const { context, size } = previews[at];
            for (const [x, y, cell] of inMiddle(box, size)) drawBlock(context, cell, size, x, y);
        });
        if (withItems) paint(row, items.map((item, at) => [at, 0, ITEM_CELL + item]));
    }
}

const NO_BOX = new Uint8Array(16);
/** Of one who was out before the watching began. */
const NO_FIELD = { cells: new Uint8Array(200), piece: null, next: Array(NEXT).fill(NO_BOX), hold: NO_BOX, items: [] };

function wipe({ canvas, context }) {
    context.clearRect(0, 0, canvas.width, canvas.height);
}

function paint({ context, size }, blocks) {
    for (const [column, row, cell, ghost] of blocks) {
        context.globalAlpha = ghost ? GHOST : 1;
        drawBlock(context, cell, size, column * size, row * size);
    }
    context.globalAlpha = 1;
}
