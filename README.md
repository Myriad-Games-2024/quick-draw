# Quick Draw

People send in their AI-made browser games. The booth draws them at random and ShotgunBelle plays them on video.

- `index.html` is the submit page, `play/` is the booth.
- Games are kept by the small Cloudflare service in `service/`, which Cloudflare rebuilds on every push to `main`. `site.json` holds its address and the list of genres.
- To see it like an app on Linux: `google-chrome --app=https://myriad-games-2024.github.io/quick-draw/play/`

To throw out junk, open your private booth link and press **Check the waiting games**.

## The submit page

- `assets/i18n.mjs` holds every word in English, Japanese, Korean and Simplified Chinese. The page picks the visitor's language; `?lang=ja` (or `ko`, `zh`, `en`) links straight to one.
- `design/scene.src.mjs` is the 3D show. The first lines say how to build it into `assets/scene.js`.
- The `head-*.woff2` fonts only hold the letters used in the headline and buttons. If you change those words, add the new letters too.
- Fonts: Bevan, Cabin, Dela Gothic One, Black Han Sans and Noto Sans SC, all under the SIL Open Font License. 3D by three.js (MIT).
- After changing a file in `assets`, raise the `?v=` numbers in `index.html` and `design/scene.src.mjs`, so browsers don't keep showing the old one.
