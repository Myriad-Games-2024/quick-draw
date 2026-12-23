# Quick Draw

People send in their AI-made browser games. The booth draws them at random and ShotgunBelle plays them on video.

- `index.html` is the submit page, `play/` is the booth.
- Games are stored in a private Google Sheet. `site.json` holds the link to it and the list of genres.
- To see it like an app on Linux: `google-chrome --app=https://myriad-games-2024.github.io/quick-draw/play/`

In the sheet, type anything into a game's Status column to take it out of the draw. `blocked` also gives a repeat submission a plain "can't be added" message.
