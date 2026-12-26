# Orbitseed

An offline studio for procedural planets. Turn a seed into a planet, pick the light, and export a still or a looping sprite sheet. Open `index.html` in a modern browser. No packages, API keys or build tools.

![Orbitseed with the Nacre seed and Lagoon surface](preview.png)

## Design a planet

1. Enter a seed or press **Shuffle**. Seeds are case-sensitive. Wait for the full terrain to finish before exporting.
2. Choose a world type. Lagoon has shallow shelves and coastal lights. Ember has glowing lava fractures. Iris bends bands into storms. Polar has fractured ice. Dune varies the elevation and color of desert ridges.
3. Adjust the surface slider and **Light angle**. Switch clouds and rings on or off. The planet casts a shadow on the rings and the rings can shade the surface.
4. Drag the planet to turn it, scrub the longitude or use the arrow keys while the globe has focus. Press Space to pause or resume. Reduced motion starts the preview paused.
5. Turn on **Pixel art** to preview a 192 px sprite. Uncheck **Transparent export** to include the generated star field.

![Six examples of the five world types, including both faces of Nacre](worlds.png)

**Copy recipe** copies a URL fragment containing the seed, world type, surface level, light angle, switches and longitude. Paste it after the address of another Orbitseed page and open it to restore that view. No local file path is included. If clipboard access is unavailable, the recipe appears in a text box. Recipes from the first renderer still open. The new surface and lighting algorithms change how they look.

## Use the artwork

| Export | Size | Layout |
| --- | --- | --- |
| PNG | 1152 x 1152 | One 576 px rendering scaled 2x, or a 192 px sprite scaled 6x in Pixel art mode |
| Sprite sheet | 1152 x 768 | 6 columns, 4 rows, 24 frames at 192 x 192 |

Frames run left to right, then top to bottom. Start at the selected longitude and advance 15 degrees per frame. Frame zero is never repeated at the end. Use nearest-neighbor filtering in the target engine for sharp pixels.

## Development

- `planet.js` exposes the deterministic renderer. `world(seed)` holds the axis, cached sphere projections and surface data. `terrain(name, width)` samples several scales of 3D noise along a sphere. It encodes height, fractures, bands, cloud density and surface texture in a periodic atlas.
- `material` maps the atlas into reflectance, relief and emitted light. `geometry` caches each projection and its intersections with the ring plane. `frame(world, settings, phase, transparent, size)` returns RGBA pixels for a rotation in turns. The default size is 192.
- `app.js` shows a coarse preview while a local Web Worker prepares a 768 x 384 atlas. Browsers without worker support compute it on the main thread. The editor snapshots the model and settings at export time.

Run `node --test test.js` with Node.js 18+ to check Unicode normalization, rotation, transparency, material changes, lighting and both output resolutions.
