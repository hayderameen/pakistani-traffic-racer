import { NeutralToneMapping, NoToneMapping, PCFShadowMap, type Texture, WebGLRenderer } from 'three';
import { CameraRig, VIEWS } from './render/cameraRig';
import { VehicleView } from './render/vehicles';
import { playerPaint } from './render/bend';
import { type CarModel, loadRealCar, makeReflections } from './render/realCars';
import { loadVehicles, type Models } from './render/vehicleModels';
import { PotholeView } from './render/potholes';
import { Plate } from './render/plate';
import { loadPictures, type Pictures } from './render/m2/materials';
import { Motorway } from './render/m2/motorway';
import { World } from './render/world';
import { Game, STEP } from './sim/game';
import { MAPS, type RoadMap } from './sim/maps';
import { PLACES } from './sim/m2';
import { CARS, type CarType } from './sim/cars';
import { looks, m2, type TrafficLevelId, trafficLevels, tune } from './config';
import { Garage } from './ui/garage';
import { Input } from './ui/input';
import { PlatePicker } from './ui/platePicker';
import { Sound } from './ui/sound';
import { createTrafficPicker, trafficLevel } from './ui/trafficPicker';
import { createTuningPanel, type Stats } from './ui/tuningPanel';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  hud: $('hud'), touch: $('touch'), menu: $('menu'), title: $('title'), result: $('result'), maps: $('maps'),
  resume: $('resume'), pause: $('pause'), score: $('score'), speed: $('speed'), distance: $('distance'), pop: $('pop'), route: $('route'), next: $('next'), here: $('here'),
};
const touchScreen = matchMedia('(pointer: coarse)').matches;

const renderer = new WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
const rig = new CameraRig();
const plate = new Plate();
const sound = new Sound();
const stats: Stats = { fps: 0, drawCalls: 0, triangles: 0, vehicles: 0 };
const panel = createTuningPanel(stats);

let game: Game;
let world: World | Motorway;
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
let passed = 0; // places on the M-2 already announced

// ---- starting and stopping -------------------------------------------------

function load(map: RoadMap): void {
  vehicles?.dispose();
  holes?.dispose();
  world?.dispose();
  world = map.id === 'motorway' ? new Motorway(map, pictures, sky) : new World(map, renderer.capabilities.getMaxAnisotropy());
  const real = world instanceof Motorway && world.shadows;
  renderer.toneMapping = world instanceof Motorway ? NeutralToneMapping : NoToneMapping;
  renderer.shadowMap.enabled = real;
  ui.route.hidden = !map.length;
  vehicles = new VehicleView(world.scene, models, sky);
  holes = new PotholeView(world.scene, renderer.capabilities.getMaxAnisotropy());
  if (carModel) vehicles.setCar(carModel, plate.group);
  newGame(map);
}

function newGame(map: RoadMap): void {
  game = new Game(map, car, (Math.random() * 2 ** 31) | 0, {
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
    crash: (rolled) => { rig.hit(rolled ? 1.2 : 2.2); sound.crash(); navigator.vibrate?.(180); overTimer = rolled ? 2.8 : 1.6; },
  }, trafficLevels[trafficLevel]);
  runLevel = trafficLevel;
  passed = 0;
  vehicles.resetCar();
  rig.snap(game.player.x);
  lag = 0;
}

function play(map: RoadMap): void {
  if (game.map !== map) load(map);
  else newGame(map);
  sound.start();
  sound.setCar(car);
  setState('playing');
}

