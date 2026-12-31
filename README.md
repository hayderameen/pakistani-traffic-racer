# Pakistan Traffic Racer

A traffic racing game with a chase camera, set on Pakistani roads. Built for the browser first, then packaged for Android.

## Run it

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game at http://localhost:5173. It reloads when you save a file. |
| `npm run phone` | Same, but also reachable from a phone on the same Wi-Fi (open the "Network" address it prints). |
| `npm test` | Checks the driving and traffic rules automatically. |
| `npm run build` | Makes the final optimised version in `dist/`. |
| `npm start` | Runs the finished game and the co-op server together at http://localhost:8080. Run `npm run build` first. |

## Controls

Arrow keys or WASD to drive, Space to brake, H horn, C camera, P pause, R restart, M mute, T tuning panel.
Phones show touch buttons.

## Playing with friends

Press **Play with friends** on the menu and type your name: that opens your party room. Copy the link and send it.
Whoever opens it types a name, picks a car and is in the room with you (up to 12 players).

- **You lead.** You pick the road and traffic and press **Start race**. Everybody who pressed **Ready to go** sets off with you after a 3, 2, 1.
- **Joining later.** While a race is on, the room shows where everybody is. Pick **From the start** or a friend, and **Go** puts you on the road beside them, already driving.
- **Coming back.** Open the game again and you are back in your room, for up to an hour (`keepSessionMinutes`). If you are away, somebody else leads until you return.
- **Ending it.** **Close session** ends it for everybody. Then the normal menu is back.

Each player has a colour, shown on the line at the top, on the map at the bottom and in the list on the left.

You see each other's real cars on the road, with their own paint, number plate and name above them. The list on the left shows
who leads; on a small screen it keeps to the leader and the players nearest you. You hear their engines, horns and crashes from where they are. Players near each other meet the same traffic. Friends' cars push you but never crash you. If you pause, your car
disappears for the others until you are back.

Who can open your link depends on where the game runs:

| You run | The link works for |
|---|---|
| `npm run dev` | Only your own computer. Good for trying it in two tabs. |
| `npm run phone` | Everybody on the same Wi-Fi. |
| `npm start` on a host on the internet | Anybody, anywhere. |

To put it on the internet, use any host that runs Node 22.18 or newer and allows WebSockets. Connect this repository and set:

- Build command: `npm install --include=dev && npm run build`
- Start command: `npm start`

The port comes from the host's `PORT` setting, and `/health` answers "ok" for its checks. Run one copy only: sessions live in its memory, so they end when it restarts.

### How much internet it uses

Measured with real games driving close together, including the overhead of an encrypted connection:

| Players | Each player receives | Each player sends |
|---|---|---|
| 2 | 0.12 Mbit/s | 0.12 Mbit/s |
| 4 | 0.32 Mbit/s | 0.12 Mbit/s |
| 8 | 0.64 Mbit/s, about 290 MB an hour | 0.11 Mbit/s, about 50 MB an hour |
| 12 | 0.84 Mbit/s, about 380 MB an hour | 0.11 Mbit/s, about 50 MB an hour |

A full room of 12 makes the server send about 10 Mbit/s. To use less, lower `updatesPerSecond` or `trafficPerSecond`.

The server (`server/`) only passes messages on. Each vehicle in traffic is run by the game of the nearest player. Limits and marker colours are under `online` in `src/config.ts`.

## Tuning

**Every fine-tuning value is in [`src/config.ts`](src/config.ts).** Press T in the game to try values with sliders.
Slider changes are temporary: put the numbers you like into `config.ts` to keep them.

Paint colours, including your own car's, are in the same file under `looks`.

| If it feels... | Change |
|---|---|
| Steering too twitchy / too slow | that car's `steerResponse` under `cars` |
| Lane changes too slow, or cars run wide in bends | raise `driving.gripScale` (all cars) or that car's `grip` |
| Car feels too heavy or too light | `driving.weight` (all cars) |
| Brakes too weak or too strong | `driving.brakeScale` (all cars) or that car's `braking` |
| Turns too sharp when slow | lower `driving.slowTurnForce`, `driving.maxAngle` |
| Straightens up too slowly or too quickly when you let go | `driving.straighten` (higher = quicker), `driving.wheelReturn` (seconds) |
| Too much or too little lean and nose-dive | `body.leanPerG`, `body.divePerG`; bouncier = lower `body.damping` |
| Camera swings too much or too little in turns | `camera.turnWith`, `camera.turnTime` |
| Hard to judge gaps | raise `camera.height`, `camera.distance` |
| Not fast enough | raise `camera.fov`, `camera.fovAtSpeed`, or lower `camera.height` |
| Too empty / too crowded | `traffic.densityStart`, `traffic.densityMax` |
| Drivers cut in unfairly | raise `traffic.cutInFairness`, `traffic.signalTime` |
| Wheels of other vehicles turn too slowly or flicker | `traffic.wheelSpin` |
| Too easy / hard to get near misses | `scoring.nearMissGap` |

