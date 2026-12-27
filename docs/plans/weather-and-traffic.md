# Plan: better weather and traffic updates

Draft, December 27, 2026. Not approved, nothing built.

## Do you need to sign in to Google?
**No.** Signing in gives the app neither weather nor traffic. Google's traffic data is sold through its Maps Platform, which as far as I know needs a billing account with a payment card (not checked today). That breaks the "free, no card" rule. Google sign-in stays in v2, for syncing trips.

## What the app does now
- **Weather:** Open-Meteo, free for non-commercial use, [about 10,000 calls a day](https://open-meteo.com/). No key.
- **Official alerts:** US National Weather Service. Free, US only.
- **Traffic:** already built. Add a free TomTom key in Settings, "Traffic and gas price keys", and the Trip screen shows the expected delay for your departure time.
- **Gap:** the forecast refreshes when you change the trip or tap to retry. Coming back to the app hours later doesn't refresh it by itself.

## Recommended, in order
1. **Add your TomTom key** (your step, a few minutes). Sign up at developer.tomtom.com.
2. **Refresh by itself.** When you return to the app and the forecast is over 30 minutes old, fetch it again. Show "Updated 8 min ago" with a refresh button.
3. **On the road.** While the app is open during a trip, check weather, alerts and traffic every 15 minutes, and say plainly what changed ("Snow now expected near Rawlins at 4 PM").
4. **Incidents.** Crashes and closures on your route from TomTom, with the same key. Check the free allowance first. This overlaps the road conditions plan and covers states with no feed.
5. **Notifications with the app closed.** Possible on Android with no account, but the phone decides when checks run, and it needs notification permission and more testing. Do it last.

Steps 2 and 3 are the biggest gain for the least work.
