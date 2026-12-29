# Road Trip

An Android app that colors your route by the weather you'll meet **at the time you get there**.

[Screenshots](docs/screenshots) · [Changelog](CHANGELOG.md) · [Privacy](PRIVACY.md)

| ![Route colored by forecast risk](./docs/screenshots/01-route-risk-map.png) | ![Departure day and time picker](./docs/screenshots/02-departure.png) | ![Conditions listed in driving order](./docs/screenshots/03-along-the-way.png) |
|:---:|:---:|:---:|
| **Risk map**<br>Each stretch colored for when you'd be there | **Departure**<br>Change when you leave | **Along the way**<br>Hazards and delays in driving order |

| ![Gas stations along the route](./docs/screenshots/04-explore-fuel.png) | ![Hotels in a town on the route](./docs/screenshots/05-explore-stay.png) |
|:---:|:---:|
| **Fuel**<br>Stations by where you'll pass them | **Stay**<br>Hotels, with links to check rates |

<sub>Screenshots are from the browser preview with made-up weather. Version 0.6.0.</sub>

| ![First-run setup](./docs/screenshots/06-setup.png) | ![Settings](./docs/screenshots/07-settings.png) |
|:---:|:---:|
| **First-run setup**<br>Vehicle, stops and driving habits | **Settings**<br>Change any of it later |

## Features
- **First-run setup:** vehicle, memberships, favorite stops and driving habits, which you can skip or replay
- **Daily driving limit:** suggests nights on the road
- **Weather by arrival time:** risk colors, delays and official US weather alerts for each part of the route
- **Fuel estimate:** gas stops and cost for the trip
- **Best time to leave:** drag a slider colored by risk, or take the suggested time
- **Trip planning:** addresses, places or towns in the US and Canada, alternate routes, stops, and saved trips that open without signal
- **Explore:** gas, hotels, food, sights, rest areas and scenic detours along the way
- **On the road:** Potty Break finds the next restrooms, and Kids aboard plans breaks
- **Hold the map** to add a stop, check rates or search around a spot, with results on the map
- **Choose on map** when picking a start, destination or stop
- **Radar** on the trip map, live with a one-hour loop
- **With your own Google key**: Google place search, traffic delay and place details
- **Send to Maps/Waze** for turn-by-turn directions, which choose their own roads
- **Share and back up** trips as files

Gas prices are area averages, and need a free US Energy Information Administration key. No free service gives each station's price, so **Live price** opens a map search. Hotel rates are checked on the booking sites.

## Tech stack
Expo SDK 58, React Native 0.88, Expo Router, TypeScript and Google Maps (MapLibre in the browser preview). No server of its own: the phone calls public services directly.

| For | Service | Key |
|---|---|---|
| Forecast | [Open-Meteo](https://open-meteo.com) (free for non-commercial use, CC BY 4.0), using NOAA NBM and RRFS in the US | none |
| Official alerts | US National Weather Service | none |
| Radar, last hour | [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu) NEXRAD tiles | none |
| Routes | Valhalla server run by FOSSGIS | none |
| Map | Google Maps on the phone, [OpenFreeMap](https://openfreemap.org) in the browser preview | built-in map key |
| Search | Open-Meteo, [Photon](https://photon.komoot.io), US Census Geocoder | none |
| Places | OpenStreetMap through Overpass | none |
| Town list | [GeoNames](https://www.geonames.org), CC BY 4.0 | built in |
| Traffic delay, place details, gas prices (optional) | Google (Places, Routes), TomTom, EIA, HERE | your own |

## Not built yet
Road conditions and closures (511), offline map background, PDF, Google sign-in and sync, forecast radar, live hotel rates, and iOS. Alerts don't cover Canada. The free route server allows about 930 straight-line miles per leg, so longer trips need a stop.

## Install
There is no ready-made download yet. To try it, build it yourself.

## Build on Windows
1. Install Node 22, JDK 17 and Android Studio (with an Android SDK).
2. Set `ANDROID_HOME` to `%LOCALAPPDATA%\Android\Sdk`.
3. Turn on USB debugging on the phone and plug it in.
4. Set `GOOGLE_MAPS_ANDROID_KEY` to your own Maps SDK for Android key.
5. In this folder run `npm install`, then `npx expo run:android --variant release`.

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
- `src/app`: screens, with the four tabs in `(tabs)`; `src/components`: shared pieces. `TripMap.web.tsx` is only for the browser preview

Trip and backup files are plain JSON, read and checked in `src/domain/share.ts`. Android opens them through `src/app/+native-intent.ts`.

Service keys are typed into the app and kept in the phone's encrypted storage. The map key comes from the build machine's environment. Never put either in this folder.

## Signing
Release APKs from `tools/android/build.sh` are signed with a private key kept outside this folder (`tools/android/signing.js`, paths in `tools/android/env.sh`). Without it, a build by hand falls back to the template's public debug key, and Google's map stays blank unless your map key allows that signature. Changing keys means uninstalling the old app first, so save a backup file before switching.

## Design
`docs/mockups` holds the approved screen mockups. They use sample data and open in any browser.

## License
[PolyForm Noncommercial 1.0.0](LICENSE): you can use, change and share this app for noncommercial purposes. For commercial use, ask me first.

Parts from Expo's project template stay under [MIT](LICENSE-EXPO). Other libraries and data services have their own terms.
