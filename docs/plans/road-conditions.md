# Plan: road conditions from state DOTs

Draft, December 27, 2026. Not approved, nothing built. Facts come from web search summaries: the official pages couldn't be opened from the session that wrote this, so check each before building.

## Goal
Show what the states your route crosses say about the road: closures, ice and snow, crashes, work zones. In driving order, with when you'd get there.

## What each state seems to offer
| State | Live data | Key |
|---|---|---|
| Utah | Road conditions and events from [UDOT's developer API](https://www.udottraffic.utah.gov/developers/doc), 10 calls a minute | Free, after signing up |
| Idaho | [511 Idaho API](https://511.idaho.gov/developers/doc) | Free, after signing up |
| Nevada, Arizona | 511 developer APIs, apparently the same system as Utah and Idaho | Free, after signing up |
| Colorado | [COtrip API](https://maps.cotrip.org/help/section/for-developers.html) | Free, from CDOT |
| Wyoming | No public feed found. WYDOT [shares data with navigation companies](https://capcity.news/latest-news/2024/04/11/wydot-partners-with-google-to-widen-access-to-road-closure-data/) | Ask wyoroad@dot.state.wy.us |
| Other states | Not researched | |

The [US DOT work zone registry](https://data.transportation.gov/Roadways-and-Bridges/Work-Zone-Data-Exchange-WZDx-Feed-Registry/69qe-yiui) lists more feeds, some without keys, but only for construction.

## Recommended: three steps
1. **Links for every state (small, no keys).** A "Road conditions" button on the Trip screen lists the states your route crosses, in order, with when you'd enter each, its official 511 site and phone number. Works everywhere, Wyoming included. The app already knows which state each point is in.
2. **Live data for a few states.** Closures and conditions along the route, shown like weather alerts. Start with Utah and Colorado. One reader may cover Utah, Idaho, Nevada and Arizona.
3. **Wyoming and others.** Email WYDOT about access. Add states as your trips need them.

## Decisions for you
- **Keys.** Step 2 means you sign up with each state and paste each key into Settings, as with TomTom. A key built into the app could be pulled out of the file by anyone who has it. The other way is a small server of our own that holds the keys, which the app has avoided so far.
- **Which states you actually drive.** That sets the order of step 2.

## Before building step 2
Read each state's terms (showing the data in an app, credit line, limits), and try each feed once with a real key. `api` hosts need adding to the cloud environment.
