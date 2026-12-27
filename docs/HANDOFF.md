# Handoff: Road Trip, from 0.4.3 to 0.5.0

Written December 27, 2026. Read this first, then only the files you need. Update it when you finish a version.

## Where things stand
Android weather and road trip app, built with Expo SDK 58, React Native 0.88 and TypeScript. No server of its own: the phone calls free public services. **0.4.3 is finished**, on `main` and on the owner's phone. **0.5.0 hasn't been started.** iOS is postponed.

The [README](../README.md) lists every feature and the code layout. [AGENTS.md](../AGENTS.md) has the Expo rules.

## What 0.5.0 is
Four additions to Explore. The approved mockup is [04-explore.html](mockups/04-explore.html), which uses sample data. It's older than the current screens, so where they differ, follow the app.

| Part | What the owner approved |
|---|---|
| **Food** | Places to eat along the route, in driving order, with arrival time and weather there |
| **Sights** | Attractions a little out of the way, same list style |
| **Kids' breaks** | A "Kids aboard" switch in the Potty Break sheet: "Plan breaks before anyone gets desperate". Longest time between breaks is 60, 90 or 120 min, starting at 90. It adds stops, gas stations first, and says when a stretch has no restroom within the limit. If current stops already cover it, it says so |
| **Detours** | Scenic roads that leave the route and rejoin it. Compares time, miles and risk with the main road, then "Take this detour" or "Remove detour". Marks roads that usually close in winter |

**Suggested order: Food and Sights, then Kids' breaks, then Detours.** Each can be tested by itself. Detours carry the most risk, because no data source has been chosen or tested.

### Before writing code
1. Show the owner a short plan and wait for approval. Send a mockup too if a screen changes a lot.
2. Ask how testing 0.4.3 on the phone went. Nobody has confirmed these yet, and Food and Sights depend on the last one:
   - town names, dot icons and numbers on the map
   - "Use my location" with real GPS
   - gas, hotels and rest areas loading from the live map servers

### How to build it
These are suggestions from reading the code, not decisions.

**Food and Sights**
- **Add a new search kind.** Don't add tags to the existing `road` search. Finished searches are saved by kind and count as done for 60 days, so roads already searched would never show food. Extend `SearchKind` and `roadQuery` in `src/services/overpass.ts`, and call `useRoadPlaces` from `src/explore.tsx` only while that tab is open, the way chargers do.
- New `PlaceKind`s also need entries in `LIMIT` (`corridor.ts`), `RANK`, `GENERIC`, `readPlace` and `reach` (`places.ts`), `OFF_LIMIT` (`restrooms.ts`), `STOP_MIN` (`explore.tsx`) and `placeIcon` (`marks.ts`). The type checker finds most of them.
- Exits come only from the `road` search. Pass those along if the new lists are to be grouped by exit.
- Food is dense in cities. Start with a narrow strip around the road and check the size of one real answer before settling on it. Searching by town, as Stay does (`stayQuery`, `useHotels`), is the fallback.
- The mockup used 45 minutes for food and 20 to 60 for sights as stop lengths.
- Fuel, Stay and Rest Areas already fill a 360-wide screen. Five tabs need to scroll sideways or lose their icons.
- New map icons: add the shape to `ICONS` in `src/components/ui.tsx`, then run `node tools/map-icon.js name`.

**Kids' breaks**
- Restrooms ahead come from `restroomsAhead` in `src/domain/restrooms.ts`. Driving time between two miles is `driveSec` in `src/explore.tsx`.
- The mockup's `plan` function has the approach: from the last break, take the farthest good restroom inside the limit, with a bonus for gas and for a confirmed restroom. Existing stops restart the clock.
- Planned breaks must be told apart from the owner's own stops, so changing the limit replaces only them. A new field on `Stop` must also survive saving, sharing and backup: check `src/domain/share.ts` and `trips.ts`, and that older files still open.
- Put the logic in `src/domain` with unit tests.

**Detours**
- Test OpenStreetMap's coverage of scenic roads (`scenic=yes`, byway route relations) first. If it's thin, propose a small built-in list of well-known byways.
- A detour can probably be one or two stops of 0 minutes that pull the route onto the road, using `trip.setStops`. The route service then gives real time, miles and weather.
- With any stop added, other route choices disappear. That's how the app already works.

