// The servers that have the same accounts: the page goes to another one when its own is gone.

const PATIENCE = 5000;                      // ms

/** What a server told at the sign-in; an older one tells nothing. */
export function remember(servers = []) {
    if (servers.length) localStorage.setItem("servers", JSON.stringify(servers));
}

/** Where the page is at each of them, this one first. */
export function addresses(here, servers) {
    const own = new URL("/", here);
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
        picture.src = `${address}look/lobby.svg?${Date.now()}`;
    });
}

/** Loads the page again, from the first server that is there. Not `here`: only from another one;
 *  false if there is none. */
export async function comeBack(here = true) {
    const [own, ...others] = addresses(location.href, JSON.parse(localStorage.getItem("servers") ?? "[]"));
    if (await answers(own)) {
        if (here) location.reload();
        return here;
    }
    for (const address of others) {
        if (await answers(address)) {
            location.replace(address);
            return true;
        }
    }
    if (here) location.reload();
    return here;
}
