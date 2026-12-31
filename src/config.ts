/**
 * ============================================================
 *  ALL FINE-TUNING VALUES ARE IN THIS FILE
 * ============================================================
 *  Change a number, save, and the running game reloads with it.
 *  Or press T in the game to try values live with sliders, then
 *  copy the ones you like back into here.
 *
 *  Units: distance = metres, time = seconds, "Kmh" = km/h.
 */
export const tune = {
  /** DRIVING: shared by all cars. Each car's own numbers are in `cars` further down. */
  driving: {
    startKmh: 0, // speed when a run begins; 0 = standing in the queue at the toll plaza
    coastDrag: 1.6, // slowing down when no pedal is pressed
    gripScale: 2.25, // 1 = tyres as in real life; higher = the car can turn harder and weave through traffic more easily
    weight: 0.65, // how heavy the car feels: 0.5 = darts about, 1 = normal, 2 = slow to start turning and slow to stop
    brakeScale: 0.8, // strength of every car's brakes; lower = longer stopping distances
    slowTurnForce: 0.09, // how hard it turns when slow, compared with at speed; lower = calmer in parking areas
    fullForceKmh: 92, // from this speed you can use all the grip
    maxAngle: 36, // furthest the nose can point away from the road, in degrees
    sideSpeed: 11, // quickest it can cross the road (m/s) at speed; lower = lane changes at a flatter angle
    wheelReturn: 0.25, // seconds the steering wheel takes to swing back to the middle when you let go; steering the other way is quicker
    straighten: 1.8, // how eagerly the car then lines up with the road; 0 = it keeps going where it points until you steer back
    stability: 5, // electronic stability control: catches the tail when it slides; 0 = off
    brakeTurning: 0.7, // how much cornering grip hard braking uses up; 0 = brake and turn freely
    pedalTime: 0.2, // seconds for a pedal to go all the way down
    curvePull: 0.75, // how much you must steer in bends; 0 = the car follows the road by itself, higher = it runs wide sooner
  },

  /** BODY ROLL AND ROLLING OVER: swerving quickly from side to side makes the body sway more and more */
  rollover: {
    enabled: 1, // 0 = cars lean but can never roll over
    push: 1.6, // how much hard swerving feeds the sway that can roll a car; higher = easier to roll
    startsAtKmh: 70, // below this speed there is no danger at all
    fullAtKmh: 130, // from this speed the danger is at its worst
    swaySpeed: 0.75, // how fast the body rocks (sways per second); swerving in time with it is worst
    swayDamping: 0.14, // how quickly rocking dies away; higher = safer
    tipTime: 0.4, // seconds on two wheels before it goes over
    recoverTime: 0.7, // seconds to settle back if you straighten up in time
    liftDegrees: 28, // how far the car lifts before the point of no return
    looseness: 0.5, // how vague the steering gets when the car is unstable
  },

  /** SUSPENSION: how the body moves on its springs. Each car's `bodyRoll` multiplies these. */
  body: {
    leanPerG: 2.4, // degrees the body leans outwards when cornering at 1 g (x the car's `bodyRoll`)
    calmBelowKmh: 60, // under this speed the lean fades away, so the car stays flat in slow turns
    divePerG: 2.4, // degrees the nose dips under 1 g of braking, or lifts under power
    springs: 1.25, // how quickly the body settles (bounces per second); higher = stiffer
    damping: 0.5, // 0.3 = wallowy, 1 = never overshoots
  },

  /** CAMERA */
  camera: {
    distance: 6.4, // how far behind the car
    height: 2.7, // higher = easier to judge gaps, lower = feels faster
    lookAhead: 16, // aims at a point this far in front of the car
    lookHeight: 1.0,
    fov: 58, // field of view in degrees; wider = more road, feels faster
    fovAtSpeed: 20, // extra field of view added at high speed
    highSpeedKmh: 200, // the speed that counts as "high" for the line above
    turnWith: 0.6, // how much the camera swings round with the car when you steer; 0 = always looks straight up the road
    turnTime: 0.16, // seconds it takes to follow; higher = you see more of the car's side in a turn
    sideFollow: 0.86, // high view only: 1 = locked above the car, 0 = stays mid-road
    sideLag: 9, // high view only: lower = camera trails more when you steer
    shake: 0.8, // shake from crashes, scrapes and potholes; 0 = none
    speedShake: 0, // constant buzz at high speed; 1 = strong
    pedalMove: 0.02, // how far the camera drifts back when you accelerate and closer when you brake; 0 = fixed
    pedalEase: 0.35, // seconds it takes to do so; higher = softer
  },

  /** TRAFFIC: how much there is, and how drivers behave */
  traffic: {
    densityStart: 13, // vehicles per km, per lane, at the start
    densityMax: 24, // ...and once it is at its busiest
    rampKm: 8, // distance over which it gets busier
    speedScale: 1, // speeds up or slows down all traffic
    randomLaneChanges: 0.035, // chance per second, per vehicle
    cutInFairness: 2.2, // seconds of warning a driver leaves you before moving across
    signalTime: 1.1, // how long they indicate before moving
    laneChangeMin: 2, // quickest lane change
    laneChangeMax: 2.8, // slowest lane change
    followTime: 1, // seconds of gap drivers keep to the vehicle in front
    maxBraking: 8, // hardest a driver brakes (m/s²)
    wheelSpin: 15, // fastest you see their wheels turn (radians per second); set much higher, they seem to stand still or roll backwards
    hornRange: 55, // drivers this close in front hear your horn
  },

  /** POTHOLES: which roads have them is `potholesPerKm` under each road further down */
  potholes: {
    amount: 1, // 0 = none anywhere, 2 = twice as many
    smallest: 0.18, // metres from the middle to the edge
    biggest: 1.15,
    patches: 0.4, // chance (0 to 1) that a hole has others around it
    wet: 0.35, // share of the bigger ones that are full of water
    glideDepth: 0.012, // a wheel that falls less than this (metres) hardly notices; higher = easier to glide over
    springPush: 60, // how quickly springs push a wheel down into a hole (m/s²); lower = you glide over bigger ones
    slowdown: 0.07, // speed lost per wheel in a hard hit; 0.07 = 7%
    pull: 1.9, // how hard a hit on one side drags the car that way (m/s)
    sway: 1.7, // how much a hit on one side rocks the body, which can help roll a tippy car
    looseness: 0.55, // how vague the steering goes just after a hit
    shake: 1, // camera shake
    dodgers: 0.65, // share of drivers who look out for potholes; the rest drive straight in
    noticeTime: 2.4, // seconds ahead that a careful driver spots one
    crawlKmh: 38, // speed drivers slow to for a big one they cannot steer round
  },

  /** SCORING AND CRASHES */
  scoring: {
    nearMissGap: 0.9, // metres between the two cars' sides
    nearMissMinKmh: 90, // must be going at least this fast
    nearMissPoints: 100,
    oncomingBonus: 2, // points multiplier for passing oncoming traffic
    comboWindow: 3.5, // seconds to get the next near miss
    maxCombo: 10,
    crashKmh: 28, // hitting something this much slower than you is a crash; less is only a nudge
    sideSwipeSpeedLoss: 0.1, // 0.1 = lose 10% of your speed
  },

  /** AFTER A CRASH: you come back as an untouchable "ghost" for a moment. The run does not end. */
  respawn: {
    enabled: 1, // 0 = a crash ends the run (for a future "one life" mode)
    waitAfterCrash: 1.6, // seconds you watch the crash
    waitAfterRoll: 2.8, // ...and a rollover, which takes longer to come to rest
    untouchable: 3, // seconds nothing can hit you
    kmh: 60, // speed you come back at
    blinksPerSecond: 3, // how quickly your car flickers meanwhile
  },

  /** TOLL PLAZAS */
  toll: {
    queue: 0.7, // how full the queue is at the start; 0 = empty, 1 = packed
    cash: 0.45, // share of drivers who stop to pay cash; the others have an M-Tag
    payMin: 0.8, // seconds a cash driver takes
    payMax: 2.6,
    throughKmh: 24, // how fast traffic rolls through the booths
    islandWidth: 0.6, // metres of kerb between two lanes
  },

  /** MAP AND DASHBOARD on the screen */
  hud: {
    map: 1, // 0 = no map
    mapSize: 250, // pixels
    mapAhead: 520, // metres of road shown in front of you
    dashboard: 1, // 0 = no dashboard
    dashboardSize: 470, // pixels wide at most
  },

  /** SOUND, 0 to 1 */
  sound: { master: 0.5, engine: 0.6, wind: 0.5, horn: 0.4, tyres: 0.8, potholes: 0.9, friends: 0.65 },
};

