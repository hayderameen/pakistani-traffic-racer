import { NeutralToneMapping, PCFShadowMap, type Texture, WebGLRenderer } from 'three';
import { CameraRig, VIEWS } from './render/cameraRig';
import { VehicleView } from './render/vehicles';
import { playerPaint } from './render/bend';
import { type CarModel, loadRealCar, makeReflections } from './render/realCars';
import { loadVehicles, type Models } from './render/vehicleModels';
import { PotholeView } from './render/potholes';
import { Plate } from './render/plate';
import { loadPictures, type Pictures } from './render/m2/materials';
import { Country } from './render/country';
import { gtRoadLand } from './render/gt/gtRoad';
import { watch } from './render/m2/kit';
import { motorwayLand } from './render/m2/motorway';
import { Game, type Progress, STEP } from './sim/game';
import { MAPS, type RoadMap } from './sim/maps';
import { PLACES } from './sim/m2';
import { townAt, townS } from './sim/gt';
import { CARS, type CarType } from './sim/cars';
import { carOf, FriendCars } from './render/friends';
import { Is, type Pose } from './online/motion';
import { SharedTraffic } from './sim/shared';
import type { Friend } from './sim/traffic';
import { KMH, looks, m2, online, type TrafficLevelId, trafficLevels, tune } from './config';
import { type Mate, Session, type SessionInfo } from './online/session';
import { DashboardView } from './ui/dashboard';
import { Garage } from './ui/garage';
import { GarageDb } from './ui/garageDb';
import { Input } from './ui/input';
import { PartyView } from './ui/party';
import { driving, myName, RoomView } from './ui/room';
import { PlatePicker } from './ui/platePicker';
import { RoadMapView } from './ui/roadMap';
import { Sound } from './ui/sound';
import { createTrafficPicker, trafficLevel } from './ui/trafficPicker';
import { createTuningPanel, type Stats } from './ui/tuningPanel';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  hud: $('hud'), touch: $('touch'), menu: $('menu'), title: $('title'), result: $('result'), maps: $('maps'),
  resume: $('resume'), pause: $('pause'), score: $('score'), speed: $('speed'), distance: $('distance'), pop: $('pop'), route: $('route'), endRun: $('end-run'), here: $('here'),
};
const touchScreen = matchMedia('(pointer: coarse)').matches;

const renderer = new WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
const rig = new CameraRig();
const plate = new Plate();
const sound = new Sound();
const db = new GarageDb();
const dash = new DashboardView($<HTMLCanvasElement>('dash'));
const roadMap = new RoadMapView($<HTMLCanvasElement>('map'));
const stats: Stats = { fps: 0, drawCalls: 0, triangles: 0, vehicles: 0 };
const panel = createTuningPanel(stats);

let game: Game;
let world: Country;
let pictures: Pictures;
let sky: Texture;
let vehicles: VehicleView;
let holes: PotholeView;
let models: Models;
let car: CarType = CARS.find((c) => c.id === localStorage.getItem('car')) ?? CARS[0];
let carModel: CarModel | undefined;
let state: 'menu' | 'playing' | 'paused' | 'over' = 'menu';
let runLevel: TrafficLevelId = trafficLevel; // easiest traffic used in this run: its best score is the one that counts
let overTimer = 0;
let lag = 0;
let passed = 0; // places already announced
let shared = 0; // which drive of a co-op session this run belongs to; 0 = you are on your own
let startAt = 0; // with friends: the moment everybody may drive off
let readyFor = 0; // the drive we have said we are ready for
let traffic: SharedTraffic | undefined; // the traffic we share with friends nearby
let trafficSent = 0;
let beside: string | undefined; // start next to this friend, in a race that is already going
let finished = 0; // friends who reached the end before you
const friendCars = new FriendCars((o) => { if (world) void renderer.compileAsync(o, rig.camera, world.scene); });
let awake = false; // everything below exists
let counted = 0; // how far along the road the odometer has been brought up to date
ui.hud.classList.toggle('thumbs', touchScreen);

// ---- starting and stopping -------------------------------------------------

