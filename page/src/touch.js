// Phone/tablet play without on-screen controls: swipes, drags and taps anywhere
// over the screen, with multiple fingers allowed at once. Desktop keyboard play
// never touches this: pointer listeners are only created on coarse-pointer
// devices (or with ?touch=1 for testing).
//
// What the gestures are is at the top of gesture.js.

import { TouchGesture, gestureMetrics } from "./gesture.js";
import { choose, options } from "./options.js";

export { TouchGesture, gestureMetrics } from "./gesture.js";

/** Whether this browser should offer touch play (or the ?touch=1/0 development override). */
export function touchCapable() {
    if (typeof window === "undefined" || typeof document === "undefined") return false;
    try {
        const force = new URLSearchParams(location.search).get("touch");
        if (force === "1") return true;
        if (force === "0") return false;
    } catch { /* ignore unusual location implementations */ }
    const media = typeof matchMedia === "function" ? matchMedia.bind(window) : null;
    if (media?.("(pointer: coarse)").matches) return true;
    const touchPoints = navigator.maxTouchPoints ?? 0;
    if (!!media?.("(hover: none)").matches && touchPoints > 0) return true;
    // Phones asking for the desktop site may report a fine pointer; keep touch play.
    return touchPoints > 0 && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent ?? "");
}

const PASSIVE_TARGETS = "dialog, input, textarea, select, option, .room-range";
const BUTTON_TARGETS = "button, a, label";

export class TouchControls {
    room;
    gesture;
    active = false;
    buttonPointers = new Set();
    suppressClickUntil = 0;
    waiting = [];                       // what was done between two pieces
    onDown = (event) => this.pointerDown(event);
    onMove = (event) => this.pointerMove(event);
    onUp = (event) => this.pointerUp(event, false);
    onCancel = (event) => this.pointerUp(event, true);
    onBlur = () => this.cancelAll();
    onVisibility = () => { if (document.hidden) this.cancelAll(); };
    onTouchMove = (event) => {
        if (!this.active) return;
        const target = event.target;
        if (target?.closest?.(PASSIVE_TARGETS)) return;
        event.preventDefault();
    };
    onSelectStart = (event) => {
        if (!this.active) return;
        const target = event.target;
        if (target?.closest?.("input, textarea")) return;
        event.preventDefault();
    };
    onContextMenu = (event) => {
        if (!this.active) return;
        const target = event.target;
        if (target?.closest?.("input, textarea")) return;
        event.preventDefault();
    };
    onDragStart = (event) => { if (this.active) event.preventDefault(); };
    onGesture = (event) => { if (this.active) event.preventDefault(); };
    onClick = (event) => {
        if (!this.active || performance.now() > this.suppressClickUntil) return;
        const target = event.target;
        if (!target?.closest?.(BUTTON_TARGETS)) return;
        event.preventDefault();
        event.stopPropagation();
        this.suppressClickUntil = 0;
    };

    constructor(room) {
        this.room = room;
        this.gesture = new TouchGesture({
            action: (action) => this.gestureAction(action),
            soft: (down) => this.gestureSoft(down),
        }, undefined, { ...options.lean });
        addEventListener("pointerdown", this.onDown, { capture: true, passive: false });
        addEventListener("pointermove", this.onMove, { capture: true, passive: false });
        addEventListener("pointerup", this.onUp, { capture: true, passive: false });
        addEventListener("pointercancel", this.onCancel, { capture: true, passive: false });
        addEventListener("touchmove", this.onTouchMove, { capture: true, passive: false });
        addEventListener("click", this.onClick, true);
        addEventListener("selectstart", this.onSelectStart, true);
        addEventListener("contextmenu", this.onContextMenu, true);
        addEventListener("dragstart", this.onDragStart, true);
        addEventListener("gesturestart", this.onGesture, true);
        addEventListener("gesturechange", this.onGesture, true);
        addEventListener("blur", this.onBlur);
        document.addEventListener("visibilitychange", this.onVisibility);
    }

    show() {
        this.active = true;
        this.cancelAll();
        document.documentElement.classList.add("tet4-touch-active");
        document.body.classList.add("tet4-touch-active");
    }

    hide() {
        this.cancelAll();
        if (this.active) choose({ lean: this.gesture.lean });
        this.active = false;
        document.documentElement.classList.remove("tet4-touch-active");
        document.body.classList.remove("tet4-touch-active");
    }

