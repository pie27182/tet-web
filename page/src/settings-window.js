// The one window for all settings: the lobby, the rooms and the sign-in show the same.

import { keysEditor } from "./keys-window.js";
import { choose, options } from "./options.js";

// It stays in English, like the sign-in window.
const SWITCHES = {
    english: "English",
    music: "Music",
    effects: "Sound effects",
    ghost: "Ghost piece",
    reverse: "Reverse rotation",
};
const LEVELS = {
    musicVolume: "Music volume",
    effectsVolume: "Effects volume",
};

export function createSettingsForm(saved, { titleId = "", onClose = () => {} } = {}) {
    const input = (type, name, words) => `<label class="setting-row">
        <span>${words}</span><input type="${type}" name="${name}" ${
            type === "range" ? 'min="0" max="100"' : ""}></label>`;
    const editor = keysEditor();
    const form = document.createElement("form");
    form.className = "window settings-window";
    form.method = "dialog";
    form.innerHTML = `<h1${titleId ? ` id="${titleId}"` : ""}>Settings</h1>
        <div class="settings-grid">
            <fieldset class="settings-group general">
                <legend>General</legend>
                ${Object.entries(SWITCHES).map(([name, words]) => input("checkbox", name, words)).join("")}
                ${Object.entries(LEVELS).map(([name, words]) => input("range", name, words)).join("")}
            </fieldset>
        </div>
        <output></output>
        <footer>
            <button type="button" class="window-button" name="reset">Reset keys</button>
            <button type="button" class="window-button" name="cancel">Cancel</button>
            <button class="window-button main" name="save">Save</button>
        </footer>`;
    form.querySelector(".settings-grid").prepend(editor.element);
    const elements = form.elements;
    for (const name in SWITCHES) elements[name].checked = options[name];
    for (const name in LEVELS) elements[name].value = options[name];
    const output = form.querySelector(":scope > output");
    elements.reset.onclick = () => {
        editor.reset();
        output.textContent = "";
    };
    elements.cancel.onclick = onClose;
    form.onsubmit = (event) => {
        event.preventDefault();
        const keys = editor.read();
        if (typeof keys === "string") {
            output.textContent = keys;
            return;
        }
        const changes = {};
        for (const name in SWITCHES) changes[name] = elements[name].checked;
        for (const name in LEVELS) changes[name] = elements[name].valueAsNumber;
        choose({ ...changes, ...keys });
        saved(changes);
        onClose();
    };
    return form;
}

export function openSettings(saved) {
    if (document.querySelector("#settings-title")) return;
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-labelledby", "settings-title");
    dialog.append(createSettingsForm(saved, { titleId: "settings-title", onClose: () => dialog.close() }));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
}
