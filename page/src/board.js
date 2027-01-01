// A field on the screen: its blocks, the piece that falls, and what flashes over them.

import { Animation, Effects } from "./animation.js";
import { createBoardLayer } from "./board-layer.js";
import { COLUMNS, HAPPY_CELL, HIDDEN, NOTHING, ROWS, cellsOf } from "./rules.js";

const GHOST = 0x37 / 0xFF;                  // how much one sees of it
const UNPAINTED = 0x43;                     // a cell of Painting's picture still to fill
const MISPLACED = 0x42;                     // a block that has landed outside the picture
const OUTSIDE = 0x44;                       // the ghost outside the picture
export const GREY = 0x2F;                   // the blocks of one who is out
const MARGIN = 40;                          // the effects go a little over the field's edge
const MESSAGES = {                          // which part of an animation belongs to which kind
    2: 0, 3: 1, 4: 5, 5: 2, 6: 3, 7: 4, 8: 6, 9: 7, 10: 8, 11: 9, 12: 9, 13: 2, 14: 6,
};

/** The Happy Cube: one picture as large as an O, 2 x 2 blocks, which covers the four of them.
 *  Tet4 hangs it on a block of the O: 0x4193b0 in the field, 0x414950 on the piece, 0x414a50 on
 *  its ghost. Those put it 2 to the right, and the animation itself is 2 to the left. */
class HappyCube {
    element;
    animation;
    size;
    constructor(pack, name, size, alpha = 1) {
        this.element = document.createElement("div");
        this.element.style.opacity = String(alpha);
        this.element.hidden = true;
        this.size = size;
        const picture = document.createElement("div");
        this.element.append(picture);
        this.animation = new Animation(pack, name, picture);
    }

    /** With its upper left block there. */
    show(column, row) {
        const { style } = this.element;
        style.left = `${column * this.size + 2}px`;
        style.top = `${row * this.size}px`;
        if (!this.element.hidden) return;
        this.element.hidden = false;
        this.animation.play(0);
    }

    hide() {
        if (this.element.hidden) return;
        this.element.hidden = true;
        this.animation.stop();
    }
}

export class Board {
    screen;
    group;
    large;
    target;
    painting;
    items;
    tens;
    size;
    settled;
    falling;
    lastField;
    cubes;
    effects;
    /** In a group of the room's screen; the player's own is the large one. */
    constructor(screen, group, large) {
        const find = (name) => screen.find(group, name);
        this.screen = screen;
        this.group = group;
        this.large = large;
        this.target = null;
        this.painting = false;
        this.items = Object.fromEntries(Object.entries({
            back: "field_back", field: "group_field_matrix", blocks: "group_matrix_mino",
            effects: "group_matrix_effect", block: "mino_field", landed: "hsv_fix",
            dropped: "hsv_harddrop", line: "hsv_linedelete", message: "hsv_collapse",
            combo: "hsv_combo", ones: "hsv_combo_number", level: "hsv_levelup",
            levelBack: "hsv_levelup_back", alarm: "ef_alarm", random: "random_map",
        }).map(([key, name]) => [key, find(name)]));
        this.tens = screen.items[large ? "hsv_combo_number_main1" : this.items.ones.name.replace(
            /\d*$/, (number) => Number(number) + 1)];
        this.size = this.items.block.size[0];
        for (const { type, element } of screen.within(screen.items[group])) {
            if (element === this.items.back.element) continue;   // keep its XML visibility
            element.hidden = type !== "Group";
        }
        this.settled = this.layer(large);
        this.falling = large && this.layer(false);
        this.lastField = null;
        this.cubes = large && this.makeCubes();
        const { size } = this;
        this.effects = new Effects(this.items.effects.element, -MARGIN, -MARGIN - 9 * size,
                                   COLUMNS * size + 2 * MARGIN, (ROWS + 9) * size + 2 * MARGIN);
    }

    /** The visible 10x20 field; hidden rows are clipped above it. */
    layer(webgl = false) {
        const { size } = this;
        const layer = createBoardLayer(COLUMNS * size, ROWS * size, size, webgl);
        layer.canvas.style.top = "0px";
        this.items.blocks.element.append(layer.canvas);
        this.items.blocks.element.hidden = false;
        return layer;
    }

    /** An object of the field's own group by the beginning of its name. */
    item(prefix) {
        return this.screen.find(this.group, prefix);
    }

    prepare() {
        // Decode the short board effects during the countdown, before the first lock.
        for (const name of ["landed", "dropped", "line"]) {
            this.items[name]?.animation?.load().catch(() => {});
        }
        for (const cube of Object.values(this.cubes || {})) cube.animation.load().catch(() => {});
    }

    /** Painting's picture: seen whole before a game, and a place to fill in one. */
    setTarget(cells, painting = false) {
        this.target = cells?.length ? Array.from(cells) : null;
        this.painting = painting;
    }

    /** CTetMatrix_Shadow::m_570870: a landed block takes the colour of the picture under it. */
    shown(cell, column, row) {
        if (!this.target) return cell;
        const picture = this.target[row * COLUMNS + column];
        if (!this.painting) return picture;
        if (cell) return picture || MISPLACED;
        return picture && UNPAINTED;
    }

