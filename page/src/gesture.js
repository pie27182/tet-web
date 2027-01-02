// What fingers on a phone mean. No DOM here, so that all of it can be tested in Node.
//
//   drag sideways          the piece follows, a column at a time
//   drag down              soft drop, for as long as the finger does not go back up
//   flick down, flick up   hard drop, hold: at once, without waiting for the finger to leave
//   tap                    turn, to the side of the field that is tapped
//
// Each finger is on its own: one may steer while the other turns and drops.
//
// Which way a finger goes is read from its last few millimetres, not from where it touched first. It then keeps this
// axis until it clearly turns, and off the axis nothing happens: no column while it goes down. Thumbs do not go straight
// down, and each player's go another way, so `lean` learns from the hard drops what "down" is for each hand.

const RECENT = 50;                          // ms of movement that make the speed
const FRAME = 16;                           // ms from one movement to the next
const REST = 80;                            // ms in which a finger that rests goes no farther than `metrics.still`
const SHORT = 180;                          // ms: a movement down that is over by then was a flick, if a weak one
const LEAN = { most: 35, learn: 0.25 };     // degrees, and how much one flick changes what is known
const HALF = 50;                            // degrees from straight down that are still down; thumbs err on this side
const UNCLEAR = 10;                         // degrees on both sides of that limit

/** Distances in CSS pixels and speeds in pixels per ms. They come from the short side of the screen, so a gesture is
 *  the same movement of the hand on all phones. */
export function gestureMetrics(width, height) {
    const unit = Math.max(24, Math.min(44, Math.min(width, height) * 0.075));
    return {
        unit,
        still: unit * 0.1,
        tapDistance: unit * 0.35,
        tapTime: 450,
        decide: unit * 0.42,                // from here on a clear direction counts, and the first column is moved
        decideUnclear: unit * 0.9,          // and from here on any
        trail: unit * 0.8,                  // the last bit of the way, which makes the direction
        second: unit * 0.68,                // farther, so that a short swipe is one column
        column: unit * 0.52,
        soft: unit * 0.85,
        back: unit * 0.45,                  // so far back is a turn
        drop: unit * 1.3, dropShort: unit * 0.7,        // in the movement, and when the finger leaves
        hold: unit * 1.4, holdShort: unit,
        quick: unit * 0.016,                // not a drag any more
        flick: unit * 0.034,                // nothing but a flick
    };
}

const degrees = (x, y) => Math.atan2(x, y) * 180 / Math.PI;
const clamp = (value, most) => Math.max(-most, Math.min(most, value));

export class TouchGesture {
    pointers = new Map();
    softActive = false;
    splitCenter = 0;

    /** `lean` has the degrees from straight down, to the right, for the hands "left" and "right". */
    constructor(handlers, metrics = gestureMetrics(844, 390), lean = {}) {
        Object.assign(this, { handlers, metrics, lean });
    }

    setMetrics(metrics) {
        this.metrics = metrics;
    }

    get pointerCount() {
        return this.pointers.size;
    }

    has(id) {
        return this.pointers.has(id);
    }

    /** What a finger began with the last piece is not for this one: before it drops this one, too, it has to rest or to
     *  leave. One that steers goes on. */
    pieceChanged() {
        for (const p of this.pointers.values()) {
            p.across = 0;
            if (p.soft && p.axis === "down") Object.assign(p, this.fresh(p.at), { waits: true });
            else if (p.axis === "down" || p.axis === "up") this.spend(p);
            p.soft = false;
        }
        this.syncSoft();
    }

    down(id, x, y, time, rect, { taps = true, hand = "right" } = {}) {
        if (this.pointers.has(id)) return false;
        if (!this.pointers.size) this.splitCenter = rect.left + rect.width / 2;
        const at = { x, y, t: time };
        this.pointers.set(id, {
            hand, start: at, at, settled: at, samples: [at],
            tap: taps, acted: false,
            soft: false,                // it holds the soft drop
            softened: false,            // and did so before: now only a clear flick drops, and none holds
            waits: false,               // until it rests, it only steers
            spent: false,               // until it rests, it does nothing
            ...this.fresh(at),
        });
        return true;
    }

