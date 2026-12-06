# Crabb

A low-poly 3D crab-hunting game built with three.js and Vite.

## Run it

```bash
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173). Turn sound on with the button in the bottom-left corner.

## How to play

1. Watch the intro (or press **Skip intro**), then **Let's go**.
2. Pick an island with the arrows and press **Play**.
3. Move the crab one hex at a time: tap a neighbouring tile, use the on-screen pad, or the keys
   **Q W** (up-left / up-right), **A D** (left / right), **Z X** (down-left / down-right), or the arrow keys.
4. Eat **green beetles** (+10) and **golden sunflies** (+50).
5. Watch out for:
   - **Net bait**: golden bait with a thin dark ring. Grabbing it stuns you and costs 30 points.
   - **Crumbling tiles**: they glow red and shake, then fall.
   - **Vultures**: a shadow grows on your tile, then the vulture dives. Move!
   - **Toxic tide** (Toxic Tide and Vulture Peak): the outer ring turns green and burns.
6. You have 3 shells and 60 seconds.

## Change things

- Name, tagline and intro lines: `src/config.js` (`GAME`)
- Colours: `src/config.js` (`COLORS`)
- Islands and difficulty: `src/config.js` (`LEVELS`)

## Build

```bash
npm run build
```

The site is written to `dist/`. It deploys to Vercel as a Vite project with no extra settings.

## Islands

1. **Rust Mesa** – crumbling ground, one vulture. Goal 150.
2. **Toxic Tide** – the outer ring turns toxic, two vultures. Goal 180.
3. **Frost Shelf** – bigger board, shiny ice tiles make you slide. Goal 200.
4. **Vulture Peak** – broken board, two fast vultures, toxic tide. Goal 220.
5. **Ember Core** – lava vents erupt, three vultures. Goal 250.

Reach an island's goal to earn a star and unlock the next one (2 stars at 1.6×, 3 at 2.4×).
Progress is saved in the browser. Add `?all` to the URL to open every island for testing.
Tune everything in `src/config.js`.