/** CO-OP ONLINE. The server in server/ reads this too: restart it after a change. */
export const online = {
  /** Marker colours, one per player, so their number is also how many can play together */
  colors: [
    '#ffc917', '#ff4d5e', '#38b6ff', '#5fe36a', '#ff8a1f', '#c07bff',
    '#ff7ad1', '#2fe0cf', '#ffffff', '#5b6cff', '#a8794f', '#c81fc8',
  ],
  updatesPerSecond: 15, // how often your car's position is sent; the movement in between is worked out
  trafficPerSecond: 5, // how often the traffic you share is sent
  smoothing: 0.12, // seconds over which small corrections to a friend's car are hidden; higher = smoother, less exact
  bumps: 1, // friends' cars: 1 = you push each other, 0 = you drive through each other
  nameTags: 1, // names above friends' cars; 0 = none
  carsVisible: 700, // metres away that friends' cars are still drawn
  earshot: 150, // metres away that you still hear friends' cars; how loud they are is `sound.friends` above
  voices: 4, // at most this many friends' cars are heard at once, the nearest first
  countdown: 3, // seconds before everybody starts
  waitForPlayers: 12, // longest wait, in seconds, for somebody whose game is still loading
  nameLetters: 14, // longest name
  keepSeconds: 300, // how long a player's place is kept after they lose the connection or close the game
  keepSessionMinutes: 60, // the same for whoever opened the session; the session itself lasts at least as long
  mostSessions: 500, // at the same time, on one server
};

/**
 * HOW CHAOTIC TRAFFIC IS: the choice on the menu.
 *  Each number multiplies the matching value under `tune.traffic` above, so 1 = as set there.
 *
 *  density      : how much traffic (above 1, a separate oncoming carriageway stays at 1)
 *  laneChanges  : how often drivers change lane for no reason
 *  signalTime   : how long they indicate first; lower = less warning
 *  fairness     : room they leave before cutting in on you
 *  followTime   : gap they keep to the car in front; lower = tailgating
 *  speedSpread  : extra difference between slow and fast drivers; 0.2 = up to 20% either way
 *  potholes     : how many potholes, on roads that have them
 *  noSignal     : share of lane changes (0 to 1) made with almost no indicating
 */
export interface TrafficLevel {
  name: string; about: string;
  density: number; laneChanges: number; signalTime: number; fairness: number; followTime: number; speedSpread: number; noSignal: number; potholes: number;
}
export const trafficLevels = {
  calm: { name: 'Calm', about: 'Open road, patient drivers.', density: 0.6, laneChanges: 0.5, signalTime: 1.3, fairness: 1.3, followTime: 1.4, speedSpread: 0, noSignal: 0, potholes: 0.6 },
  normal: { name: 'Normal', about: 'An ordinary day.', density: 1, laneChanges: 1, signalTime: 1, fairness: 1, followTime: 1, speedSpread: 0, noSignal: 0, potholes: 1 },
  busy: { name: 'Busy', about: 'Rush hour. Less room, less patience.', density: 1.2, laneChanges: 2.5, signalTime: 0.8, fairness: 0.85, followTime: 0.85, speedSpread: 0.08, noSignal: 0.15, potholes: 1.3 },
  chaos: { name: 'Chaos', about: 'Packed. Sudden lane changes, few indicators.', density: 1.45, laneChanges: 6, signalTime: 0.5, fairness: 0.6, followTime: 0.7, speedSpread: 0.2, noSignal: 0.5, potholes: 1.9 },
} satisfies Record<string, TrafficLevel>;
export type TrafficLevelId = keyof typeof trafficLevels;

