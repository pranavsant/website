# Build a city

A personal website and an editable island inspired by the UC Berkeley campus built with TypeScript, Three.js and Vite. Cities are saved locally in the visitor’s browser. No server or API keys are needed in production.

## Run locally

Use Node.js 22.21 or newer. Run `npm ci`, then `npm run dev`. Vite prints the local URL.

## Play

The Campanile overlooks Doe Library, Sather Gate and Sproul Plaza. Follow the paths to see students walking or watch the shuttle on Bancroft Way. Students visit the fountains and benches, cross to the pier and catch the shuttle. Cars give way at the crossing. Fewer trips start at sunset and at night. The layout compresses the [campus map](https://www.berkeley.edu/map/) to fit the island.

- Rotating freezes the scene, including the waves. Sound keeps playing until you mute it. Release the mouse or lift your fingers to continue from that instant. The sound button turns on soft surf and building chimes. The scene respects the device’s reduced motion setting.
- Click or tap to build. Drag immediately to rotate. To paint, hold still until the ring fills, then drag. Tap a house or tower again to add a floor. Tap a level 7 house or level 4 tower to return to level 1. Painting a street leaves existing buildings alone. Undo reverses the whole stroke. Escape cancels one in progress.
- Tap a gap with **House** to fit one home. The ring shows where it will sit. In tight spaces, you'll get a smaller cottage. Along a built-up shore, it may add a little ground under the cottage. Undo removes both together.
- Hold **House** or **Tower** over open water or land. The first lot appears as the ring fills. Drag to extend a paved road with pale curbs and a dashed center line. Release to keep the preview, even if you stopped before the next house. A prompt appears if the starting spot is occupied.
- Hold either building tool near the end of a painted road, then drag outward to continue it. A white ring marks the end on hover. Undo restores the previous road.
- Try a loose curve with **House** for homes, gardens and squares, or **Tower** for clock towers with gardens, benches and plazas between them. A new Tower road needs room between landmarks. If you see a spacing prompt, drag farther away or tap to place one tower. Residents walk between doors and squares. A narrow bank may fit a cottage alone. Use Add land to widen it before painting a road. Press H to bring the introduction back after building.
- Paint with Add land (8) to form an island, then use Dig canal (4) to cut a canal. Homes placed with a tap on painted terrain find a dry spot, turn toward the water and connect to neighboring homes with paved paths. Open coasts grow rocky outcrops and occasional piers. Building near the water adds stone walks and lanterns where the bank is wide enough. On the original island, the quays and attached houses still occupy regular lots.
- Change brush size for Add land, Plant, Dig canal and Erase with the dots above the tools or the bracket keys. Each tool remembers its own size for the session.
- Trees follow your pointer on open ground or water. New groves grow rounded banks. Start an Add land or Plant stroke near a painted shore to close small gaps. Use the small eraser to thin out painted trees.
- Select Bridge and tap a channel up to five water tiles wide. One undo restores the full channel.
- Erase steps down one floor at a time. Tap a roof with Dig canal to dig under it. Hold and drag to trace a canal through town or carve a pond into the grass. Add land fills the water back in. Undo restores any buildings you removed.
- Choose Rotate (7) to explore without editing. Right-drag and Space-drag also rotate or tilt. Scroll or pinch to zoom. Adding a second finger cancels an unfinished stroke and switches to camera controls. The camera fits the growing island after each stroke and keeps your zoom level. Press H to fit the entire city from the default angle.
- The shortcuts are House (1), Tower (2), Plant (3), Dig canal (4), Bridge (5), Erase (6), Rotate (7) and Add land (8). On smaller screens, Add land and Dig canal appear as Land and Canal. Use Z to undo and Y to redo.
- The sun cycles through daylight, sunset and night. The camera saves a PNG without the controls.

## Verify and publish

Install the test browser once with `npx playwright install chromium`. With the dev server on port 5173, run `npm test`. To check the compiled site, run `npm run build` and then `node check.mjs --production`. The latter starts a temporary preview server for the test. Publish the contents of `dist/` to a static host.

## Edit the site

The introduction lives in `index.html` and the About text in `main.ts`. The initial map and edit rules are in `city.ts`. `neighborhood.ts` places homes, gardens and squares along a stroke and connects their entrances to dry paths. Campus landmarks live in `campus.ts`. `walks.ts` connects paths to doors and places to rest. `traffic.ts` handles vehicles, pickups and the crosswalk. `routes.ts` plots sailing and flight paths. `life.ts` renders the moving models and particles using the clock in `motion.ts`. Saved cities take precedence over map changes. Use the reset button to see a new map.

`framing.ts` fits the projected skyline and coastline to the viewport. `terrain.ts` combines town lots, tree banks and saved 16×16 masks into a continuous beach and meadow surface. The water shader samples the same shoreline for foam and shallow water. `waterfront.ts` traces this surface to place the coastal details. These are decorative and regenerated from the city on each terrain change. `models.ts` builds one mesh per occupied lot. `gestures.ts` handles mouse, pen and touch strokes. `scene.ts` handles picking, camera, lighting and rebuilding affected neighbors. `sea.ts` renders the reflected view and wave shader. After changing the default scene, run `node check.mjs --fallback` against the dev server to regenerate the static image for browsers without WebGL 2.