function load(map: RoadMap, from?: Saved, drive?: SessionInfo): void {
  vehicles?.dispose();
  holes?.dispose();
  friendCars.detach();
  world?.dispose();
  world = new Country(map, pictures, sky, map.id === 'motorway' ? motorwayLand : gtRoadLand);
  renderer.shadowMap.enabled = world.shadows;
  vehicles = new VehicleView(world.scene, models, sky);
  holes = new PotholeView(world.scene, renderer.capabilities.getMaxAnisotropy());
  if (carModel) vehicles.setCar(carModel, plate.group);
  if (awake) friendCars.sync(session.mates, world.scene);
  newGame(map, from, drive);
}

/** The last checkpoint, kept in this browser until you reach Islamabad. */
type Saved = Progress & { level: TrafficLevelId };
const saveKey = `checkpoint:motorway:${m2.lengthKm}`;
function readSaved(): Saved | undefined {
  try {
    const q = JSON.parse(localStorage.getItem(saveKey) ?? 'null') as Saved | null;
    return q && trafficLevels[q.level] && Array.isArray(q.visited) && MAPS[0].stops!.some((p) => p.id === q.stop) ? q : undefined;
  } catch { return undefined; }
}
const carryOn = document.createElement('button');
carryOn.className = 'carry-on';
carryOn.onclick = () => { const from = readSaved(); if (from) play(MAPS[0], from); };
const stopMarks = MAPS[0].stops!.map((p) => {
  const mark = document.createElement('u');
  mark.style.left = `${(p.s / MAPS[0].length!) * 100}%`;
  mark.title = p.name;
  ui.here.before(mark);
  return mark;
});
/** Ticks off the rest areas on the route line, and offers to carry on from the last one. */
function showStops(): void {
  MAPS[0].stops!.forEach((p, i) => stopMarks[i].classList.toggle('done', game.visited.has(p.id)));
  const saved = readSaved();
  carryOn.hidden = !saved;
  if (saved) carryOn.innerHTML = `<strong>Carry on from ${MAPS[0].stops!.find((p) => p.id === saved.stop)!.name}</strong><small>M-2 checkpoint, score ${Math.floor(saved.score).toLocaleString()}</small>`;
}

function newGame(map: RoadMap, from?: Saved, drive?: SessionInfo): void {
  shared = drive?.run ?? 0;
  traffic = undefined;
  const chosen = drive?.level ?? trafficLevel;
  game = new Game(map, car, drive?.seed ?? (Math.random() * 2 ** 31) | 0, {
    nearMiss: (points, combo, oncoming) => {
      popup(`${oncoming ? 'Oncoming! ' : ''}+${points}${combo > 1 ? `  x${combo}` : ''}`);
      sound.whoosh();
    },
    pothole: (force, side) => {
      sound.pothole(force);
      if (force < 0.05) return;
      rig.hit(force * 0.7 * tune.potholes.shake);
      const p = game.player;
      const hole = game.potholes.pool.find((h) => h.active && Math.abs(h.s - p.s) < 3.5 && Math.abs(h.x - p.x - side * p.width * 0.42) < h.rx + 0.2);
      holes.spray(p.x + side * p.width * 0.42, hole ? p.s - hole.s : 0, force, hole?.wet ?? false, p.v);
      if (force > 0.35) navigator.vibrate?.(40);
    },
    arrive: () => { sound.whoosh(); popup('Islamabad! +5,000'.replace('5,000', m2.arriveBonus.toLocaleString())); overTimer = 3.2; },
    bump: () => { rig.hit(0.5); sound.thud(); },
    crash: (rolled) => { rig.hit(rolled ? 1.2 : 2.2); sound.crash(); navigator.vibrate?.(180);
      if (!game.rules.respawn) overTimer = rolled ? tune.respawn.waitAfterRoll : tune.respawn.waitAfterCrash;
    },
    respawn: (seconds) => { vehicles.resetCar(); rig.snap(game.player.x); counted = game.player.s; popup(`Untouchable for ${Math.round(seconds)} seconds`, '', true); },
    toll: () => sound.beep(),
    yard: () => popup('Stop in the yellow bay to save', '', true),
    checkpoint: (stop, points, all) => {
      sound.beep();
      popup(`${all ? 'All rest areas!' : `${stop.name} checkpoint${shared ? '' : ' saved'}`} +${points.toLocaleString()}`, '', true);
      if (shared) { showStops(); return; } // a drive with friends leaves your own checkpoint alone
      const saved: Saved = { ...game.progress(stop), level: runLevel };
      localStorage.setItem(saveKey, JSON.stringify(saved));
      showStops();
    },
  }, trafficLevels[chosen], {}, from);
  runLevel = from && trafficLevels[from.level].density < trafficLevels[chosen].density ? from.level : chosen;
  passed = map.length ? PLACES.filter((p) => p.s < game.player.s + 60).length : 0;
  showStops();
  if (drive) { joinTraffic(drive); if (beside && !placeBeside(performance.now())) beside = undefined; }
  counted = game.player.s;
  dash.setCar(car);
  vehicles.resetCar();
  rig.snap(game.player.x);
  lag = 0;
}

