# tet-web

화면: Hangame Tetris in a browser, with nothing to download. Open the address of a server, sign in, and play in the
same rooms as those with the original client, `Tet4.exe` 1.3.4, by the same messages and the same rules. What the
original does is right, see [PARITY.md](PARITY.md).

Plain JavaScript modules, HTML and CSS. There is no framework and nothing to build: what is in `page/` is what the
browser gets.

## Serve it

The pictures, sounds and maps come from your copy of the game, which is **not included**. [tet-art] makes `page/game/`
of it, once:

    git clone https://github.com/pie27182/tet-web
    git clone https://github.com/pie27182/tet-art
    python3 tet-art/convert.py GAME_FOLDER tet-web/page

Then [tet-gate] serves the page, and the game through it, at one address:

    gate place --host 0.0.0.0 --tls-cert cert.pem --tls-key key.pem --web tet-web/page --web-port 443

The game's files belong to their owners. Whether you may offer them on a public site is for you to settle.

## One address, many servers

Any server has all players and lets them into the channels of all. So give the name that players open an address
record for each server: a browser takes another one if the first does not answer. Each server needs a certificate
for this name and for its own.

A server also tells the page at the sign-in who the others are. If it goes, the page moves to the next one that is
there, by that one's own name, and the player signs in again with the same account.

## The program

| `page/` | |
|---|---|
| `index.html`, `src/main.js`, `src/servers.js` | the sign-in, and another server if this one is gone |
| `src/net.js`, `src/codec.js` | the connection, and the messages as bytes |
| `src/lobby.js`, `src/dialogs.js`, `src/social.js`, `src/shop.js` | the lobby and its windows, friends, the shop |
| `src/room.js`, `src/single.js`, `src/watch.js` | rooms, Single Mode, watching |
| `src/play.js`, `src/rules.js`, `src/items.js`, `src/modes.js` | the player's own game |
| `src/screen.js`, `src/controls.js`, `src/animation.js`, `src/board.js` | the original's layouts, animations and fields |
| `look/`, `src/words.js`, `src/draw.js` | what the page draws in place of pictures in English |

The `…-logic.js` files have what needs no page. ITEMS.md has what was read of the items in the original.

    node --test test/*.mjs                  Node 22, no packages

It is the client of [tet4-online-web-client] without TypeScript and Vite. Needs Chrome or Edge 109, Firefox 115 or
Safari 18.4. Checked in Chromium only. The fonts are [Mona S and NeoDunggeunmo](page/fonts/LICENSE.txt).

[tet-art]: https://github.com/pie27182/tet-art
[tet-gate]: https://github.com/pie27182/tet-gate
[tet4-online-web-client]: https://github.com/pie27182/tet4-online-web-client
