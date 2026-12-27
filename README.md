# Road Trip

Android app that colors a route by the weather forecast at the time you'd reach each part. This is version 0.5.5.

## Works now
- Route between addresses, named places or towns in the US and Canada, with alternates, on a real map
- **Address search:** suggestions as you type, and your last five picks. A finished US address is also looked up with the US Census for a house number the map doesn't have. Without signal, towns built into the app are offered instead
- **Hold the map:** add a stop on that spot, or search around it for gas, food, hotels, restrooms or sights
- Stops with a time at each, reordering, and suggested stops for long trips
- Risk colors, weather and trip time for when you'd reach each part, including official US weather alerts
- Saved trips that reopen with their last route and forecast when there's no signal
- Vehicles with fuel use, range, optional cost and earlier wind warnings
- **Share road trip:** sends one trip as a file, with its route, vehicle and latest forecast. The other phone needs this app. Tapping the file, or **My trips > Open a shared trip**, shows a preview first
- **Settings > Backup and restore:** a file with all trips and vehicles, saved to a folder or sent to an app. Restoring adds trips and never deletes any
- **Send to Maps/Waze:** opens the whole trip in Google Maps, or the next stop in Waze. Those apps do the turn-by-turn directions and choose their own roads
- **Explore tab:** gas by exit, hotels near towns you'd reach, places to eat, sights, rest areas and the next restrooms, each with your arrival time and the forecast then. Any of them can be added as a stop. Tapping a dot on the map shows what it is, with buttons to add it or get directions
- **More map:** the trip card folds to one line once there's a route, and the bottom panel on each tab drags all the way up or down by the bar on its top edge (tap the bar for the next preset size)
- Average fuel prices by area from the US Energy Information Administration, with a free key. No free service gives each station's own price, so **Live price** opens a map search
- **Check rates:** opens Airbnb, Vrbo, Google Hotels or the hotel's site with the town, and dates and guests where the site accepts them
- **Settings:** default vehicle, gas brands and memberships, travelers, day/night display, service keys, backup, risk colors, data sources, connection tests and the app version


**Kids aboard** (in the Potty Break sheet): plans 15 minute breaks so no drive is longer than 60, 90 or 120 minutes, at gas stations first, and says where no restroom is listed.

**Scenic detours** (Explore > Detours): well-known byways near your route, compared with the main road for time, miles and weather risk, then added or removed with one tap. High roads that usually close in winter are marked. The list is short and built in, mostly western states.
## Not in this version
Google sign-in and sync (planned for v2), the departure chart, offline map background, PDF and 511. The free route server allows about 930 straight-line miles per leg, so longer trips need a stop. Alerts don't cover Canada. Shared trips are copies, so send the file again after changes.

## Build on Windows
1. Install Node 22, JDK 17 and Android Studio (with an Android SDK).
2. Set `ANDROID_HOME` to `%LOCALAPPDATA%\Android\Sdk`.
3. Turn on USB debugging on the phone and plug it in.
4. In this folder run `npm install`, then `npx expo run:android --variant release`.

Expo Go won't run this app, because the map is a native module. Keep the folder path short (for example `C:\dev\roadtrip`), since long paths can break Windows builds.

## Commands
| Command | What it does |
|---|---|
| `npm test` | Logic and service tests, no network |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run web` | Browser preview of the screens |
| `node scripts/build-towns.mjs` | Rebuild the town list |

## Address search
`src/services/places.ts` asks Open-Meteo for town names and ZIP codes (it knows small places the built-in list lacks), [Photon](https://photon.komoot.io) for addresses and named places, the [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/) for exact US addresses, and Open-Meteo again for the chosen place's time zone. No keys. Photon's public server is a demo for light use with no guarantees; don't point anything heavy at it. Don't use public Nominatim for suggestions: its policy forbids it. To add a keyed service, write another `Geocoder` there. Census positions are estimated along the street, so they can be a little off.

## Map places
Explore reads OpenStreetMap through two free public Overpass servers (`src/services/overpass.ts`). It sends one search at a time for about 75 miles of road, waits as long as a server asks, and keeps results on the phone. A server that runs out of time answers normally with an empty list and a `remark`, which counts as not searched. Missing details are shown as "not listed", never as "no".

Location is asked for only when someone taps the location button in Explore, **Potty Break** or **Use my location**, and only while the app is open. Use my location keeps the spot as that trip's start, so it's also in a shared trip file. The other two save nothing.

Starting a new session? Read [docs/HANDOFF.md](docs/HANDOFF.md) first. Browser checks and Android build scripts are in `tools`.

## Layout
- `src/domain`: risk, weather, timing and geography, with no app or network code
- `src/services`: one file per outside service
- `src/trip.tsx`: the current trip, saved trips and vehicles
- `src/explore.tsx`: searches and choices for the Explore tab
- `src/app`: screens, with the three tabs in `(tabs)`; `src/components`: shared pieces. `TripMap.web.tsx` is only for the browser preview

Trip and backup files are plain JSON, read and checked in `src/domain/share.ts`. Android opens them through `src/app/+native-intent.ts`.

API keys are typed into the app and kept in the phone's encrypted storage. Never put them in this folder.

## Signing
Test APKs are signed with the public debug key that comes with the project template. Before Google sign-in or a Play Store release, make a private key and keep it outside this folder. Changing keys means uninstalling the old app first, so save a backup file before switching.

## Design
`docs/mockups` holds the approved screen mockups. They use sample data and open in any browser.