function play(map: RoadMap, from?: Saved, drive?: SessionInfo): void {
  saveBest();
  if (game.map !== map) load(map, from, drive);
  else newGame(map, from, drive);
  sound.start();
  sound.setCar(car);
  setState('playing');
}

/** Keeps the score if it is the best on this road and traffic level. Returns the best before this run. */
function saveBest(): number {
  if (!game) return 0;
  const key = `best:${game.map.id}${runLevel === 'normal' ? '' : `:${runLevel}`}`;
  const best = Number(localStorage.getItem(key) ?? 0);
  if (game.score > best) localStorage.setItem(key, String(Math.floor(game.score)));
  return best;
}

function setState(next: typeof state): void {
  if (state === 'paused' && next === 'playing') traffic?.refresh();
  state = next;
  const playing = state === 'playing';
  ui.menu.hidden = playing;
  ui.hud.hidden = state === 'menu';
  ui.touch.hidden = !(playing && touchScreen);
  ui.pause.hidden = !(playing && touchScreen);
  $('change-car').textContent = session.info ? 'Back to party room' : 'Change car';
  $('change-car').hidden = state !== 'paused' && state !== 'over';
  ui.resume.hidden = state !== 'paused';
  garage.show(state !== 'paused');
  ui.menu.classList.toggle('garage', state !== 'paused');
  if (state === 'menu') { ui.title.textContent = 'Pakistan Traffic Racer'; ui.result.textContent = ''; }
  ui.endRun.hidden = state !== 'paused';
  if (!playing) { input.release(); db.save(); }
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (state === 'paused') { ui.title.textContent = 'Paused'; ui.result.textContent = ''; }
  if (state === 'over') {
    const best = saveBest(); // one best score per traffic level
    const score = Math.floor(game.score);
    ui.title.textContent = game.arrived ? 'Welcome to Islamabad' : score > best ? 'New best!' : game.rolled ? 'Rolled over' : game.crashed ? 'Crashed' : 'Run over';
    ui.result.textContent = `Score ${score.toLocaleString()}   Best ${Math.max(score, best).toLocaleString()}\n`
      + `${(game.player.s / 1000).toFixed(1)} km, ${game.nearMisses} near misses, ${game.crashes} ${game.crashes === 1 ? 'crash' : 'crashes'}`;
    if (game.arrived && shared && session.mates.length) ui.result.textContent += `\nYou finished ${['1st', '2nd', '3rd'][finished] ?? `${finished + 1}th`} of ${session.players.length}`;
    if (game.arrived) {
      if (!shared) localStorage.removeItem(saveKey);
      showStops();
      const timeKey = `time:${game.map.id}:${m2.lengthKm}`; // a time only counts for the same length
      const fastest = Math.min(game.joinedLate ? Infinity : game.time, Number(localStorage.getItem(timeKey) ?? Infinity));
      if (!game.joinedLate) localStorage.setItem(timeKey, String(fastest));
      ui.result.textContent += `\nLahore to Islamabad in ${clockText(game.time)}${isFinite(fastest) ? `   Fastest ${clockText(fastest)}` : ''}`;
    }
  }
}

