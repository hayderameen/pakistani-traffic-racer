import {
  type BufferGeometry, CanvasTexture, Color, Group, type Material, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene, SRGBColorSpace,
} from 'three';
import { online, plates, type PlateStyleId, tune } from '../config';
import { Is, type Pose } from '../online/motion';
import type { Look } from '../online/session';
import { CARS, type CarType } from '../sim/cars';
import { bendable } from './bend';
import { cleanPlateText, Plate } from './plate';
import { type CarModel, loadRealCar } from './realCars';
import { softShadow } from './vehicles';

export const carOf = (look: Look): CarType => CARS.find((c) => c.id === look.car) ?? CARS[0];

const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
const upright = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
let shadowLook: MeshBasicMaterial | undefined;

/** One friend's real car on the road: their model, paint and plate, with their name above it. */
class FriendCar {
  readonly root = new Group();
  private car = new Group();
  private shell = new Group();
  private shadow: Mesh;
  private tag: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private tagWidth = 1;
  private model?: CarModel;
  private plate = new Plate(192, true);
  private paint = new Color();
  private wheelTurn = 0;
  private near = false;
  private shown = '';
  private named = '';
  private loading = 0;
  type = CARS[0];

  constructor(private onLoaded: (o: Group) => void) {
    shadowLook ??= bendable(new MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.shadow = new Mesh(flat, shadowLook);
    this.tag = new Mesh(upright, bendable(new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })));
    this.tag.renderOrder = 10; // seen even when a lorry is in between
    this.car.rotation.order = 'YXZ';
    this.car.add(this.shell);
    this.root.add(this.shadow, this.car, this.tag);
    this.root.visible = false;
    this.share(this.root);
  }

  /** Changes only what is different, so it can be called at any time. */
  dress(look: Look, name: string, color: string): void {
    this.paint.set(look.paint);
    if (this.named !== name + color) { this.named = name + color; this.write(name, color); }
    const wanted = [look.car, look.style, look.plate].join('|');
    if (this.shown === wanted) return;
    this.shown = wanted;
    this.type = carOf(look);
    this.plate.draw({ style: (look.style in plates.styles ? look.style : Object.keys(plates.styles)[0]) as PlateStyleId, text: cleanPlateText(look.plate) });
    this.plate.fitTo(this.type.id);
    void this.load(this.type);
  }

  private async load(type: CarType): Promise<void> {
    const ticket = ++this.loading;
    const model = await loadRealCar(type, this.paint).catch(() => loadRealCar({ ...type, model: 'corolla' }, this.paint)).catch(() => undefined);
    if (ticket !== this.loading) { model?.dispose(); return; }
    if (!model) { setTimeout(() => { if (ticket === this.loading) void this.load(type); }, 3000); return; } // bad signal: a friend must never stay invisible
    this.car.clear();
    this.shell.clear();
    this.model?.dispose();
    this.model = model;
    this.shell.add(...model.body, this.plate.group);
    this.car.add(this.shell);
    for (const { object } of model.wheels) { object.rotation.order = 'YXZ'; this.car.add(object); }
    this.near = false;
    this.share(this.car);
    this.onLoaded(this.root);
  }

  private share(o: Group): void {
    o.traverse((q) => { q.frustumCulled = false; q.userData.shared = true; }); // the road's shape is only known to the graphics card
  }
  private castShadows(on: boolean): void {
    if (this.near === on) return;
    this.near = on;
    this.car.traverse((o) => {
      const m = o as Mesh<BufferGeometry, Material>;
      if (m.isMesh) { m.castShadow = on && !m.material.transparent; m.receiveShadow = on; }
    });
  }

  private write(name: string, color: string): void {
    const cv = document.createElement('canvas');
    const g = cv.getContext('2d')!;
    const font = '700 34px "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", Arial, sans-serif';
    g.font = font;
    cv.width = Math.ceil(g.measureText(name).width) + 32;
    cv.height = 64;
    g.font = font;
    g.fillStyle = color;
    g.beginPath(); g.roundRect(0, 0, cv.width, 48, 10); g.fill();
    g.beginPath(); g.moveTo(cv.width / 2 - 9, 47); g.lineTo(cv.width / 2 + 9, 47); g.lineTo(cv.width / 2, 62); g.fill();
    g.fillStyle = '#10130f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, cv.width / 2, 25);
    this.tag.material.map?.dispose();
    this.tag.material.map = new CanvasTexture(cv);
    this.tag.material.map.colorSpace = SRGBColorSpace;
    this.tag.material.needsUpdate = true;
    this.tagWidth = cv.width / cv.height;
  }

  /** `ahead`: metres in front of you */
  place(p: Pose, ahead: number, x: number, dt: number, now: number): void {
    const { type, model } = this;
    this.root.visible = !!model && ahead > -14 && ahead < online.carsVisible;
    if (!this.root.visible || !model) return;
    const k = this.near || dt === 0 ? 1 - Math.exp(-14 * Math.max(dt, 0.016)) : 1;
    // Rolled over, the car turns about its outer wheels, exactly as your own does
    const r = this.car.rotation;
    r.y += (p.turn - r.y) * k;
    r.z += (p.tilt - r.z) * k;
    const [sn, c] = [Math.abs(Math.sin(r.z)), Math.abs(Math.cos(r.z))];
    const centre = type.height / 2;
    this.car.position.set(x + Math.sin(r.z) * centre, (type.width / 2) * sn + centre * c - Math.cos(r.z) * centre, -ahead);
    this.shell.rotation.x += (p.pitch - this.shell.rotation.x) * k;
    this.shell.rotation.z += (p.lean - this.shell.rotation.z) * k;
    this.shell.position.x = -Math.sin(this.shell.rotation.z) * 0.35;
    const spin = (p.v * dt) / model.wheelRadius;
    this.wheelTurn = (this.wheelTurn - Math.min(spin, 0.9)) % (Math.PI * 2);
    for (const w of model.wheels) w.object.rotation.set(this.wheelTurn, w.front ? -p.steer : 0, 0);
    for (const m of model.tails) m.emissiveIntensity = p.bits & Is.Braking ? 2.6 : 0;
    this.car.visible = !(p.bits & Is.Ghost) || ((now / 1000) * tune.respawn.blinksPerSecond) % 1 > 0.4;
    this.castShadows(ahead < 100);
    this.shadow.position.set(x, 0, -ahead);
    this.shadow.rotation.y = r.y;
    this.shadow.scale.set(type.width * 1.5, 1, type.length * 1.17);

    this.tag.visible = online.nameTags > 0 && ahead > 3;
    const tall = Math.min(9, Math.max(0.42, ahead * 0.017)); // about the same size on the screen from far and near
    this.tag.scale.set(tall * this.tagWidth, tall, 1);
    this.tag.position.set(x, type.height + 0.25, -ahead);
    this.tag.material.opacity = Math.min(1, (ahead - 3) / 5);
  }

  dispose(): void {
    this.loading++;
    this.root.removeFromParent();
    this.model?.dispose();
    this.plate.dispose();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}

/** All friends' cars. */
export class FriendCars {
  private cars = new Map<string, FriendCar>();
  /** `prepare`: gets a new car ready for the graphics card, so that nothing stutters when it first appears */
  constructor(private prepare: (o: Group) => void) {}

  /** Who is in the session, and what they drive. Their models load straight away, so they are there at the start. */
  sync(mates: readonly { id: string; name: string; color: string; look: Look }[], scene?: Scene): void {
    for (const [id, c] of this.cars) if (!mates.some((m) => m.id === id)) { c.dispose(); this.cars.delete(id); }
    for (const m of mates) {
      let c = this.cars.get(m.id);
      if (!c) this.cars.set(m.id, (c = new FriendCar(this.prepare)));
      if (m.look.car) c.dress(m.look, m.name, m.color); // not known yet in the first moment
      if (scene && c.root.parent !== scene) scene.add(c.root);
    }
  }
  /** Before a road is thrown away, so that the cars survive. */
  detach(): void { for (const c of this.cars.values()) c.root.removeFromParent(); }
  get(id: string): FriendCar | undefined { return this.cars.get(id); }
}