## How the code is organised

- `src/config.ts`: all tuning values.
- `src/sim/`: the rules (driving, traffic, scoring, maps). Knows nothing about graphics.
- `src/render/`: draws what the rules say (road, vehicles, camera).
- `src/ui/`: controls, sound, tuning panel, styling.
- `src/online/`: your side of a co-op session.
- `src/main.ts`: connects everything and runs the game loop.
- `server/`: the Node app for co-op. It also hands out the finished game.

Keeping rules apart from graphics lets us test them automatically, replace models without touching
gameplay, and let friends play together.

## Words you will come across

- **Frame**: one drawn picture. 60 per second looks smooth.
- **Game loop**: read controls, move everything a tiny step, draw, repeat.
- **Mesh / model**: a 3D shape made of triangles. **Texture**: a picture wrapped on it.
- **Draw call**: one instruction to the graphics chip. Fewer is faster.
- **Instancing**: drawing many copies of a model in one draw call. All traffic uses this.
- **Pooling**: reusing the same vehicles instead of creating new ones, so memory stays flat.
- **GLB**: the file format used for 3D models. Ours are in `public/models/`.

## What is not in the public repository

- `models/`: the original downloads (386 MB). Only needed to rebuild a car with `tools/build-cars.mjs`; every link is in `public/models/CREDITS.md`.
- `audiA6.glb`, `audiA6-far.glb` and `bike-far.glb` in `public/models/cars/`: their Sketchfab Standard licence does not allow sharing them as files.
  Without them the game still runs: the Audi borrows the Corolla's body and the CG 125 is a simple hand-made bike.
  To get them, download both from the links in the credits into `models/` and run `node tools/build-cars.mjs audiA6 bike`.

The MIT licence covers the code. The 3D models keep their makers' own licences, listed in `public/models/CREDITS.md`.

## Cars, body roll and rolling over

The cars you can drive (listed under `cars` in `src/config.ts`) are real models, made light enough for a phone (about 1 MB each).
Only the car you picked is kept in memory. Those marked `traffic: true` in `tools/cars.mjs` also drive in traffic, in an even
lighter version, as do the rickshaw, the CG 125 and the painted truck. Which vehicles appear on which road, and how often, is `mix` in `src/config.ts`.

- To change a car's look, edit `tools/cars.mjs`, then run `node tools/build-cars.mjs swift` (any car id, or `truck`).
  It reads your original downloads in `models/` and writes the small versions to `public/models/cars/`.
- Keep the `models/` folder: it is not part of the finished game, but it is needed to rebuild a car.
- The makers must stay named in the game's Credits. Most models are CC BY 4.0, which asks for just that.
- **Before selling the game or adding ads:** the C63, Land Cruiser 300 and Fortuner are licensed for non-commercial use only.
  Replace them or ask their maker first. Details are in `public/models/CREDITS.md`.

Every car has its own block under `cars` in `src/config.ts`: top speed, 0 to 100 time,
braking, handling, body roll, stability and engine sound.

| What you want | What to change |
|---|---|
| One car tips too easily / never tips | that car's `stability` (higher = safer) |
| More or less leaning | that car's `bodyRoll` |
| All cars safer or more dangerous | `rollover.startsAtKmh`, `rollover.fullAtKmh`, `rollover.tipTime`, `rollover.push` |
| Leaning but no rolling over at all | `rollover.enabled` = 0 |
| Different engine note | that car's `engine` block: `grunt` = low chesty growl, `bark` = louder and more open exhaust, `pops` = crackle and `bangs` = big bangs on lift-off and gear changes, `gearbox` = how changes feel, `knock` = diesel clatter, `electric` = hybrid motor |
| A car copes better or worse with potholes | that car's `suspension` |
| Engines louder or quieter overall | `sound.engine` |
| Friends' cars louder or quieter | `sound.friends`, and `earshot` under `online` |