const clockText = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Shows another car. Quick presses are fine: only the last one chosen is kept. */
let wanted = 0;
async function chooseCar(next: CarType): Promise<void> {
  const ticket = ++wanted;
  // The Audi file is not in the public repo, so a fresh copy of the project shows another car in its place
  const model = await loadRealCar(next).catch(() => loadRealCar({ ...next, model: 'corolla' }));
  if (ticket !== wanted || state === 'playing') return model.dispose();
  car = next;
  localStorage.setItem('car', car.id);
  plate.fitTo(car.id);
  vehicles?.setCar(model, plate.group);
  carModel?.dispose();
  carModel = model;
  showLook();
  if (game) { newGame(game.map); if (state === 'over') setState('menu'); }
}
const garage = new Garage($('garage'), car, looks.yourCar, (c) => void chooseCar(c), (colour) => { playerPaint.value.set(colour); showLook(); }, (id) => db.odometer(id));
void db.ready.then(() => garage.show(state !== 'paused'));
const platePicker = new PlatePicker($('garage'), $<HTMLDialogElement>('plate'), plate.canvas, (choice) => { plate.draw(choice); showLook(); });

const levels = createTrafficPicker((id) => {
  if (!game) return;
  if (state === 'paused') {
    game.traffic.level = game.potholes.level = trafficLevels[id]; // takes effect from here on
    if (trafficLevels[id].density < trafficLevels[runLevel].density) runLevel = id;
  }
  else if (state === 'menu') newGame(game.map);
  if (session.host && session.info) session.plan(session.info.next.map, id);
});
ui.maps.append(levels);
ui.maps.append(carryOn);
for (const map of MAPS) {
  const b = document.createElement('button');
  b.innerHTML = `<strong>${map.name}</strong><small>${map.blurb}</small>`;
  b.onclick = () => play(map);
  ui.maps.append(b);
}

// ---- playing with friends ----------------------------------------------------

const session: Session = new Session({
  change: () => { if (session.info) returning = false; party.show(); room.show(); friendCars.sync(session.mates, world?.scene); },
  start: (info) => { finished = 0; joinDrive(info, true); },
  go: (wait) => { startAt = performance.now() + wait; },
  cars: (mate, age, rows) => {
    const f = game?.friends.find((q) => q.slot === mate.slot);
    if (f?.live && state === 'playing' && shared === session.info?.run) traffic?.receive(f, age, rows);
  },
  joined: (m) => { popup(`${m.name} joined`, '', true); sound.beep(); },
  left: (m) => popup(`${m.name} left`, '', true),
  arrived: (m) => { if (!game.arrived) finished++; popup(`${m.name} reached Islamabad`, '', true); sound.beep(); },
  problem: (why) => {
    history.replaceState(null, '', location.pathname);
    party.show();
    if (why === 'open' && invitation) room.askName(invitation); // the other tab is one player, this one another
    else room.fail(why, returning);
    returning = false;
    if (state === 'playing') popup(why === 'closed' ? 'The leader closed the session. You drive on alone.' : 'Co-op connection lost. You drive on alone.', '', true);
  },
}, `${location.origin.replace(/^http/, 'ws')}/online`);
let invitation = ''; // the session in the link that opened this page
let returning = false; // looking for your place in the session you were in last time
const party = new PartyView(session, ui.hud, ui.route.querySelector<HTMLElement>('.line')!);
const room: RoomView = new RoomView(session, $('room'), MAPS, levels, {
  go: (friend) => { if (session.info?.run) joinDrive(session.info, false, friend); },
  start: (map) => session.start(map, trafficLevel),
  shown: (on) => {
    ui.menu.classList.toggle('party', on);
    if (!on && levels.parentElement !== ui.maps) ui.maps.prepend(levels);
  },
});
ui.maps.append(room.button);

