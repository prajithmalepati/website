# prajith malepati

My personal site. Everything you see moving is drawn live out of a few thousand text characters, or engraved lines if you press `A`.

No framework, no build step and no dependencies. It's plain HTML, CSS, JavaScript and WebGL2.

## Run it

Open `index.html` in a browser, or serve the folder:

```
python -m http.server 5178
```

## Change it

All the words live in [`content.js`](content.js): name, intro, projects, journey, skills and links.

| File | What it does |
| --- | --- |
| `js/shapes.js` | The sculptures, written as distance functions and sampled into points |
| `js/engine.js` | Draws the points, morphs one shape into the next, handles touch and mouse |
| `js/sky.js` | The background: water, stars and the moon on the home page, map lines everywhere else |
| `js/glyphs.js` | Builds the character set out of the words in `content.js` |
| `js/main.js` | Page content, navigation, project pages, settings |

## Controls

- `1` to `4` open a project, the arrow keys move between them, `Esc` closes
- `A` switches between characters and engraved lines, also in Settings
- "Explain the design" in Settings explains the design principle behind each part of the page

Fonts: Martian Mono, Anybody and Schibsted Grotesk, all under the SIL Open Font License. The licences are in `assets/fonts`.
