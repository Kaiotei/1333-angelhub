# angelHUB

A personal start page: draggable glass panels with clocks, weather, moon, lists, notes, music and a dock of apps.

**Live demo:** https://kaiotei.github.io/1333-angelhub/

Built by [Kaiotei](https://github.com/Kaiotei) for [13 <33 Covenant](https://1333covenant.com) and released as one of its open-source apps.

## Features

- World clocks with city weather, local weather, moon phase, sunrise and sunset, holidays.
- To-do and bills lists, sticky notes, a notepad, a calculator and a doodle pad.
- Music player and looped ambient sounds; volume goes through Web Audio so it works on iOS.
- Dock that opens apps in draggable windows; idle "ambient mode" with a big clock.
- Layout on a 24-column Gridstack grid, saved per visitor. Phones get a locked single-column stack.
- Everything is stored in localStorage; settings can be exported and imported.

## Run it

```sh
python -m http.server 8000
# then open http://localhost:8000/
```
It uses ES modules, so it has to be served; opening the file directly will not work.

## Make it yours

- **Music:** add files (same origin) and list them in `PLAYLIST` in `angel.js`.
- **Ambient sounds:** the `SOUNDS` map in `angel.js` (`media/ambient/*.mp3`).
- **Background video:** uncomment the `<video>` at the top of `index.html`.
- **Dow / Nasdaq tiles:** need a small server proxy; set `MARKETS_API` in `angel.js`. Crypto tiles call CoinGecko directly.
- **Dock and folders:** plain markup in `index.html`.

No music, ambient audio or background video is included.

**Stack:** Vanilla JS, Gridstack (MIT, bundled in `vendor/`), Open-Meteo and NWS weather, CoinGecko.

## License

[AGPL-3.0](LICENSE). You can use, change and build on this. If you run a modified version for others over a network, you must share its source under the same license. Keep the credit to 13 <33 Covenant.

## More from 13 <33 Covenant

[1333-island-world](https://github.com/Kaiotei/1333-island-world) · [1333-changing-room](https://github.com/Kaiotei/1333-changing-room) · [1333-whole-armor](https://github.com/Kaiotei/1333-whole-armor) · [1333-globe](https://github.com/Kaiotei/1333-globe) · [1333-jacobs-ladder](https://github.com/Kaiotei/1333-jacobs-ladder) · [1333-bible-study](https://github.com/Kaiotei/1333-bible-study) · [1333-moon-calendar](https://github.com/Kaiotei/1333-moon-calendar) · [1333-guestbook](https://github.com/Kaiotei/1333-guestbook) · [1333-chat-widget](https://github.com/Kaiotei/1333-chat-widget) · [1333-contrast-check](https://github.com/Kaiotei/1333-contrast-check)
