# Quick Draw

People send in their AI-made browser games. The booth draws them at random and ShotgunBelle plays them on video.

- `index.html` is the submit page, `play/` is the booth.
- Games are kept by the small Cloudflare service in `service/`, which Cloudflare rebuilds on every push to `main`. `site.json` holds its address and the list of genres.
- To see it like an app on Linux: `google-chrome --app=https://myriad-games-2024.github.io/quick-draw/play/`

To throw out junk, open your private booth link and press **Check the waiting games**.