/** Next to the friend you picked, driving. False if they are not on the road any more. */
function placeBeside(now: number): boolean {
  const m = session.mates.find((q) => q.id === beside);
  if (!m || !driving(m) || !m.motion.pose) return false;
  const at = m.motion.at(now);
  const { v } = m.motion.pose;
  meetFriends(now);
  game.dropIn(at, at.s < 200 ? v : Math.max(v, tune.respawn.kmh * KMH), game.friends.filter((f) => f.live && f.slot !== m.slot));
  if (onRoad(m, now)) traffic?.refresh(); // their traffic is the real one
  passed = game.map.length ? PLACES.filter((p) => p.s < game.player.s + 60).length : 0;
  counted = game.player.s;
  vehicles.resetCar();
  rig.snap(game.player.x);
  return true;
}

/** Tells the others what to draw. */
function showLook(): void {
  if (!awake) return;
  const { style, text } = platePicker.choice;
  session.show({ car: car.id, paint: `#${playerPaint.value.getHexString()}`, style, plate: text });
}

let together = false; // this drive is just starting for everybody, not joined half way
function joinTraffic(drive: SessionInfo): void {
  const slot = session.you?.slot ?? 0;
  if (together) game.grid(slot, Math.max(...session.players.map((p) => p.slot)));
  traffic = new SharedTraffic(game, slot, together);
  startAt = Infinity;
  readyFor = 0;
  trafficSent = 0;
  if (session.info?.run !== drive.run) startAt = 0;
}

/** Brings friends' cars up to date in the game itself: traffic and your car react to them. */
function meetFriends(now: number): void {
  const list = game.friends;
  const mates = shared && session.info?.run === shared ? session.mates : [];
  list.length = mates.length;
  mates.forEach((m, i) => {
    const { type } = friendCars.get(m.id) ?? { type: car };
    const f = (list[i] ??= { slot: 0, x: 0, s: 0, v: 0, width: 0, length: 0, live: false, solid: false } satisfies Friend);
    f.slot = m.slot;
    f.width = type.width;
    f.length = type.length;
    f.live = onRoad(m, now);
    f.solid = f.live && !(m.motion.pose!.bits & Is.Ghost);
    f.fresh = f.live && !!(m.motion.pose!.bits & Is.Fresh);
    if (f.live) { Object.assign(f, m.motion.at(now)); f.v = m.motion.pose!.v; }
  });
}
const onRoad = (m: Mate, now: number) => !m.away && (m.state === 'driving' || m.state === 'crashed') && m.motion.fresh(now);

function drawFriends(s: number, dt: number, now: number): void {
  for (const m of session.mates) {
    const car = friendCars.get(m.id);
    if (!car) continue;
    if (!shared || shared !== session.info?.run || !(onRoad(m, now) || (m.state === 'arrived' && m.motion.pose))) { car.root.visible = false; continue; }
    const at = m.motion.at(now);
    car.place(m.motion.pose!, at.s - s, at.x, dt, now);
  }
}

/** Everybody on this drive has an engine you can hear once they are near. */
function hearFriends(s: number, x: number, dt: number, now: number): void {
  const mates = shared && shared === session.info?.run ? session.mates.filter((m) => m.look.car) : [];
  sound.hearFriends(mates.map((m) => {
    const { pose } = m.motion;
    const at = pose ? m.motion.at(now) : { s: 0, x: 0 };
    const bits = pose?.bits ?? 0;
    return { id: m.id, car: carOf(m.look), live: onRoad(m, now), ahead: at.s - s, side: at.x - x, v: pose?.v ?? 0, gas: !!(bits & Is.Gas), horn: !!(bits & Is.Horn), crashed: m.state === 'crashed' };
  }), game.player.v, dt);
}

