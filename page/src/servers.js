// Who comes from the web site, and the servers that have the same accounts: the page goes to another one when its
// own is gone.

const PATIENCE = 5000;                      // ms

/** Whether the web site is at this address, too. Then one logs in there, and this page is below it. */
export const hasSite = () => location.pathname !== "/";

/** The player, as the web site hands it over: behind the #, which no server sees. That leaves the address at once and
 *  stays with this tab, which may load again. Null if nobody has logged in. */
export function arrival() {
    if (location.hash) {
        sessionStorage.setItem("player", location.hash.slice(1));
        history.replaceState(null, "", location.pathname + location.search);
    }
    const player = new URLSearchParams(sessionStorage.getItem("player") ?? "");
    return player.get("ticket") ? Object.fromEntries(player) : null;
}

/** Out of the game: to the web site, or to the sign-in of this page. */
export function goHome() {
    sessionStorage.removeItem("player");
    if (hasSite()) location.replace("/");
    else location.reload();
}

/** What a server told at the sign-in; an older one tells nothing. */
export function remember(servers = []) {
    if (servers.length) localStorage.setItem("servers", JSON.stringify(servers));
}

/** Where the page is at each of them, this one first. */
export function addresses(here, servers) {
    const own = new URL(new URL(here).pathname, here);
    return [...new Set([own.href, ...servers.map((name) => {
        const other = new URL(own);
        other.hostname = name;
        return other.href;
    })])];
}

/** Whether a server is there: a page may look at no more of another than its pictures. */
function answers(address) {
    return new Promise((resolve) => {
        const picture = new Image();
        picture.onload = () => resolve(true);
        picture.onerror = () => resolve(false);
        setTimeout(resolve, PATIENCE, false);
        picture.src = new URL(`/look/lobby.svg?${Date.now()}`, address).href;
    });
}

/** Out of the game, or on with it at the next server if this one is gone: a ticket is good at all of them. Not `here`:
 *  only to another one; false if there is none. */
export async function comeBack(here = true) {
    const [own, ...others] = addresses(location.href, JSON.parse(localStorage.getItem("servers") ?? "[]"));
    if (await answers(own)) {
        if (here) goHome();
        return here;
    }
    const player = sessionStorage.getItem("player");
    for (const address of others) {
        if (await answers(address)) {
            location.replace(player ? `${address}#${player}` : address);
            return true;
        }
    }
    if (here) goHome();
    return here;
}
