# Aboubi Poser

Pose Aboubi from STRAFTAT in your browser and save a PNG, for thumbnails and profile pictures.

![The editor with the preset Victory](screenshots/editor.webp)

## Features

- **Character:** the outfits, hats and mouth pieces of the game, on up to 8 characters.
- **Weapon:** 72 weapons, held the way the game holds them, with dual wielding where the game has it.
- **Shots:** muzzle flash and bullet trail of the game, at any moment after the shot.
- **Pose:** the poses of the game, or turn each body part yourself. Ragdoll lets a character fall and be dragged around.
- **Add:** pigs and barrels.
- **Scene:** 8 maps of the game in 3D, a color or a see-through background, by day or night. Sliders turn the light, set how strong it is and add a rim light.
- **Presets:** start from a ready made one or save your own in the browser.

## How to use

1. Install [Python](https://www.python.org/downloads/).
2. Press Code > Download ZIP on this page and unpack it.
3. Open `start.bat`. On Mac or Linux, run `python3 serve.py` and open http://localhost:8790.
4. Make your picture and press Save PNG.

It needs internet, because three.js loads from jsDelivr.

| Control | Does |
|---|---|
| Drag | Turns the camera |
| Right drag | Moves the camera |
| Scroll | Zooms |
| Click a body part or weapon | Lets you turn it, in Pose |
| Drag a character or prop | Moves it, in Add and Scene |
| Delete | Removes what you picked |
| Ctrl+Z / Ctrl+Y | Undo / redo |

## What is different from the game

- The sky of each map is one color, there is no blood, and the cigar and pipe do not smoke. Those files come from store packs that are not free to share.
- A few shots miss their smoke for the same reason.
- Plants do not move, and there are no weapons on the spawn pads.

## Files

- `site`: the page.
- `tools`: the scripts that took the models, pictures, poses and maps from the game and its [public source](https://github.com/Lemaitre-Logiciels/STRAFTAT-Public).

Fan made. The models, textures, maps and animations belong to the makers of STRAFTAT.