    /** A finger of which nothing is known yet: as if it touched here. */
    fresh(at) {
        return { axis: null, from: at, tail: at, far: at, began: at.t, across: 0, columns: 0, peak: 0 };
    }

    spend(p) {
        p.spent = true;
        p.soft = false;
        p.acted = true;
    }

    move(id, x, y, time) {
        const p = this.pointers.get(id);
        if (!p || x === p.at.x && y === p.at.y) return;
        this.rest(p, time);
        const dx = x - p.at.x, { metrics } = this;
        const at = p.at = { x, y, t: time };
        p.samples.push(at);
        if (p.samples.length > 32) p.samples.shift();
        if (Math.hypot(x - p.settled.x, y - p.settled.y) > metrics.still) p.settled = at;
        if (Math.hypot(x - p.start.x, y - p.start.y) > metrics.tapDistance) p.tap = false;
        if (p.spent) return;
        p.across += dx;
        this.turn(p);
        if (p.axis === "side") this.steer(p);
        else if (p.axis) this.fall(p, time);
        this.syncSoft();
    }

    /** Time goes on, also for a finger that does not move. Its next movement may be known late, so whether it rested
     *  is for `move` to say. */
    update(time) {
        for (const p of this.pointers.values()) {
            if (p.spent || time - p.at.t < RECENT) continue;
            if (p.axis === "down") this.fall(p, time);
            else if (p.axis === "side" && time - p.settled.t >= REST) this.steer(p, true);
        }
        this.syncSoft();
    }

    /** After a rest the next movement is a new one. */
    rest(p, time) {
        if (time - p.settled.t < REST) return;
        p.settled = { ...p.at, t: time };
        p.samples = [{ ...p.at, t: time - FRAME }];     // the rest does not make the movement slow
        if (p.spent) Object.assign(p, this.fresh(p.at));
        else if (p.axis) p.tail = p.from = p.far = p.at;
        Object.assign(p, { spent: false, waits: false, softened: p.soft, began: time - FRAME, peak: 0 });
    }

    /** True if this was a gesture, so that a button below the finger is not pressed. */
    up(id, x, y, time, cancelled = false) {
        const p = this.pointers.get(id);
        if (!p) return false;
        if (!cancelled) this.move(id, x, y, time);
        this.pointers.delete(id);
        if (!cancelled && !p.spent) this.leave(p, time);
        this.syncSoft();
        return p.acted || !cancelled && Math.hypot(x - p.start.x, y - p.start.y) > this.metrics.tapDistance;
    }

    leave(p, time) {
        const { metrics, handlers } = this;
        if (p.tap && !p.acted) {
            if (time - p.start.t > metrics.tapTime) return;
            p.acted = true;
            return handlers.action(p.at.x >= this.splitCenter ? "clockwise" : "counterclockwise");
        }
        // A short flick may end before its direction was sure.
        if (!p.axis && Math.hypot(p.at.x - p.from.x, p.at.y - p.from.y) > metrics.tapDistance) {
            this.take(p, this.nearest(p, p.at.x - p.from.x, p.at.y - p.from.y).axis);
        }
        const way = this.way(p), took = time - p.began;
        const quick = time - p.settled.t < REST && !p.waits
            && (!p.softened && p.peak >= metrics.quick || took < SHORT && way / took >= metrics.quick * 0.6);
        if (p.axis === "side") {
            if (!p.columns && !p.acted) this.step(p, Math.sign(p.across));
        } else if (p.axis === "down") {
            if (quick && way >= metrics.dropShort) this.flick(p, "drop");
        } else if (p.axis === "up") {
            if (quick && !p.softened && way >= metrics.holdShort) this.flick(p, "hold");
        }
    }

    cancelAll() {
        this.pointers.clear();
        this.syncSoft();
    }

    /** The axis of a direction for this hand, and how many degrees it is from being the other one. */
    nearest(p, x, y) {
        const lean = this.lean[p.hand] ?? 0;
        // Up and down are the same line of the thumb. What a player leans to widens that side; the other one stays.
        const angle = y < 0 ? degrees(-x, -y) : degrees(x, y);
        const limit = HALF + Math.max(0, lean * Math.sign(angle)) * 0.35;
        const off = Math.abs(angle) - limit;
        return { axis: off > 0 ? "side" : y < 0 ? "up" : "down", sure: Math.abs(off) };
    }

