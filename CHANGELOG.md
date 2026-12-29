# Changelog

## 0.7.0

- The map is now Google's
- Radar on the trip map, with a loop of the last hour
- With your own Google key: Google place search, traffic delay, and Google details on places in Explore
- A saved trip with a Google-found place asks to **Refresh route** after 30 days
- Signed with a new private key, so this one needs a backup, an uninstall and a restore

- Forecasts use NOAA's higher-resolution NBM and RRFS models in the US
- Official alerts take fewer requests, and show their headline, area and start time
- Freeze and frost notices no longer raise the road risk

## 0.6.0

- Settings is now in the bottom menu
- With stops, the swap button reorders them; Reverse the whole trip moved to the Stops screen
- Removed the collapse arrow on the trip card; tap the map instead
- First-run setup: highlights, vehicle, gas stops, memberships and driving habits, with Replay setup in Settings
- Daily driving limit suggests nights on the road; day or night preference changes the suggested departure
- Trip summary shows estimated gas (or charging) stops and fuel cost

## 0.5.7

- Departure slider colored by risk, with a suggested best time between 5 AM and 8 PM
- Panels are easier to grab: a taller bar, and the header drags too

## 0.5.6

- Holding the map opens a panel you can slide down, with search results drawn on the map
- **Check rates** and **Add stop** for a held spot or a place found around it
- **Choose on map** in every place search

## 0.5.5

First public release of Road Trip, an Android app that colors your route by the weather you'll meet when you get there.

![Route colored by forecast risk](./docs/screenshots/01-route-risk-map.png)
*Each stretch is colored for the time you'd be there.*

### Features
- Forecast risk, weather delays and official US alerts along the route
- Departure day and time, stops, alternate routes, saved and shared trips

![Departure picker](./docs/screenshots/02-departure.png)
*Change when you leave and the forecast follows.*

- Search for street addresses, places and towns in the US and Canada
- Hold the map to add a stop or search around a spot
- Explore: gas, hotels, food, sights, rest areas and scenic detours
- Potty Break, with break planning for kids

![Gas stations along the route](./docs/screenshots/04-explore-fuel.png)
*Places are listed by when you'll pass them.*

### Fixes and improvements
Since the 0.4.3 test build:
- Bottom panels drag to any height
- Search shows towns as you type, finds "Black Hawk, SD" again, and keeps recent places
- **Check rates** fills in the search for Hilton, Marriott and IHG
- The version number shows in Settings

![Conditions in driving order](./docs/screenshots/03-along-the-way.png)
*Hazards in driving order.*

### Known limitations
- No road closures or 511 reports. Check before you go
- No departure slider or best time to leave yet
- Dragging, holding the map and the newest search have only been tested in a browser, not on a phone
- Food, sights, the hotel links and address suggestions have had little or no testing against the live services
- Alerts don't cover Canada, and one leg can't pass about 930 straight-line miles
- Android only, signed with a public debug key

Screenshots are from the browser preview with made-up weather.

## Earlier test builds
- **0.5.0 to 0.5.4:** Food and Sights, scenic detours, kids' breaks, filled hotel searches, street address search
- **0.4.0 to 0.4.3:** Explore tab, map dots, use my location, one Settings menu