    destroy() {
        this.cancelAll();
        this.active = false;
        removeEventListener("pointerdown", this.onDown, true);
        removeEventListener("pointermove", this.onMove, true);
        removeEventListener("pointerup", this.onUp, true);
        removeEventListener("pointercancel", this.onCancel, true);
        removeEventListener("touchmove", this.onTouchMove, true);
        removeEventListener("click", this.onClick, true);
        removeEventListener("selectstart", this.onSelectStart, true);
        removeEventListener("contextmenu", this.onContextMenu, true);
        removeEventListener("dragstart", this.onDragStart, true);
        removeEventListener("gesturestart", this.onGesture, true);
        removeEventListener("gesturechange", this.onGesture, true);
        removeEventListener("blur", this.onBlur);
        document.removeEventListener("visibilitychange", this.onVisibility);
        document.documentElement.classList.remove("tet4-touch-active");
        document.body.classList.remove("tet4-touch-active");
    }

    pieceChanged() {
        this.gesture.pieceChanged();
        for (const action of this.waiting.splice(0)) this.room.act(action);
    }

    update(now) {
        this.gesture.update(now);
    }

    pointerDown(event) {
        if (!this.active || !this.room.play) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const target = event.target;
        if (!target?.closest) return;
        // Dialogs, text fields and sliders keep their normal interaction.
        if (target.closest(PASSIVE_TARGETS)) return;
        const fromButton = !!target.closest(BUTTON_TARGETS);
        const rect = this.fieldRect();
        if (!rect) return;
        const width = window.visualViewport?.width ?? innerWidth;
        const height = window.visualViewport?.height ?? innerHeight;
        this.gesture.setMetrics(gestureMetrics(width, height));
        const id = event.pointerId;
        if (!this.gesture.down(id, event.clientX, event.clientY, event.timeStamp, rect,
                                { taps: !fromButton, hand: event.clientX < width / 2 ? "left" : "right" })) return;
        if (fromButton) {
            // Let the button receive focus/click for a tap; a swipe is swallowed on release.
            this.buttonPointers.add(id);
        } else {
            event.preventDefault();
            event.stopPropagation();
        }
    }

    pointerMove(event) {
        if (!this.gesture.has(event.pointerId)) return;
        event.preventDefault();
        // A frame can have several movements, and a flick is over in a few frames.
        const all = event.getCoalescedEvents?.() ?? [];
        for (const { clientX, clientY, timeStamp } of all.length ? all : [event]) {
            this.gesture.move(event.pointerId, clientX, clientY, timeStamp);
        }
    }

    pointerUp(event, cancelled) {
        const fromButton = this.buttonPointers.delete(event.pointerId);
        if (!this.gesture.has(event.pointerId)) return;
        const consumed = this.gesture.up(event.pointerId, event.clientX, event.clientY, event.timeStamp, cancelled);
        if (consumed) {
            if (fromButton) this.suppressClickUntil = performance.now() + 400;
            if (!cancelled) event.preventDefault();
        }
    }

    fieldRect() {
        const canvas = this.room?.me?.board?.settled?.canvas;
        if (!canvas) return null;
        const box = canvas.getBoundingClientRect();
        if (!box.width || !box.height) return null;
        // The settled canvas contains the hidden row above the visible field (21 rows).
        return {
            left: box.left,
            top: box.top + box.height / 21,
            width: box.width,
            height: box.height * 20 / 21,
        };
    }

    gestureAction(action) {
        const { play, countdown, frozen } = this.room;
        if (!play) return;
        // The next piece comes a moment after the last one landed: turns and columns are kept for it.
        if (!play.piece && !(countdown > 0) && !frozen && action !== "drop" && action !== "hold") this.waiting.push(action);
        else this.room.act(action);
    }

    gestureSoft(down) {
        if (down) {
            if (!this.room.play) return;
            this.room.keys?.pressAction("down", "touch:gesture:down");
        } else {
            this.room.keys?.releaseAction("touch:gesture:down");
        }
    }

    cancelAll() {
        this.buttonPointers.clear();
        this.suppressClickUntil = 0;
        this.waiting.length = 0;
        this.gesture.cancelAll();
        this.gestureSoft(false);
    }
}
