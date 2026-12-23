<img src="docs/home.webp" alt="The home page. The name Prajith Malepati floats on dark water under a moon, all of it made of text. A cursor pushes the letters apart and the reflection follows." width="100%">

# Prajith Malepati

My personal website. The water, the moon, my name and everything you scroll past are drawn live out of text characters. The page doesn't load a single image.

## Things to try

- **Push my name around.** The water mirrors every piece from where it is at that moment.
- **Wait a little.** Stars fall every few seconds, and the moon goes from full to nothing and back every 40 seconds.
- **Drag the objects** to spin them, and high-five the hand at the end.
- **Climb the mountain.** Scroll through Journey and a duck walks up it, one step at a time.
- **Press `A`.** Everything is redrawn in engraved lines, like a banknote.

<img src="docs/tour.webp" alt="Scrolling down the site. The name breaks up and becomes a duck, then a mushroom, a planet, an ice cream, a face, a mountain and a waving hand." width="100%">

## How it works

There's no framework, no build step and nothing to install. It's HTML, CSS, JavaScript and WebGL2.

**The objects** are formulas, not models. Each one is a function that says how far any point in space is from the surface. The site samples that into 5,600 points (3,300 on a phone), and every point becomes one character.

<img src="docs/projects.webp" alt="Four project pages: a duck on blue, a mushroom on green, a planet on yellow and an ice cream on red." width="100%">

**Scrolling** never swaps one object for another. The same characters fly out of the duck and land as the mushroom.

**The water** is a single shader that sets rows of text, larger as they come toward you. The words are the site's own, straight from [`content.js`](content.js).

**The reflection** isn't a flipped copy. Every frame, the site writes down where each piece of the name is, and the water reads that.

**Slow devices** get a slightly softer picture instead of a stutter. If your device asks for less motion, everything holds still.

## Run it

Open `index.html`, or serve the folder:

```
python -m http.server 5178
```

<details>
<summary>Where things are</summary>

| File | What it does |
| --- | --- |
| `content.js` | All the words: name, projects, journey, skills, links |
| `js/shapes.js` | The objects, as formulas |
| `js/engine.js` | Draws the characters, moves them between shapes, handles mouse and touch |
| `js/sky.js` | The water, stars, moon and map lines |
| `js/glyphs.js` | Turns the words into a set of characters to draw with |
| `js/main.js` | Page content, navigation, project pages, settings |

</details>

Fonts are Martian Mono, Anybody and Schibsted Grotesk, under the SIL Open Font License. The licences are in [`assets/fonts`](assets/fonts).
