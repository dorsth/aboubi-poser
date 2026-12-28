# Aboubi Poser

Pose Aboubi from STRAFTAT in your browser and save a PNG, for thumbnails and profile pictures.

![The editor with the preset Victory](screenshots/editor.webp)

## Features

- **Character:** the outfits, hats and mouth pieces of the game, on up to 8 characters.
- **Weapon:** 72 weapons, held the way the game holds them, with dual wielding where the game has it.
- **Shots:** muzzle flash and bullet trail of the game, at any moment after the shot.
- **Pose:** the poses of the game, or turn each body part yourself. Ragdoll lets a character fall and be dragged around.
- **Add:** pigs and barrels.
- **Scene:** 50 maps of the game in 3D with a search field, a color or a see-through background, by day or night. Sliders turn the light, set how strong it is and add a rim light. Fog can go over any map, with its own intensity and tone.
- **Camera:** put it anywhere, fly it around with Free cam, and save the spots you like as buttons.
- **Presets:** start from a ready made one or save your own in the browser.
- **Sizes:** 1280 × 720 up to 4K, square and tall too.

## How to use

1. Install [Python](https://www.python.org/downloads/).
2. Press Code > Download ZIP on this page and unpack it.
3. Open `start.bat`. On Mac or Linux, run `python3 serve.py` and open http://localhost:8790.
4. Make your picture and press Save PNG.

It needs internet, because three.js loads from jsDelivr.

| Control | Does |
|---|---|
| Drag | Turns the camera |
| Right drag, or two fingers | Moves the camera |
| Double click | Turns the camera around that spot: a character, a prop or a place on the map |
| Scroll, or pinch | Zooms |
| W A S D, E and Q | Fly the camera, E is up and Q is down. Shift is faster. Turn on Free cam in Scene first, then a drag looks around |
| Click a body part or weapon | Lets you turn it, in Pose. Picking a pose puts everything back, fingers too |
| Drag a character or prop | Moves it, in Add and Scene |
| Delete | Removes what you picked |
| Ctrl+Z / Ctrl+Y | Undo / redo |

## What is different from the game

- The sky of each map is one color, there is no blood, and the cigar and pipe do not smoke. Those files come from store packs that are not free to share.
- A few shots miss their smoke for the same reason.
- Plants do not move, there are no weapons on the spawn pads, and lamps that the game lights live are not drawn.

## Files

- `site`: the page.
- `tools`: the scripts that took the models, pictures, poses and maps from the game and its [public source](https://github.com/Lemaitre-Logiciels/STRAFTAT-Public).

## Adding a map

In `tools`, with the game installed (it does not have to run):

1. `python scene.py <Map> <folder>` reads the map.
2. `node lights.mjs <folder>/<Map>` makes pictures of its baked light.
3. `python map.py <folder> <Map> "<Name>"` writes the files in `site/maps`.
4. Add it to `MAPS` in `site/app.js` with a place to stand.

Skies on their own: list them in `skies.json` and run `python skies.py ../site/maps`.

Fan made. The models, textures, maps and animations belong to the makers of STRAFTAT.
