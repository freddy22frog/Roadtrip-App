# Handoff: Road Trip 0.7.0

Written December 27, 2026. Read this first, then only the files you need. Update it when you finish a version.

## Where things stand
**0.7.0** (December 29, 2026) moves the phone map to Google's (`react-native-maps`; dots are clustered in `components/clusters.ts`, markers go through `Stamp.tsx`), adds live radar with a one-hour loop (`RadarBar.tsx`), and, with a Google key in Settings, Google place search, traffic delay and **Google details** on Explore places (`services/google.ts`). Signed with the new private key. **Nothing Google has been seen working on a real phone**: check the map and its night colors, dots and weather labels, panels and the Google logo, radar, and both key features.

Still to build:
- Radar v2: HRRR forecast scrubbing with a "you'd be here" dot.
- Google details in the held-spot panel.

**0.6.0** adds first-run setup (`app/onboarding.tsx`, `services/firstRun.ts`, choices in `explore.tsx`), a daily driving limit (`domain/overnight.ts`), day or night departure suggestions, a fuel estimate, and Settings as a fourth tab. Browser checks treat setup as done unless they open with `first: true`. Not tried on a phone.

Android weather and road trip app, built with Expo SDK 58, React Native 0.88 and TypeScript. No server of its own: the phone calls free public services. The owner tested **0.4.3** on the phone and said it seemed to work fine. **0.5.x is in progress**: Food, Sights, scenic detours and kids' breaks are built. iOS is postponed.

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

## 0.5.3: kids' breaks
"Kids aboard" in the Potty Break sheet (`src/domain/breaks.ts`, saved as `choices.kids`). Planned breaks are stops with `kids: true`, so a new plan replaces only them; your stops with a stay restart the clock. Arrival times in the plan don't count the earlier breaks. 0.5.x as approved is now complete, pending the owner's phone test.

## 0.5.4: street addresses
Search moved from Open-Meteo's town geocoder to Photon, with the US Census for house numbers and `towns.json` without signal (see the README). Time zones come from Open-Meteo when a result is picked, else an estimate by state (`src/domain/zones.ts`). On December 27, 2026 the Census lookup and the time zone call worked for real; Photon reset the connection from the cloud, so its answers have only been mocked. Settings > Connection tests checks both on the phone. Also, addresses can now be in saved and shared trips.

Forecasts ask Open-Meteo for NOAA NBM and RRFS plus its default model. Each point then counts as 3 calls (600 a minute, 10,000 a day), so `services/weather.ts` drops to the default model past 450 a minute. Adding fields or 15-minute data raises that cost. Alerts ask `api.weather.gov` for the states on the way first, then only the points in states with a road alert. Not tried on a phone. `tools/checks/depart.js` fails two checks late in the evening (seen December 29, 2026, with and without this change).

## 0.5.5: search, drag bar, holding the map
The owner found 0.5.4's search clunky next to Google Maps, and it had lost small towns: the town geocoder is back beside Photon. Holding the map opens `SpotSheet.tsx`, whose searches go through the same one-at-a-time Overpass queue. Not tried on a phone: dragging, holding, and how the map frames under a tall panel.

## 0.5.6: held spot and choosing on the map
`SpotPanel.tsx` (`useSpot`) replaces the sheet: a second drag panel whose results go to `TripMap` as `marks`, `pin` and `frame`. `PickMap.tsx` (and `.web.tsx`) sits inside `PlacePicker`. Not tried on a phone: the map inside the search window, dot taps and framing.

