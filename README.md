# Orbitseed

A tiny offline planet studio. Type a word, turn a world, export it as pixel art or a looping sprite sheet.

![Five procedurally generated worlds in Orbitseed](preview.png)

Open `index.html` in a modern browser. No packages, API keys or build tools.

## Design a planet

1. Enter a seed or press **Shuffle**. Seeds are case-sensitive.
2. Pick a palette, move sea level and toggle the rings and cloud layer.
3. Pause the rotation or scrub the longitude to frame a shot. The viewer respects reduced motion.
4. Save a PNG or a sprite sheet. Uncheck **Transparent export** to include the star field.

**Copy recipe** copies a URL fragment containing the seed, palette, sea level, switches and whole-degree longitude. Paste it after the address of another Orbitseed page and open it to restore that view. No local file path is included. If clipboard access is unavailable, the recipe appears in a text box.

## Use the artwork

| Export | Size | Layout |
| --- | --- | --- |
| PNG | 1152 x 1152 | One 192 x 192 image scaled 6x with nearest-neighbor sampling |
| Sprite sheet | 1152 x 768 | 6 columns, 4 rows, 24 frames at 192 x 192 |

Frames run left to right, then top to bottom. Start at the selected longitude and advance 15 degrees per frame. Frame zero is never repeated at the end. Use nearest-neighbor filtering in the target engine for sharp pixels.

## Development

`planet.js` exposes the deterministic renderer. `world(seed)` builds a periodic noise lattice, sphere and ring geometry once. `frame(world, settings, phase, transparent)` samples the rotated sphere and returns an RGBA buffer. Phase is measured in revolutions. Palette stops are RGB hex strings ordered from ocean depths to highlands, ice and rim light.

`app.js` handles editing, animation, recipe parsing and PNG encoding. Export snapshots the model and settings at click time.

Run `node --test test.js` with Node.js 18+ to check Unicode normalization, rotation, transparency and palette output.