    /** CTetSceneManager_Shadow::vf14: the ghost is crossed out where the picture has nothing. */
    ghost(cell, column, row) {
        const inField = row >= 0 && row < ROWS && column >= 0 && column < COLUMNS;
        const astray = this.target && inField && !this.target[row * COLUMNS + column];
        return astray ? OUTSIDE : cell;
    }

    /** Only in the player's own field: to the others it is an O. */
    makeCubes() {
        const { size, screen } = this, name = this.item("hsv_happycube")?.animation?.name;
        if (!name) return null;
        const owner = document.createElement("div");
        Object.assign(owner.style, {
            left: "0px", top: "0px", width: `${COLUMNS * size}px`, height: `${ROWS * size}px`,
            overflow: "hidden", pointerEvents: "none",
        });
        const cubes = {
            landed: new HappyCube(screen.pack, name, size),
            ghost: new HappyCube(screen.pack, name, size, GHOST),
            piece: new HappyCube(screen.pack, name, size),
        };
        owner.append(...Object.values(cubes).map((cube) => cube.element));
        this.items.blocks.element.append(owner);
        return cubes;
    }

    /** Over these blocks, [column, row] of each; away if there are none. A bomb in it is covered
     *  too, as the original draws the cube after all four. */
    placeCube(which, blocks) {
        const cube = this.cubes?.[which];
        if (!blocks.length) cube?.hide();
        else cube?.show(Math.min(...blocks.map(([column]) => column)),
                        Math.min(...blocks.map(([, row]) => row)));
    }

    paint(layer, cell, column, row) {
        const { size } = this;
        layer.drawCell(cell === HAPPY_CELL ? 3 : cell, size, column * size, row * size);
    }

    draw(field) {
        this.lastField = field;
        const layer = this.settled;
        layer.clear();
        for (let row = 0; row < ROWS; row++) {
            for (let column = 0; column < COLUMNS; column++) {
                const cell = this.shown(field.at(column, row), column, row);
                if (cell) this.paint(layer, cell, column, row);
            }
        }
        if (!this.cubes) return;
        const happy = [];
        for (let row = -HIDDEN; row < ROWS; row++) for (let column = 0; column < COLUMNS; column++) {
            if (field.at(column, row) === HAPPY_CELL) happy.push([column, row]);
        }
        this.placeCube("landed", happy);
    }

    /** The piece, and its ghost in the row where it would land. */
    drawPiece(piece, landing) {
        const layer = this.falling;
        if (!layer) return;
        layer.clear();
        const cells = piece ? [...cellsOf(piece.box)] : [];
        const at = (top) => cells.map(([x, y]) => [piece.left + x, top + y]);
        const cast = landing !== undefined && landing !== piece?.top;
        this.placeCube("piece", piece?.happy ? at(piece.top) : []);
        this.placeCube("ghost", piece?.happy && cast ? at(landing) : []);
        layer.alpha = GHOST;
        // 0x414a50 takes the ghost's blocks away where the cube is, and its cross in Painting.
        if (cast && !piece.happy) for (const [x, y, cell] of cells) {
            const column = piece.left + x, row = landing + y;
            this.paint(layer, this.ghost(cell, column, row), column, row);
        }
        layer.alpha = 1;
        for (const [x, y, cell] of cells) this.paint(layer, cell, piece.left + x, piece.top + y);
    }

    showLanded({ box, left, top }, hardDrop) {
        const { size, items, effects } = this, lowest = {};
        for (const [x, y] of cellsOf(box)) {
            if (top + y < 0) continue;
            effects.add(items.landed.animation, 0, (left + x) * size, (top + y) * size);
            lowest[left + x] = Math.max(lowest[left + x] ?? 0, top + y);
        }
        // 0x581c60 starts the drop trails, and the hard-drop sound, from the key's flag.
        if (hardDrop) for (const [column, row] of Object.entries(lowest)) {
            effects.add(items.dropped.animation, 0, Number(column) * size + 18, row * size - 218);
        }
    }

    showLines(rows, kind, last) {
        const { items, size, large } = this;
        if (large) for (const row of rows) if (row >= 0) {
            // Tet4 0x41a3a0 starts the flash 100 ms later, from step zero.
            this.effects.add(items.line.animation, 2, 0, (row + 1) * size, 100);
        }
        if (kind === NOTHING || !(kind in MESSAGES)) return;
        if (large) items.message.element.style.top = `${last * size}px`;
        items.message.animation.play(MESSAGES[kind], 1);
    }

    showCombo(count) {
        const { combo, ones } = this.items, shown = Math.min(count, 99);
        combo.animation.play(0, 1);
        if (shown > 9) this.tens.animation.play(Math.floor(shown / 10), 1);
        ones.animation.play(shown % 10, 1);
    }

    showLevel() {
        this.items.level.animation.play(0, 1, { wait: 300 });
        this.items.levelBack?.animation.play(0, 1);
    }

    /** The red light of a field that is nearly full. */
    warn(on) {
        const { alarm } = this.items;
        if (!alarm || on === !alarm.element.hidden) return;
        if (on) alarm.animation.play(0, 0);
        else alarm.animation.stop();
    }
}