/** Your own car, as the others should see it. `s`, `x`: exactly where it was drawn at that moment. */
function pose(s: number, x: number, t: number): Omit<Pose, 'lag'> {
  const p = game.player;
  const moving = state === 'playing' && t >= startAt;
  const { rotation } = vehicles.car;
  const body = vehicles.car.children[0].rotation;
  return {
    t, s, x, v: moving ? (p.s - p.prevS) / STEP : 0, a: moving && !game.crashed ? Math.max(-15, Math.min(12, p.accel)) : 0, vx: moving ? (p.x - p.prevX) / STEP : 0,
    turn: rotation.y, tilt: rotation.z, lean: body.z, pitch: body.x, steer: p.wheel,
    bits: (p.braking || game.crashed ? Is.Braking : 0) | (game.ghost > 0 ? Is.Ghost : 0) | (traffic?.fresh ? Is.Fresh : 0)
      | (moving && input.controls.gas ? Is.Gas : 0) | (moving && input.controls.horn ? Is.Horn : 0),
  };
}
function tellFriends(s: number, x: number, now: number): void {
  if (!shared || shared !== session.info?.run || state !== 'playing') return;
  session.report(game.arrived ? 'arrived' : game.crashed ? 'crashed' : 'driving', pose(s, x, now));
  if (now - trafficSent < 1000 / online.trafficPerSecond) return;
  trafficSent = now;
  const rows = traffic?.report();
  if (rows) session.sendCars(now, rows);
}

/** 3, 2, 1. Returns true once you may drive. */
let count = 0;
let waitSince = 0;
function started(now: number): boolean {
  if (!shared || startAt === 0) return true;
  if (readyFor !== shared) {
    readyFor = shared;
    waitSince = now;
    count = 100;
    return false;
  }
  if (count === 100) { session.ready(); count = 99; } // the road has been drawn once by now, which takes longest
  if (session.info?.run !== shared || now - waitSince > (online.waitForPlayers + online.countdown + 4) * 1000) startAt = 0; // nobody will tell us any more
  const left = Math.ceil((startAt - now) / 1000);
  if (startAt > now) {
    if (left !== count && (left <= online.countdown || count === 99)) {
      if (left <= online.countdown) { popup(String(left)); sound.beep(); } else if (session.mates.length) { if (together) popup('Waiting for the others', '', true); }
      count = left > online.countdown ? 98 : left;
    }
    return false;
  }
  if (count < 90) { popup('Go!'); sound.beep(); }
  startAt = 0;
  if (beside) { placeBeside(now); beside = undefined; } // loading took a while, and they drove on
  return true;
}

function joinDrive(info: SessionInfo, all = false, friend?: string): void {
  together = all;
  beside = friend;
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
  play(MAPS.find((m) => m.id === info.map) ?? MAPS[0], undefined, info);
}
/** From the start again: alone, or on the drive your friends are on. */
function restart(): void {
  if (shared && session.info?.run) joinDrive(session.info);
  else play(game.map);
}
setInterval(() => {
  if (!session.info || !game) return;
  const on = shared === session.info.run && (state === 'paused' || game.arrived);
  if (state !== 'playing' || shared !== session.info.run) session.report(!on ? 'menu' : game.arrived ? 'arrived' : 'paused', pose(game.player.s, game.player.x, performance.now()));
}, 200);
// A guest's drive starts by itself, and browsers keep sound off until the first key or tap
for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { if (shared && state === 'playing') sound.start(); });

/** How many metres the line at the top stands for. GT Road never ends, so there it grows with whoever leads. */
function routeLength(now: number): number {
  if (game.map.length) return game.map.length;
  const lead = Math.max(game.player.s, ...session.mates.map((m) => Session.where(m, now)));
  return Math.max(1, Math.ceil(lead / 4750)) * 5000;
}
const routeShown = { map: '', to: 0 };
function updateRoute(now: number): void {
  const on = !!game.map.length || !!session.info;
  if (ui.route.hidden === on) ui.route.hidden = !on;
  if (!on) return;
  const to = routeLength(now);
  if (to !== routeShown.to || game.map.id !== routeShown.map) {
    Object.assign(routeShown, { to, map: game.map.id });
    $('route-from').textContent = game.map.length ? 'Lahore' : 'Start';
    $('route-to').textContent = game.map.length ? 'Islamabad' : `${to / 1000} km`;
    ui.route.classList.toggle('endless', !game.map.length);
  }
  party.draw(game, to, now);
}
ui.endRun.onclick = () => setState('over');
$('change-car').onclick = () => { saveBest(); newGame(game.map); setState('menu'); };
ui.resume.onclick = () => setState('playing');
$('credits-open').onclick = () => $<HTMLDialogElement>('credits').showModal();
ui.pause.onclick = () => setState('paused');

