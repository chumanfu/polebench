# PoleBench

PoleBench suggests a shotting pattern for a still-water commercial pole rig. This repository holds the shot-placement engine and the step 2 builder: a mobile-first Svelte PWA that works offline after the first load.

The engine is plain TypeScript with no runtime dependencies. The app imports it directly.

## App

```bash
npm install
npm run dev
```

The dev server listens on port 5173. Use a phone-sized viewport. Feet and inches are the default display unit. Metres can be toggled. The still-drawing gallery is at `/?gallery=1`.

```bash
npm run build
npm run preview
```

`npm run build` type-emits the engine to `dist/engine` and builds the PWA to `dist/web`. `npm run preview` serves that PWA build, including the service worker.

## Docker

The production image uses Node 20 to run `npm ci` and `npm run build`, then copies `dist/web` into unprivileged nginx. The site listens on port 8080. `dist/engine` is the TypeScript emit and is not served.

```bash
docker build -t polebench .
docker run --rm -p 8080:8080 polebench
```

Or with Compose:

```bash
docker compose up --build
```

`docker run -p 8080:8080` is opened at http://localhost:8080. Compose publishes the same container on http://localhost:8088. An older Compose container can still be bound to port 8080 and keep showing the previous build. Hashed files under `/assets/` are cached for a year. `index.html`, `sw.js`, files matching `workbox-*.js`, and `manifest.webmanifest` are sent with `Cache-Control: no-cache, no-store, must-revalidate` so a new deploy can be installed. Unknown paths fall back to `index.html`.

Compose names the image `polebench:local`. `docker compose up` without `--build` keeps a previously built image. After pulling new source, run `docker compose up --build`. If a rebuild still serves the old site, run `docker compose build --no-cache` and `docker compose up -d --force-recreate`.

The installed service worker can keep showing the previous app after a rebuild. The first reload may still be the old bundle while the new worker installs. Reload again. If the page still looks unchanged, clear site data for that origin or unregister the service worker. When an update is found, the app shows **Update available. Reload to use the new PoleBench.** and reloads onto the new bundle. The redrawn hooks are on the result drawing and at `/?gallery=1`. The still-water Presentation view is on the result screen, below Drawing.

The Vite dev server, with the source bind-mounted:

```bash
docker compose --profile dev up dev
```

That listens on http://localhost:5173 and starts Vite with `--host`, so the server is reachable from outside the container. A named volume holds the container's `node_modules`.

PWA install and the service worker need a secure context: HTTPS, or `localhost` / `127.0.0.1`. Opening the app from another device by LAN address over plain HTTP will not register the service worker.

The builder keeps the rig in progress on the device. Named rigs can be saved, listed, opened, renamed, duplicated, saved as a second copy, and deleted with confirmation. A rig can be shared as a still image, or as a read-only link with the payload in the URL hash (`#/r/2.…`). Version-1 links still open. Viewers need no account. A damaged or newer-schema link shows an error and no partial rig. If a link would pass 1,800 characters, the app offers the image instead. The result screen includes a still-water presentation: the float lies on the water, the bulk swings down and cocks the float when that line pulls taut, then dips and settles. Droppers and the unshotted hooklength keep falling after the float has cocked, so the line does not go vertical as one piece. The settled height follows the shot on that rig. A change of pattern or shot position replays the fall. The animation is part of the app bundle, so it works offline after the first load. There are no accounts, sync, or species starter rigs in this step.

Olivette sizes run from 0.2 g to 12 g. When a pattern needs an olivette, the app picks the largest library step under the budget unless the angler types a marking in that range.

## Engine API

Import from `src/engine/index.ts`.

- `createRig(draft)` builds a rig record. Lengths are millimetres. Weights are grams.
- `validateRig(rig)` rejects a rig outside the decided limits and names the field. A hooklength that is not finer than the mainline is a warning, and the rig is still allowed.
- `suggest(rig, options?)` places shot only for the pattern on the rig. It returns the shot list, allowance, budget, shot total, remainder, buoyancy state, and flags.
- `applySuggestion(rig, suggestion)` copies a successful suggestion onto the rig.
- `checkBuoyancy(shot, capacityG, allowanceG)` returns cocked, sitting high, or sitting low. The cocked band is ±0.01 g, inclusive.
- Adjustments: `addShot`, `removeShot`, `moveShot`, `changeShotSize`, `changeHooklength`, `changeDepth`, `changeCapacity`, `changeMainlineDiameter`, `restoreSuggestedPlacement`. Each returns a new rig and a fresh buoyancy check. Shot positions are measured from the hook, so changing hooklength length leaves those positions where they are. Drawing moves use `constrainShotPosition` to snap, clamp to the line, and stop a shot passing its neighbours. Schema version 2 stores `suggestedShot` and `manualOverride`. `migrateRig` reads version-1 saves and links.
- `resolveCapacity({ capacityG, rating })` converts a decided 4×-style rating to its single gram figure. A rating that is not in the table is not converted.
- `scoreValidationCsv(text)` reads a validation CSV in the template format and scores match, near match, or miss.
- Unit helpers: `feetInchesToMm`, `inchesToMm`, `mmToFeetInches`, `mmToMetres`, `depthBand`.

### Suggestion inputs

The angler picks the pattern: `bulk-plus-droppers`, `bulk-only`, `strung`, `olivette`, or `locking-shot`.

- Bulk plus droppers needs `patternOptions.dropperCount` of at least 1.
- Strung uses `patternOptions.strungGapMm`. If that is absent, the gap is 2 in. The lowest shot sits 4 in above the hook.
- Olivette and locking shot need `patternOptions.droppersBelowOlivette` when budget remains after the olivette. Droppers also need a dropper count.

The default line-and-hook allowance is 0.02 g. Pass `allowanceG` to `suggest` to use another fixed value.

Olivette sizes run from 0.2 g to 12 g. Suggest uses the approved library steps (`OLIVETTE_STEPS_G`) unless `olivetteStepsG` is passed. An empty `olivetteStepsG` list fails with `olivette-steps-unavailable`. The app passes a typed marking as a one-step list when the angler overrides the library pick.

On a deep rig, from 0.8 g, a bulk-plus-droppers or bulk-only suggestion places the bulk as an olivette when that bulk would use shot larger than No. 8. The pattern name stays the pattern the angler picked.

### Scoring

A match is the same pattern and a total shot weight within one chart size step. A near match is the same pattern and a total within two size steps. Position is not part of the verdict. Illustrative and spare rows do not count toward the 80% pass mark.

The validation template has no dropper-count column. For a bulk-and-droppers row, the harness infers the dropper count from the recorded groups below the top group.

## Tests

```bash
npm test
npm run typecheck
```

`npm test` runs Vitest once, including the engine tests and the builder store tests. The fixture `fixtures/validation-set-template.csv` holds the three illustrative rows from the validation-set template. Real counting rows will be added later.

## Layout

- `src/engine/` rig model, placement rules, adjustments, and validation scoring
- `src/app/` Svelte PWA, builder screens, IndexedDB persistence
- `tests/` engine tests and builder store tests
- `fixtures/` validation CSV fixture
- `public/` manifest, PoleBench mark, and PWA icons
