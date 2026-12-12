# Pranav’s coast

A personal website and a small, editable Mediterranean town built with TypeScript, Three.js and Vite. Cities are saved locally in the visitor’s browser. No server or API keys are needed in production.

## Run locally

Use Node.js 22.21 or newer. Run `npm ci`, then `npm run dev`. Vite prints the local URL.

## Play

- Click or tap to build. Drag immediately to rotate. To paint, hold still until the ring fills, then drag. Repeat on a house or tower to add a floor. Undo reverses the whole stroke. Escape cancels one in progress.
- Change brush size for Trees, Water and Erase with the dots above the tools or the bracket keys. Each tool remembers its own size for the session.
- Trees follow your pointer on open ground or water. New groves grow their own rounded banks. Use the small eraser to thin out painted trees.
- Select Bridge and tap a channel up to five water tiles wide. One undo restores the full channel.
- Erase steps down one floor at a time. Water removes the whole tile.
- Choose Hand (7) to explore without editing. Right-drag and Space-drag also rotate or tilt. Scroll or pinch to zoom. Adding a second finger cancels an unfinished stroke and switches to camera controls. Press H to return to the starting view.
- Press 1–7 for the tools in display order, Z to undo, and Y to redo.
- The sun cycles through daylight, sunset and night. The camera saves a PNG without the controls.

## Verify and publish

Install the test browser once with `npx playwright install chromium`. With the dev server on port 5173, run `npm test`. To check the compiled site, run `npm run build` and then `node check.mjs --production`. The latter starts a temporary preview server for the test. Publish the contents of `dist/` to a static host.

## Edit the site

The introduction lives in `index.html` and the About text in `main.ts`. The initial map and edit rules are in `city.ts`. Saved cities take precedence over map changes. Use the reset button to see a new map.

`models.ts` builds one mesh per lot. `gestures.ts` handles mouse, pen and touch strokes. `scene.ts` handles picking, camera, lighting and rebuilding affected neighbors. `sea.ts` renders the reflected view and wave shader. After changing the default scene, run `node check.mjs --fallback` against the dev server to regenerate the static image for browsers without WebGL 2.