const input = new Input(ui.touch, (code) => {
  if (!game) return; // still loading
  if (code === 'KeyT') {
    panel.show(panel._hidden);
    ui.hud.classList.toggle('tuning', !panel._hidden);
  }
  else if (code === 'KeyM') sound.muted = !sound.muted;
  else if (code === 'KeyR' && state !== 'menu' && !(session.info && state === 'over')) restart();
  else if (code === 'Enter' && state === 'over' && !session.info && !(document.activeElement instanceof HTMLButtonElement)) restart();
  else if (code === 'KeyC') { rig.view = (rig.view + 1) % VIEWS.length; popup(`${VIEWS[rig.view]} view`); }
  else if (state !== 'playing' && state !== 'paused' && (code === 'BracketLeft' || code === 'BracketRight')) garage.step(code === 'BracketLeft' ? -1 : 1);
  else if (code === 'KeyP' || code === 'Escape') {
    if (state === 'playing') setState('paused');
    else if (state === 'paused') setState('playing');
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') setState('paused'); });

function popup(text: string, urdu = '', long = false): void {
  ui.pop.classList.toggle('long', long);
  ui.pop.textContent = text;
  if (urdu) ui.pop.append(Object.assign(document.createElement('span'), { textContent: urdu, lang: 'ur' }));
  ui.pop.classList.remove('show');
  void ui.pop.offsetWidth; // restarts the animation
  ui.pop.classList.add('show');
}

// ---- screen size and automatic quality --------------------------------------

let quality = Math.min(devicePixelRatio, 2);
function resize(): void {
  renderer.setPixelRatio(quality);
  renderer.setSize(innerWidth, innerHeight, false);
  rig.camera.aspect = innerWidth / innerHeight;
  rig.camera.updateProjectionMatrix();
}
addEventListener('resize', () => game && resize());

let frames = 0;
let steady = 0; // frames, and the time they took, leaving out pauses made by the browser
let steadyTime = 0;
let slowSeconds = 0;
let windowStart = performance.now();
function measure(now: number, dt: number): void {
  frames++;
  if (dt < 0.2) { steady++; steadyTime += dt; }
  if (now - windowStart < 1000) return;
  stats.fps = Math.round((frames * 1000) / (now - windowStart));
  stats.drawCalls = renderer.info.render.calls; // the last picture drawn, without the car's mirror
  stats.triangles = renderer.info.render.triangles;
  stats.vehicles = game.traffic.pool.reduce((n, v) => n + Number(v.active), 0);
  // Slow device: draw fewer pixels rather than stutter
  const slow = state === 'playing' && !document.hidden && steadyTime > 0.5 && steady / steadyTime < 45;
  steady = steadyTime = 0;
  slowSeconds = slow ? slowSeconds + 1 : 0;
  if (slowSeconds >= 3 && quality > 0.8) {
    slowSeconds = 0;
    if (!world.simplify()) {
      quality = Math.max(0.8, quality * 0.85);
      resize();
    }
  }
  frames = 0;
  windowStart = now;
}

// ---- main loop ----------------------------------------------------------------

const shown = { score: -1, speed: -1, distance: -1 };
function updateHud(dt: number): void {
  const score = Math.floor(game.score);
  const speed = Math.round(game.player.v * 3.6);
  const distance = Math.floor(game.player.s / 100);
  if (score !== shown.score) ui.score.textContent = (shown.score = score).toLocaleString();
  const { length } = game.map;
  const p = game.player;
  if (state === 'playing' && !game.crashed) db.drive(car.id, p.s - counted);
  counted = p.s;
  if (state !== 'menu') {
    const { gearbox } = car.tune.engine;
    const gear = p.v < 0.3 ? (gearbox === 'manual' ? 'N' : 'D') : gearbox === 'manual' ? String(p.engine.gear + 1) : gearbox === 'cvt' ? 'D' : `D${p.engine.gear + 1}`;
    dash.draw({ kmh: speed, rpm: p.engine.rpm, gear, odometer: db.odometer(car.id), trip: p.s }, dt, Math.min(innerWidth * (touchScreen ? 0.45 : 0.46), innerHeight * (touchScreen ? 0.62 : 0.8)));
    roadMap.draw(game, dt, Math.min(innerWidth * 0.34, innerHeight * (touchScreen ? 0.32 : 0.36)), session.mates, session.you?.color);
    updateRoute(performance.now());
  }
  if (Math.abs(speed - shown.speed) >= 10) ui.speed.textContent = `${(shown.speed = speed)} km/h`; // for screen readers
  if (!length && distance !== shown.distance && p.s > townS(passed) - 250) {
    const t = townAt(passed++);
    if (state === 'playing') popup(t.name, t.urdu);
  }
  if (length && distance !== shown.distance) {
    ui.here.style.left = `${Math.min(100, (game.player.s / length) * 100)}%`;
    while (passed < PLACES.length && game.player.s > PLACES[passed].s - (PLACES[passed].kind === 'service' ? 420 : 60)) {
      const p = PLACES[passed++];
      if (state === 'playing' && p.s > 0 && p.kind !== 'finish') {
        if (p.kind === 'service') popup(`${p.name.replace(' Area', 's')}: keep left`, p.urdu, true);
        else popup(p.name, p.urdu);
      }
    }
  }
  if (distance !== shown.distance) ui.distance.textContent = `${((shown.distance = distance) / 10).toFixed(1)} km`;
}

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const since = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, since);
  last = now;

  // The game always advances in equal 1/60 s steps, whatever the screen's refresh rate.
  meetFriends(now);
  const running = state === 'playing' && started(now);
  if (running) {
    lag += dt;
    while (lag >= STEP) {
      game.step(input.controls);
      lag -= STEP;
    }
    if ((game.arrived || (game.crashed && !game.rules.respawn)) && (overTimer -= dt) <= 0) setState('over');
  }
  const k = lag / STEP;
  const p = game.player;
  const s = p.prevS + (p.s - p.prevS) * k;
  const x = p.prevX + (p.x - p.prevX) * k;
  const visualDt = running ? dt : 0;
  world.update(s, visualDt);
  vehicles.update(game, k, visualDt, s, x, world.parked);
  holes.update(game.potholes, s, visualDt);
  drawFriends(s, dt, now);
  tellFriends(s, x, now);
  if (state === 'menu') rig.showroom(dt, x, car.length);
  else rig.update(game, visualDt, x);
  sound.update(game, state === 'playing', input.controls.gas, input.controls.horn);
  hearFriends(s, x, dt, now);
  updateHud(dt);
  world.reflect(renderer, x);
  renderer.render(world.scene, rig.camera);
  measure(now, since);
}

try {
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  watch.gate = (x, s) => game.gateOpen(x, s);
  [pictures, models] = await Promise.all([loadPictures(renderer.capabilities.getMaxAnisotropy()), loadVehicles()]);
  sky = makeReflections(renderer, pictures.sky);
  await chooseCar(car);
  load(MAPS[0]);
  resize();
  ui.maps.hidden = false;
  awake = true;
  showLook();
  setState('menu');
  const invited = new URLSearchParams(location.search).get('join')?.toUpperCase();
  const back = session.resume(myName(), invited);
  returning = back && !invited;
  invitation = invited ?? '';
  if (invited && !back) room.askName(invited);
  else room.show();
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  ui.result.textContent = 'The vehicle models could not be loaded. Check your connection and reload the page.';
}

if (import.meta.env.DEV) Object.assign(window, { dev: { get game() { return game; }, get world() { return world; }, session, friendCars, get traffic() { return traffic; }, rig, renderer, stats, db } });