/** manual = slow change with a clunk, auto = smooth, sport = quick with a crack, dct = instant with a crack, cvt = no gears */
export type Gearbox = 'manual' | 'auto' | 'sport' | 'dct' | 'cvt';

/**
 * YOUR CARS
 *  Top speed and 0 to 100 are the real cars' published or tested figures (sources in README.md).
 *  Everything else is set by feel.
 *
 *  topSpeedKmh   : top speed
 *  zeroTo100     : seconds from 0 to 100 km/h; lower = quicker
 *  reserve       : 1 = runs out of power at top speed; 1.2 = still pulling hard when the electronic limiter stops it
 *  braking       : higher = stops sooner (m/s²)
 *  steerResponse : how quickly the steering follows your input
 *  grip          : how hard it can corner, in g as car magazines measure it; 0.75 = tall SUV, 1 = sports car
 *  bodyRoll      : how much the body leans and dives; 0 = flat, 2 = very soft
 *  stability     : how hard it is to roll over; about 1 = easy to tip, 3 = almost never
 *  suspension    : how well it soaks up potholes; 0.7 = low and small wheels, 1.6 = Land Cruiser
 *
 *  engine: cylinders, idle and redline rpm, gears (1 = CVT automatic, holds its revs),
 *          depth (0 = thin and buzzy, 1 = deep), rough (0 = smooth, 1 = coarse),
 *          gearbox (see Gearbox above), grunt (0 to 1, chesty low growl under power), bangs (0 to 1, loud ones on lift-off and gear changes),
 *          knock (0 to 1, diesel clatter), electric (0 to 1, hybrid: motor whine, engine quieter in town),
 *          bark (0 = quiet family exhaust, 1 = loud open AMG exhaust), pops (0 to 1, crackle when you lift off),
 *          turbo (0 to 1), volume. 8 cylinders burble like a real V8. Changes are heard from the next run.
 */