    turn(p) {
        const { metrics } = this, { at } = p;
        if (p.axis === "down" || p.axis === "up") {         // the way back begins at the farthest point
            const sign = p.axis === "down" ? 1 : -1;
            if ((at.y - p.far.y) * sign > 0) p.far = at;
            else if ((p.far.y - at.y) * sign >= metrics.back) {
                p.tail = p.far;
                if (p.axis === "down") p.soft = false;
            }
        }
        const x = at.x - p.tail.x, y = at.y - p.tail.y, way = Math.hypot(x, y);
        if (way < metrics.decide) return;
        const { axis, sure } = this.nearest(p, x, y);
        if (axis !== p.axis && (sure >= UNCLEAR || !p.axis && way >= metrics.decideUnclear)) this.take(p, axis);
        if (p.axis && way > metrics.trail) {
            const rest = metrics.trail / way;
            p.tail = { x: at.x - x * rest, y: at.y - y * rest };
        }
    }

    take(p, axis) {
        // Sideways after another axis counts from the turn. What was across before it was drift.
        if (axis !== "side" || p.axis) p.across = axis === "side" ? p.at.x - p.tail.x : 0;
        if (axis === "up") p.soft = false;
        if (p.axis) p.began = p.at.t - RECENT;
        Object.assign(p, { axis, from: p.tail, far: p.at, peak: 0, tap: false });
    }

    /** How far the finger went along its vertical axis. */
    way(p) {
        return (p.at.y - p.from.y) * (p.axis === "up" ? -1 : 1);
    }

    /** Its way in these last ms, and the speeds. */
    recent({ samples, at }, time, span = RECENT) {
        const first = samples.findLast(({ t }) => t <= time - span) ?? samples[0];
        const x = at.x - first.x, y = at.y - first.y, took = Math.max(time - first.t, FRAME / 2);
        return { x, y, speed: y / took };
    }

    /** Its speed along its vertical axis. */
    speed(p, time, span) {
        return this.recent(p, time, span).speed * (p.axis === "up" ? -1 : 1);
    }

    steer(p, still = false) {
        const { metrics } = this, { x, y, speed } = this.recent(p, p.at.t, FRAME);
        // The end of a drag may already be the start of a flick: no column from that.
        if (!still && Math.abs(speed) > metrics.quick / 2 && this.nearest(p, x, y).axis !== "side") return;
        for (;;) {
            const need = [metrics.decide, metrics.second][p.columns] ?? metrics.column;
            if (Math.abs(p.across) < need) return;
            const side = Math.sign(p.across);
            p.across -= side * need;
            this.step(p, side);
        }
    }

    step(p, side) {
        if (!side) return;
        p.columns++;
        p.acted = true;
        this.handlers.action(side > 0 ? "right" : "left");
    }

    fall(p, time) {
        if (p.waits) return;
        const { metrics } = this, way = this.way(p), speed = this.speed(p, time);
        p.peak = Math.max(p.peak, speed);
        if (p.axis === "up") {
            if (!p.softened && way >= metrics.hold && speed >= metrics.quick) this.flick(p, "hold");
        } else if (way >= metrics.drop && speed >= metrics.flick) this.flick(p, "drop");
        else if (!p.soft && way >= metrics.soft && speed < metrics.quick
                 && this.speed(p, time, FRAME) < metrics.quick      // a flick begins slowly
                 && p.far.y - p.at.y < metrics.back) {
            p.soft = p.softened = p.acted = true;
        }
    }

    flick(p, action) {
        if (action === "drop" && !p.columns) {
            const angle = degrees(p.at.x - p.from.x, p.at.y - p.from.y), known = this.lean[p.hand] ?? 0;
            this.lean[p.hand] = clamp(known + (angle - known) * LEAN.learn, LEAN.most);
        }
        this.spend(p);
        this.syncSoft();
        this.handlers.action(action);
    }

    syncSoft() {
        const wanted = [...this.pointers.values()].some((p) => p.soft);
        if (wanted === this.softActive) return;
        this.softActive = wanted;
        this.handlers.soft(wanted);
    }
}
