# Handoff: Road Trip 0.5.0

Written December 27, 2026. Read this first, then only the files you need. Update it when you finish a version.

## Where things stand
Android weather and road trip app, built with Expo SDK 58, React Native 0.88 and TypeScript. No server of its own: the phone calls free public services. The owner tested **0.4.3** on the phone and said it seemed to work fine. **0.5.x is in progress**: Food, Sights and scenic detours are built, Kids' breaks are left. iOS is postponed.

The [README](../README.md) lists every feature and the code layout. [AGENTS.md](../AGENTS.md) has the Expo rules.

## Still to check for Food and Sights
- **No real search has succeeded.** On December 27, 2026 one map server asked this cloud to wait about 20 hours and the other reset the connection. The strip widths (food 800 m, sights 8 km) and the tag lists are untested, and `tests/fixtures/overpass-sample-visits.json` is made up. Try one real search, later and only once, before trusting them. If food is too heavy in cities, search by town the way Stay does.
- On the phone: the new map icons, and both lists loading from the live servers.

## 0.5.1 and waiting plans
0.5.1 fills the search in **Check rates** for Hilton, Marriott and IHG. None of those addresses has been opened from here. IHG counts months from 0. Hyatt, Best Western, Choice, Wyndham, Motel 6, Red Roof and Drury still open the home page: ask the owner to copy the address bar after a search on each, and build from that.

Two plans await the owner's answer: [road conditions](plans/road-conditions.md) and [weather and traffic](plans/weather-and-traffic.md).

## 0.5.2: scenic detours
Explore > Detours lists roads from `src/data/byways.json` (14, mostly western) whose ends are within 30 miles of the route. Opening one routes and forecasts the trip both ways. Taking it adds the road's points as stops with `minutes: 0` and a `detour` id; lists show them as one entry, and the Maps link sends them as waypoints.
- Each road was routed once on the route service and its road names checked. Descriptions and the winter-closure flags are from general knowledge, not an official source. Only WY 130 and UT 150 closures were searched.
- Not done: dirt-road or vehicle-size warnings, park fees beyond the note, byways elsewhere in the country, restoring dropped stops when a detour is removed (Undo does, right after adding).

## What's left of 0.5.0
Approved mockup: [04-explore.html](mockups/04-explore.html), with sample data. It's older than the app, so where they differ, follow the app.

| Part | What the owner approved |
|---|---|
| **Kids' breaks** | A "Kids aboard" switch in the Potty Break sheet: "Plan breaks before anyone gets desperate". Longest time between breaks is 60, 90 or 120 min, starting at 90. It adds stops, gas stations first, and says when a stretch has no restroom within the limit. If current stops already cover it, it says so |

Show the owner a short plan and wait for approval before writing code.

**Kids' breaks**
- Restrooms ahead come from `restroomsAhead` in `src/domain/restrooms.ts`. Driving time between two miles is `driveSec` in `src/explore.tsx`.
- The mockup's `plan` function has the approach: from the last break, take the farthest good restroom inside the limit, with a bonus for gas and for a confirmed restroom. Existing stops restart the clock.
- Planned breaks must be told apart from the owner's own stops, so changing the limit replaces only them. A new field on `Stop` must also survive saving, sharing and backup: check `src/domain/share.ts` and `trips.ts`, and that older files still open.
- Put the logic in `src/domain` with unit tests.

## Decisions already made
- **Free services only, no payment card.** So no Google Places, live pump prices, or hotel ratings. Google's terms also don't allow its places on this map.
- Google sign-in, sync and a private signing key wait for v2. File sharing and backup cover it for now.
- Defaults: regular fuel, 2 adults, no preset brands or hotel chains. Location is asked for only when a button needs it.
- Navigation is handed to Google Maps or Waze.
- Settings that rarely change go in the Settings menu. Keep screens uncluttered and the map large.
- On screen it's "Rest Areas" and "Potty Break", with capitals.
- Keep the app clean and easy to find your way around. Panels are made bigger or smaller with the arrows on their top edge (`Grip` in `ui.tsx`), not with buttons floating on the map.
- The version number shows at the bottom of Settings.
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

- They use made-up service answers from `tools/checks/common.js` and `tests/fixtures`, so they never use up the free servers. The place answers there are Denver to Laramie, with fuel, restrooms, exits and hotels. Food and sights are a few made-up places (see above).
- Screenshots are saved as `/tmp/roadtrip-checks/app-*.png`. Look at the ones for screens you changed.
- Old tabs stay in the page behind the current one. If a check finds two buttons with the same name, use `.last()` or an exact name.

### Building the app
Run these in the background. A new cloud session starts without the Android tools.
```bash
tools/android/setup.sh               # about 1 minute, 3 GB
tools/android/build.sh fresh         # about 11 minutes the first time, then under 1
```
A new session may also need Java 17 (`apt-get install -y openjdk-17-jdk-headless`). If Maven Central answers 429 (too many requests), add a Gradle init script in `~/.gradle/init.d` that lists `https://maven-central.storage-download.googleapis.com/maven2/`, Google's copy, first for plugins and libraries.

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
- Just after a start, the app can show an empty trip for a minute while it reads its saved data. Take another screenshot before treating it as a lost trip.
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
