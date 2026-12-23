# Quick Draw

People send in their AI-made browser games. The booth draws them at random and ShotgunBelle plays them on video.

- `index.html` is the submit page, `play/` is the booth.
- Games are stored in a Cloudflare D1 database behind the small service in `service/`. `site.json` holds its address and the list of genres.
- To see it like an app on Linux: `google-chrome --app=https://myriad-games-2024.github.io/quick-draw/play/`

To throw out junk, open your private booth link and press **Check the waiting games**.
