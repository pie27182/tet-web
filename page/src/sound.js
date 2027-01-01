// The game's sounds and music through Web Audio: the sound effects come from the
// converted sounds pack, music streams through a looping media element so a full
// track is never downloaded and decoded in one blocking chunk, and the short
// hurry-up alarm is decoded through its own gain node.

import { options } from "./options.js";
import { loadPack } from "./screen.js";

let context = null;
let pack = null;
let effects = null;
let musicGain = null;
let warningGain = null;
const sounds = {};
const buffers = {};
const activeSources = new Set();
let listenersAdded = false;
let wanted = null;
let musicPlayer = null;
const resume = () => {
    if (context?.state === "suspended") context.resume().catch(() => {});
    if (musicPlayer?.paused && wanted && options.music) musicPlayer.play().catch(() => {});
};
let observer = null;
let musicObserver = null;
let musicRequests = null;

/** Tests observe the effects that would be played, without an AudioContext. */
export function observeSounds(fn) {
    observer = fn;
}

/** Tests observe calls to the music stream, without an AudioContext. */
export function observeMusic(fn,
                             requests = null) {
    musicObserver = fn;
    musicRequests = requests;
}

/** The lobby's Sound toggle gates the main-frame mouse sounds (0x4f59d0). */
export function lobbySound(name) {
    if (options.lobbyMusic) play(name);
}

/** The lobby's main-frame sounds (FUN_004f59d0) and the direct dialog clicks. */
export const lobbyClick = () => lobbySound("TETRIS_WAITING_MOUSE_CLICK");
export const gooutClick = () => lobbySound("TETRIS_GOOUT_CLICK");
export const gameroomChange = () => lobbySound("TETRIS_GAMEROOM_CHANGE");
export const waitingClick = () => play("TETRIS_WAITING_MOUSE_CLICK");

/** Browsers allow sound only after a click or a key. */
export async function startSound() {
    if (typeof AudioContext === "undefined") return;
    if (!context) {
        context = new AudioContext();
        if (!listenersAdded) {
            listenersAdded = true;
            addEventListener("pointerdown", resume);
            addEventListener("keydown", resume);
        }
        effects = context.createGain();
        effects.connect(context.destination);
        musicGain = context.createGain();
        musicGain.connect(context.destination);
        warningGain = context.createGain();
        warningGain.connect(context.destination);
    }
    if (context.state === "suspended") context.resume().catch(() => {});
    setVolumes();
    pack = await loadPack("sounds");
    // Soft drop repeats every few milliseconds while held; have its sample ready
    // before the player can press Down.
    preloadEffect("softdrop");
}

const decodeEffect = async (file) => context.decodeAudioData(await file.arrayBuffer());

const effectFile = (name) => [`te_se_${name}`, name].map((one) => one.toLowerCase())
    .find((one) => one in (pack?.files ?? {}));

function startEffect(buffer) {
    if (!options.effects || !context || !effects) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(effects);
    // Hold a reference until it ends: otherwise browsers may collect a playing
    // source while it is still audible (soft drop repeats this every few ms).
    activeSources.add(source);
    source.onended = () => activeSources.delete(source);
    source.start();
}

function decodeCached(file) {
    if (buffers[file]) return Promise.resolve(buffers[file]);
    let pending = sounds[file];
    if (!pending) {
        pending = decodeEffect(pack.file(file)).then((buffer) => {
            buffers[file] = buffer;
            return buffer;
        });
        sounds[file] = pending;
    }
    return pending;
}

/** Decode an effect ahead of time so its first playback can start synchronously. */
function preloadEffect(name) {
    if (!options.effects || !context) return;
    const file = effectFile(name);
    if (!file || buffers[file]) return;
    decodeCached(file).catch((error) => {
        delete sounds[file];
        console.warn("sound effect failed", file, error);
    });
}

/** One of the effects, `TE_SE_...`, or another sound by its whole name. */
export async function play(name) {
    observer?.(name);
    if (!options.effects || !context || !effects) return;
    const file = effectFile(name);
    if (!file) return;
    if (buffers[file]) {
        startEffect(buffers[file]);
        return;
    }
    try {
        const buffer = await decodeCached(file);
        startEffect(buffer);
    } catch (error) {
        delete sounds[file];
        console.warn("sound effect failed", file, error);
    }
}

function stopMusicSource() {
    if (!musicPlayer) return;
    musicPlayer.pause();
    musicPlayer.removeAttribute("src");
    musicPlayer.load();
    musicPlayer = null;
}

function startMusic() {
    if (!context || !musicGain || !options.music || !wanted || musicPlayer) return;
    const name = wanted;
    const player = new Audio(`/game/music/${name}`);
    player.loop = true;
    player.preload = "auto";
    player.volume = options.musicVolume / 100;
    musicPlayer = player;
    player.play().catch((error) => {
        if (musicPlayer === player) console.warn("music playback failed", name, error);
    });
}

/** Plays a file of game/music over and over. Without a name there is silence. */
export function playMusic(name) {
    const next = name || null;
    musicRequests?.push(next);
    musicObserver?.(next);
    if (next === wanted) return;
    wanted = next;
    // Tet4 stops the current stream before starting the next one (0x4b8e40).
    stopMusicSource();
    if (next) startMusic();
}

let alarm = null;
let alarmWanted = false;
let alarmToken = 0;
let warning = false;

/** A separate stream, gated by effects and played at music volume, like Tet4. */
export function warn(on) {
    if (on === warning) return;
    warning = on;
    updateAlarm();
}

async function loadAlarm() {
    const response = await fetch("/game/music/te_bg_hurryup");
    if (!response.ok) throw new Error(`alarm: ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
}

function updateAlarm() {
    const on = warning && options.effects;
    if (!context || !warningGain) return;
    if (on) {
        if (alarmWanted) return;
        alarmWanted = true;
        const token = ++alarmToken;
        loadAlarm().then((buffer) => {
            if (token !== alarmToken || !alarmWanted || !context || !warningGain) return;
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(warningGain);
            alarm = source;
            source.start();
        }).catch((error) => console.warn("alarm failed", error));
    } else {
        alarmWanted = false;
        alarmToken++;
        if (alarm) {
            try { alarm.stop(); } catch {}
            alarm.disconnect();
            alarm = null;
        }
    }
}

/** As the options say. */
export function setVolumes() {
    if (context) {
        const now = context.currentTime;
        if (effects) effects.gain.setValueAtTime(options.effects ? options.effectsVolume / 100 : 0, now);
        if (musicGain) musicGain.gain.setValueAtTime(options.music ? options.musicVolume / 100 : 0, now);
        if (warningGain) warningGain.gain.setValueAtTime(options.musicVolume / 100, now);
    }
    updateAlarm();
    if (options.music) startMusic();
    else stopMusicSource();
    if (musicPlayer) musicPlayer.volume = options.musicVolume / 100;
}
