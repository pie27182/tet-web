# tet-web

화면: Hangame Tetris in a browser, with nothing to download. Open the address of a server, sign in, and play in the
same rooms as those with the original client, `Tet4.exe` 1.3.4, by the same messages and the same rules.

**Here:** what the browser shows and how one plays there. **Not here:** the game's pictures and sounds, which [tet-art] makes
of your copy; what the server answers ([tet-gate]); anything that the original does not do, see [PARITY.md](PARITY.md).

Plain JavaScript modules, HTML and CSS. There is no framework and nothing to build: what is in `page/` is what the
browser gets.

## Serve it

    git clone https://github.com/pie27182/tet-web
    git clone https://github.com/pie27182/tet-art
    python3 tet-art/convert.py GAME_FOLDER tet-web/page [SEASON]

makes `page/game/`, which Git ignores. Then [tet-gate] serves the page, and the game through it, at one address:

    gate place --host 0.0.0.0 --tls-cert cert.pem --tls-key key.pem --web tet-web/page --web-port 443

The game's files belong to their owners. Whether you may offer them on a public site is for you to settle.

Any server has all players and lets them into the channels of all. So give the name that players open an address
record for each server, and each server a certificate for this name and for its own. The page learns who the others
are, and goes on at the next one if its own goes.

With `--site` the address shows the web site ([tet-site]). One logs in there, and its PLAY opens the page at `/play/`,
straight in the lobby. Without it the page is at `/` and has a sign-in of its own.

## The program

| `page/` | |
|---|---|
| `index.html`, `src/main.js`, `src/servers.js` | who comes from the web site, a sign-in where there is none, and another server if this one is gone |
| `src/net.js`, `src/codec.js` | the connection, and the messages as bytes |
| `src/lobby.js`, `src/dialogs.js`, `src/social.js`, `src/shop.js` | the lobby and its windows, friends, the shop |
| `src/room.js`, `src/single.js` | rooms, Single Mode |
| `src/watch.js`, `src/watched.js`, `src/viewer.js` | watching a game, and showing one's own field to those who do |
| `src/play.js`, `src/rules.js`, `src/items.js`, `src/modes.js` | the player's own game |
| `src/keys.js`, `src/keys-window.js`, `src/settings-window.js` | what each key does, and the window to change it |
| `src/gesture.js`, `src/touch.js` | playing with fingers on a phone: what a swipe means, and how it gets to the game |
| `src/screen.js`, `src/controls.js`, `src/animation.js`, `src/board.js` | the original's layouts, animations and fields |
| `src/english.js`, `src/words.js`, `src/draw.js`, `look/` | English, and the pictures that are drawn for it |

The `…-logic.js` files have what needs no page. [ITEMS.md](ITEMS.md) has what was read of the items in the original.

    node --test test/*.mjs                  Node 22, no packages

**To change a picture,** do not do it here: a [season][seasons] does it for both clients. `look/theme.css` has the colours
of the English interface alone. To see two games with the same pieces, add `?seed=123` to the address.

Needs Chrome or Edge 109, Firefox 115 or Safari 18.4. Checked in Chromium only. The fonts are
[Mona S and NeoDunggeunmo](page/fonts/LICENSE.txt).

A part of [tet-pcbang](https://github.com/pie27182/tet-pcbang), which has the map and [the rules for changes][rules].

[tet-art]: https://github.com/pie27182/tet-art
[tet-site]: https://github.com/pie27182/tet-site
[tet-gate]: https://github.com/pie27182/tet-gate
[seasons]: https://github.com/pie27182/tet-art/tree/main/seasons
[rules]: https://github.com/pie27182/tet-pcbang/blob/main/CONTRIBUTING.md