### Real figures used

| Car | Top speed | 0 to 100 | Where it comes from |
|---|---|---|---|
| Suzuki Alto 660 | 140 | 19.2 | [brochure speed](https://www.gari.pk/new-cars/suzuki/alto/vxl-ags/), [PakWheels test](https://www.pakwheels.com/blog/suzuki-alto-660cc-experts-review/) |
| Suzuki Swift 1.2 CVT | 175 | 12.2 | [auto-data](https://www.auto-data.net/en/suzuki-swift-vi-facelift-2020-1.2-dualjet-shvs-83hp-cvt-41205) (European version) |
| Corolla Altis 1.8 CVT | 185 | 9.8 | [Paul Tan](https://paultan.org/research/toyota/corolla/e170/1.8e-2014/) |
| Civic X 1.5 Turbo | 200 | 8.4 | [auto-data](https://www.auto-data.net/en/honda-civic-x-sedan-1.5-vtec-182hp-cvt-turbo-29690) |
| Civic 11 RS 1.5 Turbo | 200 | 8.5 | [Paul Tan](https://paultan.org/research/honda/civic/fe1/rs-2023/); speed from the [2025 RS](https://paultan.org/research/honda/civic/fe-facelift/1.5-rs-turbo-2025/) |
| Mark X 3.0 | 180 (limited) | 7.2 | [Be Forward](https://blog.beforward.jp/car-review/toyota-mark-top-level-cars.html) |
| Sonata 2.5 | 210 | 9.2 | [auto.ru](https://auto.ru/catalog/cars/hyundai/sonata/specifications/razgon-do-100/) |
| Sonata N Line 2.5T | 250 | 6.2 | [CarExpert](https://www.carexpert.com.au/hyundai/sonata/n-line/powertrain-and-performance); top speed from one video only |
| Tucson 2.0 | 181 | 11.1 | [auto-data](https://www.auto-data.net/en/hyundai-tucson-iii-2.0-mpi-153hp-shiftronic-51040) |
| Sportage 2011 2.0 | 182 | 10.6 | [CarExpert](https://www.carexpert.com.au/kia/sportage/2011/si/powertrain-and-performance) |
| Sportage L 2.0 | 180 | 11.7 | [Kia Russia](https://www.kia.ru/models/sportage/options/GYWD202220222J61FDD140/), same engine |
| Sportage L HEV | 220 (your choice) | 8.0 | 0 to 100 from [Ultimate Specs](https://www.ultimatespecs.com/car-specs/Kia/130086/Kia-Sportage-2022-16-T-GDi-Hybrid.html), same hybrid system |
| Haval H6 HEV | 180 (limited) | 7.5 | [Sazgar launch](https://propakistani.pk/2022/11/17/sazgar-engineering-officially-launches-haval-h6-hybrid-in-pakistan/) |
| Haval H6 GT PHEV | 190 (limited) | 4.8 | Haval claims [4.58](https://www.gwmanz.com/au/models/suv/haval-h6gt/), a [test](https://www.namwheels.com/sprint-review-2026-haval-h6-gt-1-5t-phev-ultra-luxury-4wd/) got 5.15 and a limiter near 190 |
| Honda City 1.5 CVT | 190 | 10.8 | [Paul Tan](https://paultan.org/research/honda/city/gm6-facelift/1.5-v-2017/) |
| Mercedes C63 AMG (2008) | 300 (your choice, no limiter) | 4.5 | 0 to 100 from [Paul Tan](https://paultan.org/2007/07/05/w204-mercedes-benz-c63-amg/) |
| Audi A6 3.0 TFSI | 250 (limited) | 5.5 | [auto-data](https://www.auto-data.net/en/audi-a6-limousine-4g-c7-3.0-tfsi-v6-310hp-quattro-s-tronic-18154) |
| Fortuner 2.8 diesel | 180 | 11.3 | [CAR Magazine test](https://www.magzter.com/stories/automotive/CAR-South-Africa/FORTUNE-FAVOURS-THE-BRAVE) |
| Prado 2025 2.4 Turbo | 170 | 10.3 | weakest source: one [owner's timed run](https://www.tiktok.com/@tim.mustafayev/video/7535147399157648696), [declared speed](https://mezha.ua/en/reviews/toyota-land-cruiser-prado-test-drive-the-best-version-of-yourself/) |
| Land Cruiser V8 4.6 | 205 | 8.6 | [carsart](https://carsart.net/ar/cars/toyota/land-cruiser/j200-facelift-2013/4600cc-v8-318hp-automatic) |
| Land Cruiser 300 3.5TT | 210 | 6.7 | [Formacar](https://formacar.com/en/toyota--land-cruiser--36341--article), [test 6.8](https://www.citizen.co.za/wp-content/uploads/2021/10/Road-Test-Toyota-LC-300-ZX.pdf) |

## How chaotic traffic is

Pick Calm, Normal, Busy or Chaos on the menu, or while paused. Each has its own best score.
What each one means is under `trafficLevels` in `src/config.ts`: how full the road is, how often drivers change lanes,
how long they indicate, how much warning they give you, how closely they follow and how much their speeds differ.

## The motorway: Lahore to Islamabad

The real M-2 is about 350 km from toll to toll. In the game it is **20 km: 10 minutes at a steady 120 km/h**.
One game kilometre stands for about 17 real ones. Reaching Islamabad ends the drive with a bonus, and your fastest time is remembered.

The exits, their numbers, the rivers, the service areas and the main bends are in the order Google Maps shows them. On the way:

- **Punjab:** Minar-e-Pakistan and Badshahi Mosque, the Ravi, Faizpur (M-3), Kala Shah Kaku, Degh Nala, the emergency runway where air force jets have landed,
  Sheikhupura's factories, Hiran Minar, rice fields, Sukheki, Pindi Bhattian (M-4), the Chenab, kinnow groves, Bhera, the Jhelum, the railway and Lilla.
- **Salt Range:** the climb, the tight loops, the bridge on tall piers, Kallar Kahar Lake and its services.
- **Potohar:** Balkasar's oil pumps, the Soan, Chakri, Capital Smart City, the Khairi Murat ridge, Islamabad Airport, Islamabad Toll Plaza and Faisal Mosque.

Distances are squeezed, monuments stand much closer to the road than they really do, and interchanges are simplified.
The kinnow groves, Bhera's mosque, the exact spot of the runway and the railway passing *over* the road were not checked against a source.

**Rest areas are checkpoints.** Sukheki, Sial, Bhera, Kallar Kahar and Chakri each follow the layout and look of the real one. Keep left past the sign,
drive under the blue arch and stand still in the yellow bay for a second: you get points and your drive is saved. **Carry on from ...** on the menu
starts again from there, with the same score and time. The save lives in this browser and is cleared when you reach Islamabad.
Shop names are made up. The buildings are in `src/render/m2/restAreas.ts`, the yard you can drive in is in `src/sim/stops.ts`.

| What you want | What to change in `src/config.ts` |
|---|---|
| More or fewer points for stopping, a longer or shorter stop | `m2.stopBonus`, `m2.allStopsBonus`, `m2.stopSeconds` |
| A longer or shorter drive | `m2.lengthKm` |
| Sharper or gentler bends, everywhere on the road | `m2.saltRangeBends` (1 = like the map, 0 = straight; above about 1.2 the land starts to fold) |
| A steeper climb to Kallar Kahar | `m2.saltRangeClimb` |
| Steeper hills elsewhere | `m2.hillRadius` (smaller = steeper) |
| A smoother game on a slow phone | in `graphics`: `reflections`, `shadows`, then `grass` and `trees` |
| Clearer or hazier air | `graphics.haze` |

If the game runs slowly it turns these off by itself, one at a time. Places and their positions are in `src/sim/m2.ts`,
and the buildings are in `src/render/m2/landmarks.ts`.

The Kallar Kahar stretch follows the order of the real bends on the map: tight right-left loops up the hillside, the bridge on tall piers,
then along the lake's east shore, with the town across the water, Takht-e-Babri, the boats, the shrine on the hill and the peacocks.

## GT Road

It runs north from the Jhelum toll plaza through Jhelum, Dina, Sohawa, Gujar Khan, Mandra, Rawat, Rawalpindi, Taxila, Hassan Abdal, Attock,
Nowshera and Peshawar, one town every 1.5 km, then starts again: it has no end. Between towns come petrol pumps, truck dhabas, marriage halls,
brick kilns and some real sights (Rohtas Fort, Rawat Fort, the Margalla Pass obelisk, Taxila's ruins). Towns are in `src/sim/gt.ts`, buildings in
`src/render/gt/landmarks.ts`. Shop and company names are made up.

## The start, crashes and coming back

Every run starts standing still in the queue at a toll plaza. Who is waiting there is random. Cash drivers stop to pay, M-Tag drivers roll through.
A crash does not end the run: you come back as an untouchable car for 3 seconds. **End run** on the pause screen saves your score.
Other game modes can turn this off: `new Game(..., { respawn: false })`.

| What you want | What to change in `src/config.ts` |
|---|---|
| Longer or shorter untouchable time, or crashes that end the run | `tune.respawn` |
| A fuller or emptier queue, slower cash lanes | `tune.toll` |

## Steering in bends and the camera

**How cars drive** (`src/sim/player.ts`): the front tyres turn the nose, the rear tyres follow, and the car goes where it points. Each axle has limited grip;
braking uses some of it up and shifts weight forward. Steering is limited by speed and grip, and stability control catches slides, so keyboard and touch stay easy. Let go and the car carries on where it points, lining up with the road over a second or so; steer back to straighten sooner.
Bends push the car outwards, more the faster you go: slow to about 110 km/h for the tightest one in the Salt Range. The camera swings round with the car.

| What you want | What to change in `src/config.ts` |
|---|---|
| Less or more steering needed in bends | `driving.curvePull` (0 = the car follows the road by itself) |
| A buzz at high speed, for drama | `camera.speedShake` (0 = none) |
| Shake from crashes and potholes | `camera.shake` |
| How much and how softly the camera reacts to gas and brake | `camera.pedalMove`, `camera.pedalEase` |
| Sky and far hills swing round in bends | `graphics.skyTurn` (0 = still) |

## Map, dashboards and odometers

The map (bottom left) shows the road's true shape ahead. Each car has its own dashboard (bottom right), and its total distance is kept
in this browser's database, so it is still there next time. Clearing the browser's site data clears it.

Dashboards are drawn after photos of the real ones, simplified. The standard Sonata is general knowledge, and the two Land Cruisers were only
seen in small pictures. The real Alto has no rev counter, so a small bar in its LCD stands in for one. Fuel and temperature needles are only for show.
Colours, layouts and scales are under `dashboards` in `src/config.ts`; sizes are in `tune.hud`.

## Size and speed

Measured on an Apple M1 (8 GB) at 1637 x 1297: about 11 to 16 ms to draw a frame, so 60 frames a second. Up to 715,000 triangles and about 235 draw calls on the motorway.

| | |
|---|---|
| Whole built game (`npm run build`) | 28 MB |
| Downloaded before you can play | about 6.5 MB, including one car |
| Each further car you look at | 0.8 to 1.5 MB |

## Potholes

GT Road has them, from small ones to craters, some full of water. How each wheel meets a hole is worked out like this (`src/sim/potholes.ts`):

- The springs need time to push a wheel down. Go fast over a small hole and it hardly drops: you glide over. Go slowly and you feel it.
- A crater is long enough for the wheel to fall in at any speed, so there it is worse the faster you go.
- A hit on one side slows you, drags you that way, rocks the body and makes the steering vague for a moment. In an Alto, mid-swerve, that can be enough to roll.
- You can also straddle a hole so that it passes between your wheels.
- About two thirds of drivers look out: they swerve inside their lane, or slow down if they cannot miss it. The rest drive straight in and bounce.

| What you want | What to change in `src/config.ts` |
|---|---|
| More or fewer on a road (or add them to the motorway) | `potholesPerKm` under that road |
| More or fewer in Calm, Normal, Busy, Chaos | `potholes` in `trafficLevels` |
| Size, water, how easily you glide, how hard they hit, how many drivers dodge | `tune.potholes` |

## Number plates

Click **Number plate** on the menu to pick a kind and type your own text (Urdu works too). The choice is remembered.

Everything about them is under `plates` in `src/config.ts`:

| What you want | What to change |
|---|---|
| New kind, or different colours and wording | copy or edit a line in `plateStyles` |
| Longer or shorter text | `maxLetters` |
| Move a plate on one car | that car under `places`: height, distance from the middle, lean |

## Roadmap

1. Driving feel and traffic behaviour (done)
2. Vehicle models, sounds and scenery (done)
3. Garage, coins, upgrades and more modes
4. More roads
5. Android app (Capacitor) and Play Store release