## 0.5.7: departure slider, getting ready to be public
`DepartPicker` rates every half hour of the chosen day with `option.leaving` (`domain/departure.ts`); forecasts now cover at least 5 days. Waiting on the owner before the repo goes public: the license (`LICENSE` is still Expo's), a private signing key, and whether this file and `docs/plans` stay. Rest areas: the federal NTAD truck parking layer on geo.dot.gov is the candidate, not yet read.

## Decisions already made
- **Hybrid with Google** (December 29, 2026, replaces "free services only, no payment card"). The phone map is Google's. Google search, place details and traffic are added as extras. Valhalla routes, Open-Meteo forecasts and NWS alerts stay, so saved and shared trips keep working.
  - Owner's choice for saved trips: a Google-found place keeps its ID, and its position for 30 days (`domain/googlePlaces.ts`); then **Refresh route** looks it up again. Its name is what was typed plus the town, never Google's.
  - Google content is never shown on a non-Google map (so not on the browser preview with real data) and is not stored beyond Google's limits.
  - **Other users only get the map**: its key (Android map key: Maps SDK only, this package and signing key) is built in from `GOOGLE_MAPS_ANDROID_KEY`. Search, details and traffic need a services key typed into Settings (the Google key field), restricted to Places API (New) and Routes API. Without it the free services do those jobs. **Never build the services key into the app.** REST calls send `X-Android-Package` and `X-Android-Cert`.
  - Daily caps: Autocomplete 300, each other Places request type 30, Routes 30, matrix elements 30. Debounce, use session tokens, ask for the fewest fields. No Google Weather or Geolocation.
  - Radar will use Iowa Environmental Mesonet tiles (public domain, no key, hosts already allowed), not Google's. v1: live radar with a one-hour loop. v2: HRRR forecast scrubbing with a "you'd be here" dot. It gets its own time bar on the map. Never show stale or missing radar as current.
- Releases are signed with a private key (see Building the app). Google sign-in and sync wait for v2.
- Defaults: regular fuel, 2 adults, no preset brands or hotel chains. Location is asked for only when a button needs it.
- Navigation is handed to Google Maps or Waze.
- Settings that rarely change go in the Settings menu. Keep screens uncluttered and the map large.
- On screen it's "Rest Areas" and "Potty Break", with capitals.
- Keep the app clean and easy to find your way around. Bottom panels are dragged by the bar on their top edge (`Panel.tsx`, snap rules in `domain/panel.ts`), not sized with buttons.
- The version number shows at the bottom of Settings.
- Say what isn't known: "not listed", never "no", "closed" or zero.
- Later: **M4** departure sliders, best time to leave and traffic. **M5** offline maps, PDF and 511 links. **v2** sign-in, elevation, forecast radar and live hotel rates.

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

Use `fresh` after changing the version, `app.json` or a package. The build needs `GOOGLE_MAPS_ANDROID_KEY` in the environment, and the private signing key and a file holding only its password at `~/.roadtrip-signing/roadtrip-release.keystore` and `~/.roadtrip-signing/pass` (the owner attaches them; never commit or print them). The signature it prints must start with `29eefbac`. APKs up to 0.6.0 used the public debug key (`fac61745`), so the first new one needs a backup, an uninstall and a restore.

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
- **A release build can close on opening when the tests pass.** The shrinker removed a class that `react-native-maps` needs (`tools/android/keep.js`). After adding a native library, install the APK on the emulator and open it before sending it.
- **`android/` is generated.** Never edit it. Its generator also rewrites part of `AGENTS.md`, which `build.sh` undoes.
- **Two map files:** `TripMap.tsx` is the real one and `TripMap.web.tsx` is only for browser checks. Change both. A style that works in the browser can still be invalid on Android: zoom steps, for example, must be the outermost part of an expression.
- **Map movement:** the map reframes the route only when `view` or the route changes, and leaves it alone after the user moves it. Passing a new array on every redraw used to make it jump.
- **Expo and React Native are newer than most training data.** Search the docs with `npx @expo/agent-cli docs:search` before using an unfamiliar API.

## Cloud setup
Use the **Roadtrip-App** environment. It already allows the hosts the app needs: Open-Meteo, Photon (`photon.komoot.io`), the Census Geocoder (`geocoding.geo.census.gov`), Valhalla, OpenFreeMap, both Overpass servers, the National Weather Service and `dl.google.com`.