## Decisions already made
- **Free services only, no payment card.** So no Google Places, live pump prices, or hotel ratings. Google's terms also don't allow its places on this map.
- Google sign-in, sync and a private signing key wait for v2. File sharing and backup cover it for now.
- Defaults: regular fuel, 2 adults, no preset brands or hotel chains. Location is asked for only when a button needs it.
- Navigation is handed to Google Maps or Waze.
- Settings that rarely change go in the Settings menu. Keep screens uncluttered and the map large.
- On screen it's "Rest Areas" and "Potty Break", with capitals.
- Say what isn't known: "not listed", never "no", "closed" or zero.
- Later: **M4** departure sliders, best time to leave and traffic. **M5** offline maps, PDF and 511 links. **v2** sign-in, elevation, radar and live hotel rates.

## Working with the owner
- Push straight to `main`, with no pull request.
- Each version: raise `version` in `app.json`, `package.json` and lines 3 and 9 of `package-lock.json`, and `versionCode` in `app.json`. Don't replace the version text across the whole lock file, because other packages can have the same number.
- Send the APK as a file when the version is done. Never commit APKs or service keys.
- Then list briefly what changed, and what still needs a real phone to check.

## Checking your work
```bash
npm ci
npm test && npm run typecheck && npm run lint
tools/checks/run.sh                  # all browser checks, about 5 minutes. Run it in the background
tools/checks/run.sh explore dots     # only some. NOEXPORT=1 skips rebuilding the web version
```
While building, run only the checks your change touches. Run them all once before a release.

| Check | Covers |
|---|---|
| `app`, `plan`, `edge` | Trip tab, stops, vehicles, saving, failures |
| `explore`, `dots`, `flash` | Fuel, Stay, Rest Areas, Potty Break, tapping dots |
| `fullexp`, `fulltrip` | Folding card and full map. `DARK=1` for night |
| `settings`, `share` | Settings menu, sharing, backup |

- They use made-up service answers from `tools/checks/common.js` and `tests/fixtures`, so they never use up the free servers. The place answers there are Denver to Laramie, with only fuel, restrooms, exits and hotels. Record food and sights once from a real search and save them as a new fixture. The stand-in server treats any search containing `tourism` as hotels, so Sights needs its own case.
- Screenshots are saved as `/tmp/roadtrip-checks/app-*.png`. Look at the ones for screens you changed.
- Old tabs stay in the page behind the current one. If a check finds two buttons with the same name, use `.last()` or an exact name.

### Building the app
Run these in the background. A new cloud session starts without the Android tools.
```bash
tools/android/setup.sh               # about 1 minute, 3 GB
tools/android/build.sh fresh         # about 11 minutes the first time, then under 1
```
Use `fresh` after changing the version, `app.json` or a package. The signature it prints must start with `fac61745`, or the app won't install over the old one.

### Testing on an emulator
Do this once per version, just before sending it. It's slow, since there's no hardware speed-up here.
```bash
tools/android/setup.sh emulator
tools/android/emulator.sh start      # stays running in the background
tools/android/emulator.sh install    # 5 to 10 minutes after a start
tools/android/snap.sh name           # saves /tmp/name.png
tools/android/emulator.sh stop
```
- It can't draw map text or icons, so dots look blank. It has no Google location either. Only a real phone shows those.
- To test an update with saved trips kept, install the previous version's APK first.
- Don't run a build, the emulator and browser checks at the same time.

## Things that cost time before
- **Map place servers (Overpass):** free and shared. Send one search at a time and wait as long as they ask. An earlier session was blocked for hours after testing too much. If you're blocked, wait; don't work around it.
- **`android/` is generated.** Never edit it. Its generator also rewrites part of `AGENTS.md`, which `build.sh` undoes.
- **Two map files:** `TripMap.tsx` is the real one and `TripMap.web.tsx` is only for browser checks. Change both. A style that works in the browser can still be invalid on Android: zoom steps, for example, must be the outermost part of an expression.
- **Map movement:** the map reframes the route only when `view` or the route changes, and leaves it alone after the user moves it. Passing a new array on every redraw used to make it jump.
- **Expo and React Native are newer than most training data.** Search the docs with `npx @expo/agent-cli docs:search` before using an unfamiliar API.

## Cloud setup
Use the **Roadtrip-App** environment. It already allows the hosts the app needs: Open-Meteo, Valhalla, OpenFreeMap, both Overpass servers, the National Weather Service and `dl.google.com`.