export const cars = {
  alto: {
    name: 'Suzuki Alto', topSpeedKmh: 140, zeroTo100: 19.2, reserve: 1, braking: 11.5, steerResponse: 10, grip: 0.76, bodyRoll: 1.55, stability: 1, suspension: 0.7,
    engine: { gearbox: 'manual' as Gearbox, cylinders: 3, idle: 950, redline: 7000, gears: 5, depth: 0.1, rough: 0.7, bark: 0.12, pops: 0, grunt: 0.15, bangs: 0, knock: 0.1, electric: 0, turbo: 0, volume: 0.9 },
  },
  swift: {
    name: 'Suzuki Swift', topSpeedKmh: 175, zeroTo100: 12.2, reserve: 1, braking: 13, steerResponse: 11.5, grip: 0.84, bodyRoll: 1.15, stability: 1.15, suspension: 0.85,
    engine: { gearbox: 'manual' as Gearbox, cylinders: 4, idle: 850, redline: 6500, gears: 5, depth: 0.25, rough: 0.35, bark: 0.2, pops: 0, grunt: 0.25, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  corolla: {
    name: 'Toyota Corolla Grande', topSpeedKmh: 185, zeroTo100: 9.8, reserve: 1, braking: 13.5, steerResponse: 9.5, grip: 0.83, bodyRoll: 1.05, stability: 2.1, suspension: 0.95,
    engine: { gearbox: 'cvt' as Gearbox, cylinders: 4, idle: 750, redline: 6400, gears: 1, depth: 0.4, rough: 0.2, bark: 0.2, pops: 0, grunt: 0.3, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  civicX: {
    name: 'Honda Civic X', topSpeedKmh: 200, zeroTo100: 8.4, reserve: 1, braking: 14.5, steerResponse: 11, grip: 0.89, bodyRoll: 0.8, stability: 2.5, suspension: 0.85,
    engine: { gearbox: 'cvt' as Gearbox, cylinders: 4, idle: 800, redline: 6500, gears: 1, depth: 0.45, rough: 0.3, bark: 0.4, pops: 0.1, grunt: 0.4, bangs: 0, knock: 0, electric: 0, turbo: 0.6, volume: 1 },
  },
  civic11: {
    name: 'Honda Civic 11th gen', topSpeedKmh: 200, zeroTo100: 8.5, reserve: 1, braking: 15, steerResponse: 11.5, grip: 0.92, bodyRoll: 0.7, stability: 2.7, suspension: 0.85,
    engine: { gearbox: 'cvt' as Gearbox, cylinders: 4, idle: 780, redline: 6500, gears: 1, depth: 0.5, rough: 0.22, bark: 0.38, pops: 0.1, grunt: 0.4, bangs: 0, knock: 0, electric: 0, turbo: 0.7, volume: 1 },
  },
  markX: {
    name: 'Toyota Mark X 2005', topSpeedKmh: 180, zeroTo100: 7.2, reserve: 1.28, braking: 14, steerResponse: 9.5, grip: 0.87, bodyRoll: 0.95, stability: 2.5, suspension: 0.9,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 6, idle: 700, redline: 6600, gears: 6, depth: 0.7, rough: 0.15, bark: 0.5, pops: 0.1, grunt: 0.55, bangs: 0.1, knock: 0, electric: 0, turbo: 0, volume: 1 },
  },
  sonata: {
    name: 'Hyundai Sonata', topSpeedKmh: 210, zeroTo100: 9.2, reserve: 1, braking: 14.2, steerResponse: 9.5, grip: 0.86, bodyRoll: 0.9, stability: 2.5, suspension: 0.95,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 720, redline: 6300, gears: 8, depth: 0.6, rough: 0.18, bark: 0.22, pops: 0, grunt: 0.35, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  sonataNLine: {
    name: 'Hyundai Sonata N Line', topSpeedKmh: 250, zeroTo100: 6.2, reserve: 1, braking: 16.5, steerResponse: 11, grip: 0.95, bodyRoll: 0.6, stability: 2.9, suspension: 0.8,
    engine: { gearbox: 'dct' as Gearbox, cylinders: 4, idle: 780, redline: 6500, gears: 8, depth: 0.8, rough: 0.45, bark: 0.65, pops: 0.6, grunt: 0.65, bangs: 0.55, knock: 0, electric: 0, turbo: 1, volume: 1.1 },
  },
  tucson: {
    name: 'Hyundai Tucson', topSpeedKmh: 181, zeroTo100: 11.1, reserve: 1, braking: 13, steerResponse: 8.5, grip: 0.8, bodyRoll: 1.3, stability: 1.85, suspension: 1.15,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 720, redline: 6300, gears: 6, depth: 0.55, rough: 0.28, bark: 0.2, pops: 0, grunt: 0.35, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  sportageOld: {
    name: 'Kia Sportage (older)', topSpeedKmh: 182, zeroTo100: 10.6, reserve: 1, braking: 12.6, steerResponse: 8.2, grip: 0.78, bodyRoll: 1.4, stability: 1.75, suspension: 1.1,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 740, redline: 6200, gears: 6, depth: 0.5, rough: 0.4, bark: 0.22, pops: 0, grunt: 0.35, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  sportage: {
    name: 'Kia Sportage L 2.0', topSpeedKmh: 180, zeroTo100: 11.7, reserve: 1.04, braking: 13.8, steerResponse: 9, grip: 0.81, bodyRoll: 1.2, stability: 1.95, suspension: 1.15,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 700, redline: 6300, gears: 6, depth: 0.42, rough: 0.34, bark: 0.2, pops: 0, grunt: 0.35, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  sportageHev: {
    name: 'Kia Sportage L HEV', topSpeedKmh: 220, zeroTo100: 8, reserve: 1.04, braking: 14.4, steerResponse: 9.4, grip: 0.82, bodyRoll: 1.12, stability: 2.05, suspension: 1.15,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 700, redline: 6300, gears: 6, depth: 0.35, rough: 0.12, bark: 0.18, pops: 0, grunt: 0.35, bangs: 0, knock: 0, electric: 0.6, turbo: 0.6, volume: 0.85 },
  },
  havalH6: {
    name: 'Haval H6 HEV', topSpeedKmh: 180, zeroTo100: 7.5, reserve: 1.12, braking: 13.8, steerResponse: 8.8, grip: 0.8, bodyRoll: 1.25, stability: 1.9, suspension: 1.15,
    engine: { gearbox: 'cvt' as Gearbox, cylinders: 4, idle: 720, redline: 6000, gears: 1, depth: 0.65, rough: 0.25, bark: 0.2, pops: 0, grunt: 0.4, bangs: 0, knock: 0, electric: 0.7, turbo: 0.8, volume: 0.95 },
  },
  city: {
    name: 'Honda City', topSpeedKmh: 190, zeroTo100: 10.8, reserve: 1, braking: 13, steerResponse: 10.6, grip: 0.82, bodyRoll: 1.1, stability: 1.6, suspension: 0.85,
    engine: { gearbox: 'cvt' as Gearbox, cylinders: 4, idle: 800, redline: 6600, gears: 1, depth: 0.3, rough: 0.3, bark: 0.2, pops: 0, grunt: 0.25, bangs: 0, knock: 0, electric: 0, turbo: 0, volume: 0.9 },
  },
  c63: {
    name: 'Mercedes C63 AMG', topSpeedKmh: 300, zeroTo100: 4.5, reserve: 1, braking: 17, steerResponse: 11, grip: 1, bodyRoll: 0.6, stability: 2.9, suspension: 0.75,
    engine: { gearbox: 'sport' as Gearbox, cylinders: 8, idle: 700, redline: 7200, gears: 7, depth: 1, rough: 0.55, bark: 1, pops: 1, grunt: 0.75, bangs: 1, knock: 0, electric: 0, turbo: 0, volume: 1.25 },
  },
  audiA6: {
    name: 'Audi A6', topSpeedKmh: 250, zeroTo100: 5.5, reserve: 1.1, braking: 16, steerResponse: 10.5, grip: 0.96, bodyRoll: 0.7, stability: 2.8, suspension: 0.95,
    engine: { gearbox: 'dct' as Gearbox, cylinders: 6, idle: 680, redline: 6500, gears: 7, depth: 0.75, rough: 0.12, bark: 0.45, pops: 0.2, grunt: 0.55, bangs: 0.15, knock: 0, electric: 0, turbo: 0, volume: 0.95 },
  },
  havalGT: {
    name: 'Haval H6 GT', topSpeedKmh: 190, zeroTo100: 4.8, reserve: 1.2, braking: 14.4, steerResponse: 9.4, grip: 0.86, bodyRoll: 1.05, stability: 2.1, suspension: 1.05,
    engine: { gearbox: 'dct' as Gearbox, cylinders: 4, idle: 740, redline: 6200, gears: 4, depth: 0.7, rough: 0.32, bark: 0.35, pops: 0.1, grunt: 0.5, bangs: 0.1, knock: 0, electric: 0.8, turbo: 0.9, volume: 1 },
  },
  fortuner: {
    name: 'Toyota Fortuner', topSpeedKmh: 180, zeroTo100: 11.3, reserve: 1, braking: 12.6, steerResponse: 7.8, grip: 0.73, bodyRoll: 1.5, stability: 1.6, suspension: 1.45,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 700, redline: 4600, gears: 6, depth: 0.85, rough: 0.65, bark: 0.3, pops: 0, grunt: 0.75, bangs: 0, knock: 1, electric: 0, turbo: 0.7, volume: 1 },
  },
  prado: {
    name: 'Toyota Prado 2025', topSpeedKmh: 170, zeroTo100: 10.3, reserve: 1.1, braking: 12.8, steerResponse: 7.8, grip: 0.74, bodyRoll: 1.45, stability: 1.65, suspension: 1.5,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 4, idle: 680, redline: 5600, gears: 8, depth: 0.8, rough: 0.4, bark: 0.3, pops: 0, grunt: 0.55, bangs: 0, knock: 0, electric: 0, turbo: 0.8, volume: 0.95 },
  },
  landCruiser200: {
    name: 'Land Cruiser V8', topSpeedKmh: 205, zeroTo100: 8.6, reserve: 1.02, braking: 12.6, steerResponse: 7.5, grip: 0.74, bodyRoll: 1.5, stability: 1.7, suspension: 1.6,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 8, idle: 620, redline: 5800, gears: 6, depth: 1, rough: 0.35, bark: 0.6, pops: 0.1, grunt: 0.9, bangs: 0.1, knock: 0, electric: 0, turbo: 0, volume: 1.1 },
  },
  landCruiser300: {
    name: 'Land Cruiser 300', topSpeedKmh: 210, zeroTo100: 6.7, reserve: 1.12, braking: 13.6, steerResponse: 8, grip: 0.77, bodyRoll: 1.35, stability: 1.8, suspension: 1.6,
    engine: { gearbox: 'auto' as Gearbox, cylinders: 6, idle: 640, redline: 5900, gears: 10, depth: 0.95, rough: 0.25, bark: 0.45, pops: 0.05, grunt: 0.75, bangs: 0.1, knock: 0, electric: 0, turbo: 0.9, volume: 1.05 },
  },
};

/**
 * EACH KIND OF VEHICLE
 *  minKmh / maxKmh : each driver picks a cruising speed in this range
 *  accel           : how quickly it speeds up (m/s²)
 *  keepLeft        : 0 = uses any lane, 1 = keeps to the slow left lane
 *  yields          : chance (0 to 1) of moving over when you use the horn
 */
export const vehicleTuning = {
  hatchback: { minKmh: 70, maxKmh: 95, accel: 1.8, keepLeft: 0.2, yields: 0.8 },
  sedan: { minKmh: 85, maxKmh: 115, accel: 2.4, keepLeft: 0, yields: 0.7 },
  swift: { minKmh: 75, maxKmh: 110, accel: 2.4, keepLeft: 0.1, yields: 0.65 },
  civic: { minKmh: 95, maxKmh: 130, accel: 3.0, keepLeft: 0, yields: 0.6 },
  suv: { minKmh: 85, maxKmh: 125, accel: 2.5, keepLeft: 0, yields: 0.4 },
  carryVan: { minKmh: 60, maxKmh: 80, accel: 1.5, keepLeft: 0.5, yields: 0.7 },
  wagon: { minKmh: 80, maxKmh: 110, accel: 2.0, keepLeft: 0.1, yields: 0.3 },
  pickup: { minKmh: 75, maxKmh: 105, accel: 2.0, keepLeft: 0.2, yields: 0.6 },
  rickshaw: { minKmh: 38, maxKmh: 52, accel: 1.0, keepLeft: 0.9, yields: 0.4 },
  bike: { minKmh: 50, maxKmh: 75, accel: 2.2, keepLeft: 0.6, yields: 0.8 },
  bus: { minKmh: 70, maxKmh: 95, accel: 1.1, keepLeft: 0.5, yields: 0.2 },
  truck: { minKmh: 50, maxKmh: 70, accel: 0.8, keepLeft: 0.95, yields: 0.4 },
  city: { minKmh: 80, maxKmh: 115, accel: 2.4, keepLeft: 0, yields: 0.65 },
  sportage: { minKmh: 85, maxKmh: 125, accel: 2.7, keepLeft: 0, yields: 0.45 },
  havalGT: { minKmh: 90, maxKmh: 130, accel: 3.0, keepLeft: 0, yields: 0.4 },
  c63: { minKmh: 105, maxKmh: 145, accel: 4.0, keepLeft: 0, yields: 0.4 },
  audiA6: { minKmh: 100, maxKmh: 140, accel: 3.4, keepLeft: 0, yields: 0.5 },
  fortuner: { minKmh: 90, maxKmh: 130, accel: 2.4, keepLeft: 0, yields: 0.15 },
  prado: { minKmh: 90, maxKmh: 130, accel: 2.5, keepLeft: 0, yields: 0.2 },
  landCruiser200: { minKmh: 95, maxKmh: 135, accel: 2.7, keepLeft: 0, yields: 0.1 },
  landCruiser300: { minKmh: 95, maxKmh: 135, accel: 3.0, keepLeft: 0, yields: 0.1 },
};

/**
 * EACH ROAD
 *  mix        : how common each vehicle is, relative to the others; leave one out for none
 *  potholesPerKm : how broken the road is, over all its lanes; 0 = smooth
 *  bendRadius : tightest curve in metres; smaller = tighter
 *  hillRadius : same idea for ups and downs; smaller = hillier
 */
export const roadTuning = {
  motorway: {
    mix: {
      hatchback: 2.5, sedan: 3, swift: 1.5, civic: 1.6, city: 1.8, suv: 1, sportage: 1.2, havalGT: 0.7, fortuner: 1, prado: 0.4, landCruiser200: 0.4, landCruiser300: 0.4,
      c63: 0.25, audiA6: 0.35, wagon: 2, pickup: 1.5, bus: 1.5, truck: 2.5,
    },
    potholesPerKm: 0,
    bendRadius: 1500, // not used on the M-2: see `m2` below
    hillRadius: 9000,
  },
  gtRoad: {
    mix: {
      hatchback: 3.5, sedan: 1.5, swift: 1.5, civic: 0.6, city: 1.2, suv: 0.4, sportage: 0.5, havalGT: 0.25, fortuner: 0.5, prado: 0.2, landCruiser200: 0.25, landCruiser300: 0.15,
      c63: 0.05, audiA6: 0.1, carryVan: 3, wagon: 2, pickup: 1.2, rickshaw: 3, bike: 4, bus: 1, truck: 2,
    },
    potholesPerKm: 17,
    bendRadius: 1300,
    hillRadius: 14000,
  },
};

/** THE M-2 DRIVE, LAHORE TO ISLAMABAD (really about 350 km) */
export const m2 = {
  lengthKm: 20, // 10 minutes at a steady 120 km/h, which is 2 km a minute
  plainsBendRadius: 1500, // small wiggles on top of the real bends, metres; smaller = more wiggly
  saltRangeBends: 1, // how tight all the real bends are, in the Salt Range and elsewhere; 0 = straight, 1.2 = tighter
  saltRangeClimb: 1, // how steep it climbs to Kallar Kahar
  hillRadius: 5200, // smaller = steeper crests
  arriveBonus: 5000, // points for reaching Islamabad
  stopSeconds: 1, // how long you must stand still in a rest area's bay to make it a checkpoint
  stopBonus: 1500, // points for each rest area you stop at
  allStopsBonus: 5000, // extra points for stopping at all five in one drive
};

/** PICTURE QUALITY on the motorway. The game lowers these by itself if the device is too slow. */
export const graphics = {
  shadows: 1, // 0 = only soft blobs under the cars
  shadowSize: 2048, // sharpness of shadows; 1024 is lighter
  shadowDistance: 95, // metres ahead that real shadows reach
  reflections: 1, // 1 = your car mirrors the trees, signs and traffic it passes; 0 = only sky
  reflectionSize: 128, // sharpness of those reflections
  grass: 1, // 0 = none, 1 = normal, 2 = twice as thick
  trees: 1,
  haze: 1, // 0 = crystal clear, 2 = smoggy
  skyTurn: 0, // 0 = sky and far hills stay still in bends, 1 = they swing round as in real life
  sunlight: 1,
};

/** One kind of number plate */
export interface PlateStyle {
  name: string; // shown on the menu
  example: string; // used until the player types their own text
  board: string; // background colour
  ink: string; // colour of the big letters
  label?: string; // small line of text
  band?: string; // coloured strip behind the small text
  bandInk?: string; // colour of the small text
  bandAt?: 'top' | 'bottom';
  ajrak?: boolean; // Sindhi pattern on the left
}
export type PlateStyleId = keyof typeof plateStyles;

/** NUMBER PLATES: copy a line to add a new kind. The menu lists them in this order. */
const plateStyles = {
  punjab: { name: 'Punjab', example: 'LEA 1234', board: '#f6f6f2', ink: '#111111', label: 'PUNJAB', band: '#17693a', bandInk: '#ffffff' },
  sindh: { name: 'Sindh', example: 'BQX 786', board: '#f3c51d', ink: '#111111', label: 'SINDH' },
  sindhAjrak: { name: 'Sindh Ajrak', example: 'BXA 786', board: '#f6f6f2', ink: '#111111', label: 'SINDH', bandInk: '#7d1420', ajrak: true },
  islamabad: { name: 'Islamabad', example: 'ABC 123', board: '#f6f6f2', ink: '#111111', label: 'ICT ISLAMABAD', band: '#1d5fa8', bandInk: '#ffffff' },
  kpk: { name: 'KPK', example: 'AB 1234', board: '#f6f6f2', ink: '#111111', label: 'KHYBER PAKHTUNKHWA', band: '#a3161f', bandInk: '#ffffff' },
  balochistan: { name: 'Balochistan', example: 'QTA 123', board: '#f6f6f2', ink: '#143f7a', label: 'BALOCHISTAN' },
  ajk: { name: 'AJK', example: 'MZD 123', board: '#f6f6f2', ink: '#17693a', label: 'AZAD JAMMU & KASHMIR' },
  gilgit: { name: 'Gilgit-Baltistan', example: 'GLT 123', board: '#f6f6f2', ink: '#111111', label: 'GILGIT-BALTISTAN', band: '#2f7f95', bandInk: '#ffffff' },
  govt: { name: 'Government', example: 'GP 1234', board: '#0e5a33', ink: '#ffffff', label: 'GOVT OF PAKISTAN' },
  embassy: { name: 'Embassy', example: 'CD 12 345', board: '#b3141d', ink: '#ffffff', label: 'DIPLOMATIC CORPS' },
  mna: { name: 'MNA', example: 'MNA', board: '#0e5a33', ink: '#ffffff', label: 'NATIONAL ASSEMBLY', band: '#f6f6f2', bandInk: '#0e5a33', bandAt: 'top' },
  mpa: { name: 'MPA', example: 'MPA', board: '#0e5a33', ink: '#ffffff', label: 'PROVINCIAL ASSEMBLY', band: '#d8b13a', bandInk: '#111111', bandAt: 'top' },
  senator: { name: 'Senator', example: 'SENATOR', board: '#6d1420', ink: '#ffffff', label: 'SENATE OF PAKISTAN', band: '#d8b13a', bandInk: '#111111', bandAt: 'top' },
  police: { name: 'Police', example: 'POLICE', board: '#16306e', ink: '#ffffff', label: 'PUNJAB POLICE', band: '#b3141d', bandInk: '#ffffff' },
  press: { name: 'Press', example: 'PRESS', board: '#f6f6f2', ink: '#b3141d' },
  advocate: { name: 'Advocate', example: 'ADVOCATE', board: '#111111', ink: '#ffffff' },
  appliedFor: { name: 'Applied for', example: 'APPLIED FOR', board: '#b3141d', ink: '#ffffff' },
} satisfies Record<string, PlateStyle>;

export const plates = {
  maxLetters: 11, // longest text a player may type
  width: 0.45, // metres
  height: 0.148,
  styles: plateStyles,
  /** Where plates sit on each car: [height above the road, distance from the car's middle, lean in degrees] */
  places: {
    alto: { rear: [0.42, 1.705, 0], front: [0.39, 1.69, 0] },
    swift: { rear: [0.5, 1.893, 10], front: [0.52, 1.93, 0] },
    corolla: { rear: [0.8, 2.255, 10], front: [0.487, 2.313, 4] },
    civicX: { rear: [0.71, 2.212, 0], front: [0.4, 2.327, 0] },
    civic11: { rear: [0.8, 2.257, 4], front: [0.5, 2.346, 0] },
    markX: { rear: [0.81, 2.292, 8], front: [0.48, 2.372, 0] },
    sonata: { rear: [0.435, 2.457, 0], front: [0.42, 2.456, 0] },
    sonataNLine: { rear: [0.435, 2.457, 0], front: [0.42, 2.456, 0] },
    tucson: { rear: [0.735, 2.217, 7], front: [0.43, 2.252, 0] },
    sportageOld: { rear: [0.675, 2.19, 9], front: [0.48, 2.232, 0] },
    sportage: { rear: [0.73, 2.246, 22], front: [0.57, 2.338, 0] },
    havalH6: { rear: [0.83, 2.272, 12], front: [0.57, 2.337, 0] },
    sportageHev: { rear: [0.73, 2.246, 22], front: [0.57, 2.338, 0] },
    city: { rear: [0.8, 2.16, 6], front: [0.47, 2.222, 0] },
    c63: { rear: [0.82, 2.205, 11], front: [0.42, 2.37, 0] },
    audiA6: { rear: [0.82, 2.372, 0], front: [0.48, 2.452, 0] },
    havalGT: { rear: [0.87, 2.314, 8], front: [0.56, 2.376, 0] },
    fortuner: { rear: [0.88, 2.33, 0], front: [0.58, 2.403, 0] },
    prado: { rear: [0.9, 2.436, 0], front: [0.6, 2.432, 0] },
    landCruiser200: { rear: [0.93, 2.414, 0], front: [0.67, 2.48, 0] },
    landCruiser300: { rear: [0.93, 2.428, 4], front: [0.7, 2.485, 0] },
  } satisfies Record<keyof typeof cars, { rear: [number, number, number]; front: [number, number, number] }>,
};

/**
 * DASHBOARDS, one per car, modelled on photos of the real ones (how sure each one is: see README.md)
 *  layout   : twin     = two round dials with a small screen between them
 *             triple   = big speedometer in the middle, a smaller dial either side
 *             single   = one speedometer and an LCD, as in small cars
 *             arc      = a screen: the number inside a sweeping rev counter
 *             screen   = a wide screen with two drawn dials
 *             brackets = a screen with two big numbers between curved bars
 *             crescent = a screen with one big number over a glowing curve
 *  speedMax, speedStep : top of the speedometer and the gap between its numbers, km/h
 *  rpmMax, redFrom     : rev counter, in thousands
 *  speedLeft : the speedometer is on the left
 *  face, ink, ring, needle, glow : colours of the dial, numbers, rim, needles, and the little screen's writing
 */
export interface Dashboard {
  layout: 'twin' | 'triple' | 'single' | 'arc' | 'screen' | 'brackets' | 'crescent';
  speedMax: number; speedStep: number; rpmMax: number; redFrom: number;
  speedLeft?: boolean; digitalRevs?: boolean;
  face: string; ink: string; ring: string; needle: string; glow: string;
}
export const dashboards: Record<keyof typeof cars, Dashboard> = {
  alto: { layout: 'single', speedMax: 140, speedStep: 20, rpmMax: 8, redFrom: 7, face: '#14171a', ink: '#f4f4f0', ring: '#c9d2d6', needle: '#ff5a1f', glow: '#ffb03a' },
  swift: { layout: 'twin', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0c0c0e', ink: '#f6f6f4', ring: '#c4202c', needle: '#ff3b26', glow: '#ffffff' },
  corolla: { layout: 'twin', speedMax: 240, speedStep: 20, rpmMax: 8, redFrom: 6.4, face: '#0c1016', ink: '#f2f6fa', ring: '#3f8fe0', needle: '#f2f6fa', glow: '#9fd0ff' },
  civicX: { layout: 'arc', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#060b14', ink: '#eaf4ff', ring: '#2f8fff', needle: '#5fc4ff', glow: '#bfe4ff' },
  civic11: { layout: 'twin', digitalRevs: true, speedMax: 260, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0a0b0d', ink: '#f4f4f4', ring: '#8d949b', needle: '#ff4a22', glow: '#ff7a3a' },
  markX: { layout: 'twin', speedLeft: true, speedMax: 180, speedStep: 20, rpmMax: 8, redFrom: 6.6, face: '#0d0f12', ink: '#f7f7f3', ring: '#aeb6bd', needle: '#ff4f1c', glow: '#6fb6ff' },
  sonata: { layout: 'twin', speedMax: 260, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0b0d11', ink: '#f2f4f7', ring: '#93a0ad', needle: '#f0f4f8', glow: '#a9d2ff' },
  sonataNLine: { layout: 'screen', speedLeft: true, speedMax: 260, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#08080b', ink: '#f6f4f4', ring: '#e2222e', needle: '#ff3a3a', glow: '#ff6a5a' },
  tucson: { layout: 'twin', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0c0e11', ink: '#ffffff', ring: '#b8c0c6', needle: '#ff3b30', glow: '#bfe0ff' },
  sportageOld: { layout: 'triple', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0d0d10', ink: '#f6f2f0', ring: '#a9aeb3', needle: '#ff3324', glow: '#ff4a3a' },
  sportage: { layout: 'twin', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.5, face: '#0a0c10', ink: '#f7f9fb', ring: '#6c7680', needle: '#ff4a30', glow: '#cfe6ff' },
  sportageHev: { layout: 'brackets', speedMax: 240, speedStep: 20, rpmMax: 8, redFrom: 6, face: '#070b11', ink: '#f4f8fb', ring: '#35c6e0', needle: '#f4f8fb', glow: '#7fe6f6' },
  havalH6: { layout: 'crescent', speedMax: 220, speedStep: 20, rpmMax: 7, redFrom: 6, face: '#050a16', ink: '#f2f8ff', ring: '#2a7bff', needle: '#6fb4ff', glow: '#7fc0ff' },
  havalGT: { layout: 'crescent', speedMax: 240, speedStep: 20, rpmMax: 7, redFrom: 6, face: '#0d0708', ink: '#fff6f2', ring: '#ff5226', needle: '#ff9a6a', glow: '#ffab7f' },
  city: { layout: 'triple', speedMax: 220, speedStep: 20, rpmMax: 8, redFrom: 6.6, face: '#0b0f16', ink: '#f2f7ff', ring: '#3d8df0', needle: '#ff4632', glow: '#8fc8ff' },
  c63: { layout: 'triple', speedLeft: true, speedMax: 320, speedStep: 20, rpmMax: 8, redFrom: 7.2, face: '#101113', ink: '#f5f5f2', ring: '#c4c9cd', needle: '#ff3a1e', glow: '#ffffff' },
  audiA6: { layout: 'twin', speedMax: 300, speedStep: 20, rpmMax: 8, redFrom: 6.4, face: '#0a0a0c', ink: '#f5f5f5', ring: '#a5abb0', needle: '#e8101c', glow: '#ffffff' },
  fortuner: { layout: 'twin', speedMax: 220, speedStep: 20, rpmMax: 6, redFrom: 4.4, face: '#0a0e14', ink: '#f2f7fc', ring: '#3aa0e8', needle: '#f4f8fc', glow: '#8fd0ff' },
  prado: { layout: 'screen', speedMax: 240, speedStep: 20, rpmMax: 7, redFrom: 5.8, face: '#050a14', ink: '#f0f6ff', ring: '#2f86e8', needle: '#8fc8ff', glow: '#a9d6ff' },
  landCruiser200: { layout: 'twin', speedMax: 260, speedStep: 20, rpmMax: 8, redFrom: 5.6, face: '#0e0f11', ink: '#f8f6ee', ring: '#b8b09a', needle: '#ff5a2a', glow: '#ffe2a8' },
  landCruiser300: { layout: 'twin', speedMax: 280, speedStep: 20, rpmMax: 8, redFrom: 5.6, face: '#0b0c0f', ink: '#f5f7fa', ring: '#9aa4ae', needle: '#f5f7fa', glow: '#bcdcff' },
};

/**
 * PAINT COLOURS (looks only)
 *  yourCar : colours offered on the car selection screen
 *  traffic : each vehicle picks one at random; list a colour twice to see it more often
 *  Pick colours with any online "hex colour picker".
 */
export const looks = {
  yourCar: ['#f2f2ee', '#b9bdc1', '#2c2f34', '#a3161f', '#17407a', '#0c8a4b'],
  traffic: {
    hatchback: ['#f2f2ee', '#f2f2ee', '#c3c7ca', '#8d9296', '#9b1c22', '#274a78', '#d8cdb4'],
    sedan: ['#f2f2ee', '#f2f2ee', '#c3c7ca', '#8d9296', '#44484e', '#9b1c22', '#274a78', '#6f7f5c'],
    swift: ['#f2f2ee', '#c3c7ca', '#8d9296', '#9b1c22', '#274a78'],
    civic: ['#f2f2ee', '#f2f2ee', '#c3c7ca', '#2c2f34', '#9b1c22', '#274a78'],
    suv: ['#f2f2ee', '#f2f2ee', '#2c2f34', '#c3c7ca', '#5a3a2c'],
    city: ['#f2f2ee', '#f2f2ee', '#c3c7ca', '#8d9296', '#2c2f34', '#9b1c22'],
    sportage: ['#f2f2ee', '#f2f2ee', '#2c2f34', '#8d9296', '#274a78', '#4a5a4a'],
    havalGT: ['#f2f2ee', '#2c2f34', '#8d9296', '#274a78', '#9b1c22'],
    c63: ['#f2f2ee', '#17181a', '#8d9296'],
    audiA6: ['#17181a', '#f2f2ee', '#8d9296', '#1b2b4a'],
    fortuner: ['#f2f2ee', '#f2f2ee', '#17181a', '#8d9296', '#5a3a2c'],
    prado: ['#f2f2ee', '#17181a', '#8a6a2a', '#6f7f86'],
    landCruiser200: ['#f2f2ee', '#f2f2ee', '#17181a', '#c3c7ca'],
    landCruiser300: ['#f2f2ee', '#f2f2ee', '#17181a', '#8d9296'],
    carryVan: ['#f2f2ee', '#f2f2ee', '#d9d3bf', '#9fb4c4', '#7d1f22'],
    wagon: ['#f2f2ee', '#f2f2ee', '#f2f2ee', '#c3c7ca', '#d8cdb4'],
    pickup: ['#f2f2ee', '#c3c7ca', '#44484e', '#7d1f22', '#274a78'],
    rickshaw: ['#1d7a3e', '#1d7a3e', '#2060a8', '#c7262c', '#e0a21a'],
    bike: ['#b3161c', '#b3161c', '#17181a', '#1d3f86'], // tank and side covers
    bus: ['#f2f2ee', '#e8efe9', '#2f74b5', '#2f8a57'],
    truck: ['#4a2a1c'], // frame under the painted panels
  },
};

export const KMH = 1 / 3.6;