function setState(next: typeof state): void {
  state = next;
  const playing = state === 'playing';
  ui.menu.hidden = playing;
  ui.hud.hidden = state === 'menu';
  ui.touch.hidden = !(playing && touchScreen);
  ui.pause.hidden = !(playing && touchScreen);
  $('change-car').hidden = state !== 'paused' && state !== 'over';
  ui.resume.hidden = state !== 'paused';
  garage.show(state !== 'paused');
  ui.menu.classList.toggle('garage', state !== 'paused');
  if (state === 'menu') { ui.title.textContent = 'Pakistan Traffic Racer'; ui.result.textContent = ''; }
  if (!playing) input.release();
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (state === 'paused') { ui.title.textContent = 'Paused'; ui.result.textContent = ''; }
  if (state === 'over') {
    const key = `best:${game.map.id}${runLevel === 'normal' ? '' : `:${runLevel}`}`; // one best score per traffic level
    const best = Number(localStorage.getItem(key) ?? 0);
    const score = Math.floor(game.score);
    if (score > best) localStorage.setItem(key, String(score));
    ui.title.textContent = game.arrived ? 'Welcome to Islamabad' : score > best ? 'New best!' : game.rolled ? 'Rolled over' : 'Crashed';
    ui.result.textContent = `Score ${score.toLocaleString()}   Best ${Math.max(score, best).toLocaleString()}\n`
      + `${(game.player.s / 1000).toFixed(1)} km, ${game.nearMisses} near misses`;
    if (game.arrived) {
      const timeKey = `time:${game.map.id}`;
      const fastest = Math.min(game.time, Number(localStorage.getItem(timeKey) ?? Infinity));
      localStorage.setItem(timeKey, String(fastest));
      ui.result.textContent += `\nLahore to Islamabad in ${clockText(game.time)}   Fastest ${clockText(fastest)}`;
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
  if (game) { newGame(game.map); if (state === 'over') setState('menu'); }
}
const garage = new Garage($('garage'), car, looks.yourCar, (c) => void chooseCar(c), (colour) => playerPaint.value.set(colour));
new PlatePicker($('garage'), $<HTMLDialogElement>('plate'), plate.canvas, (choice) => plate.draw(choice));

ui.maps.append(createTrafficPicker((id) => {
  if (!game) return;
  if (state === 'paused') {
    game.traffic.level = game.potholes.level = trafficLevels[id]; // takes effect from here on
    if (trafficLevels[id].density < trafficLevels[runLevel].density) runLevel = id;
  }
  else if (state === 'menu') newGame(game.map);
}));
for (const map of MAPS) {
  const b = document.createElement('button');
  b.innerHTML = `<strong>${map.name}</strong><small>${map.blurb}</small>`;
  b.onclick = () => play(map);
  ui.maps.append(b);
}
$('change-car').onclick = () => { newGame(game.map); setState('menu'); };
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
  else if (code === 'KeyR' && state !== 'menu') play(game.map);
  else if (code === 'Enter' && state === 'over' && !(document.activeElement instanceof HTMLButtonElement)) play(game.map);
  else if (code === 'KeyC') { rig.view = (rig.view + 1) % VIEWS.length; popup(`${VIEWS[rig.view]} view`); }
  else if (state !== 'playing' && state !== 'paused' && (code === 'BracketLeft' || code === 'BracketRight')) garage.step(code === 'BracketLeft' ? -1 : 1);
  else if (code === 'KeyP' || code === 'Escape') {
    if (state === 'playing') setState('paused');
    else if (state === 'paused') setState('playing');
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') setState('paused'); });

function popup(text: string, urdu = ''): void {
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
let slowSeconds = 0;
let windowStart = performance.now();
function measure(now: number): void {
  frames++;
  if (now - windowStart < 1000) return;
  stats.fps = Math.round((frames * 1000) / (now - windowStart));
  stats.drawCalls = renderer.info.render.calls; // the last picture drawn, without the car's mirror
  stats.triangles = renderer.info.render.triangles;
  stats.vehicles = game.traffic.pool.reduce((n, v) => n + Number(v.active), 0);
  // Slow device: draw fewer pixels rather than stutter
  const slow = state === 'playing' && !document.hidden && stats.fps < 45 && now - windowStart < 1500;
  slowSeconds = slow ? slowSeconds + 1 : 0;
  if (slowSeconds >= 3 && quality > 0.8) {
    slowSeconds = 0;
    if (!(world instanceof Motorway && world.simplify())) {
      quality = Math.max(0.8, quality * 0.85);
      resize();
    }
  }
  frames = 0;
  windowStart = now;
}

// ---- main loop ----------------------------------------------------------------

const shown = { score: -1, speed: -1, distance: -1 };
function updateHud(): void {
  const score = Math.floor(game.score);
  const speed = Math.round(game.player.v * 3.6);
  const distance = Math.floor(game.player.s / 100);
  if (score !== shown.score) ui.score.textContent = (shown.score = score).toLocaleString();
  if (speed !== shown.speed) ui.speed.textContent = String((shown.speed = speed));
  const { length } = game.map;
  if (length && distance !== shown.distance) {
    ui.here.style.left = `${Math.min(100, (game.player.s / length) * 100)}%`;
    while (passed < PLACES.length && game.player.s > PLACES[passed].s - 60) {
      const p = PLACES[passed++];
      if (state === 'playing' && p.s > 0 && p.kind !== 'finish') popup(p.name, p.urdu);
    }
    ui.next.textContent = passed < PLACES.length ? `${PLACES[passed].name} ${((PLACES[passed].s - game.player.s) / 1000).toFixed(1)} km` : 'Islamabad';
  }
  if (distance !== shown.distance) ui.distance.textContent = `${((shown.distance = distance) / 10).toFixed(1)} km`;
}

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;

  // The game always advances in equal 1/60 s steps, whatever the screen's refresh rate.
  const running = state === 'playing';
  if (running) {
    lag += dt;
    while (lag >= STEP) {
      game.step(input.controls);
      lag -= STEP;
    }
    if ((game.crashed || game.arrived) && (overTimer -= dt) <= 0) setState('over');
  }
  const k = lag / STEP;
  const p = game.player;
  const s = p.prevS + (p.s - p.prevS) * k;
  const x = p.prevX + (p.x - p.prevX) * k;
  const visualDt = running ? dt : 0;
  world.update(s, visualDt);
  vehicles.update(game, k, visualDt, s, x);
  holes.update(game.potholes, s, visualDt);
  if (state === 'menu') rig.showroom(dt, x, car.length);
  else rig.update(game, visualDt, x);
  sound.update(game, running, input.controls.gas, input.controls.horn);
  updateHud();
  if (world instanceof Motorway) world.reflect(renderer, x);
  renderer.render(world.scene, rig.camera);
  measure(now);
}

try {
  renderer.shadowMap.type = PCFShadowMap;
  [pictures, models] = await Promise.all([loadPictures(renderer.capabilities.getMaxAnisotropy()), loadVehicles()]);
  sky = makeReflections(renderer, pictures.sky);
  await chooseCar(car);
  load(MAPS[0]);
  resize();
  ui.maps.hidden = false;
  setState('menu');
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  ui.result.textContent = 'The vehicle models could not be loaded. Check your connection and reload the page.';
}

if (import.meta.env.DEV) Object.assign(window, { dev: { get game() { return game; }, get world() { return world; }, rig, renderer, stats } });
