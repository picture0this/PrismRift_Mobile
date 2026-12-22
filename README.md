# Prism Rift

A neon twin-stick arena shooter that runs in the browser. Ten waves stand between you and the Rift Heart. Shatter it to seal the rift.

Everything is drawn and synthesized in code: there are no image or sound files, only plain HTML, JavaScript and two fonts. No build step and no dependencies.

## Play

Open `index.html` in a browser, or host the folder anywhere that serves static files (see GitHub Pages below).

- Every wave, one enemy carries a heart. Destroy it to win an extra life.
- After each wave you can buy one augment. Augments cost 1 or 2 lives, and your last life can never be spent.

## Controls

### Phone and tablet

Hold the device sideways.

| Action | How |
| --- | --- |
| Move | Drag anywhere on the left half of the screen |
| Aim and fire | Drag anywhere on the right half. Let go and the ship targets the nearest enemy by itself |
| Dash | DASH button |
| Nova blast | NOVA button, once prism shards have filled it |
| Pause | Pause button in the top right corner |

On Android the game goes fullscreen on the first tap. On an iPhone, use Share → Add to Home Screen to play without the browser bars.

### Keyboard and mouse

| Action | Key |
| --- | --- |
| Move | WASD or arrow keys |
| Aim / fire | Mouse / left click |
| Dash | Space, Shift or right click |
| Nova blast | E |
| Auto-fire | F |
| Pause | Esc or P |
| Mute | M |
| Fullscreen | F11 |

## Publish with GitHub Pages

1. Create a new repository on GitHub.
2. Upload everything in this folder, keeping `index.html` at the top level of the repository.
3. In the repository, open Settings → Pages. Under "Build and deployment", choose "Deploy from a branch", pick the `main` branch and the `/ (root)` folder, then save.
4. After a minute or two the game is live at `https://<your-username>.github.io/<repository-name>/`.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page: one canvas and the script tags |
| `js/core.js` | Maths helpers, screen sizing, input (keyboard, mouse, touch), effects |
| `js/entities.js` | The player's ship, the enemies and the two bosses |
| `js/game.js` | Waves, combat, augments and the flow between screens |
| `js/ui.js` | All drawing: world, HUD, menus, touch controls, and the main loop |
| `js/audio.js` | Sound effects and music, synthesized with WebAudio |
| `fonts/` | Chakra Petch and Michroma (SIL Open Font License) |
| `manifest.webmanifest`, `icon.png` | Home Screen name and icon for phones |

Settings and the best score are saved in the browser's local storage.
