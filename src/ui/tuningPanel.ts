import GUI from 'lil-gui';
import { cars, tune, vehicleTuning } from '../config';

export interface Stats { fps: number; drawCalls: number; triangles: number; vehicles: number }

const NAMES: Record<string, string> = {
  driving: 'Driving (all cars)', rollover: 'Rolling over', body: 'Suspension', camera: 'Camera', traffic: 'Traffic', scoring: 'Scoring and crashes', sound: 'Sound',
  potholes: 'Potholes', respawn: 'After a crash', toll: 'Toll plazas', hud: 'Map and dashboard',
};

/** Live sliders for every number in config.ts. Built from the config itself, so new values appear by themselves. */
export function createTuningPanel(stats: Stats): GUI {
  const gui = new GUI({ title: 'Tuning (T to close)' });
  const perf = gui.addFolder('Performance');
  for (const k of ['fps', 'drawCalls', 'triangles', 'vehicles'] as const) perf.add(stats, k).listen().disable();

  const sliders = (folder: GUI, o: Record<string, unknown>) => {
    for (const [key, v] of Object.entries(o)) {
      if (typeof v === 'object') sliders(folder.addFolder(key).close(), v as Record<string, unknown>);
      if (typeof v !== 'number') continue;
      const max = v === 0 ? 1 : v <= 1 ? Math.max(1, v * 3) : v * 3;
      folder.add(o, key, 0, max, max > 100 ? 1 : max > 10 ? 0.1 : 0.005);
    }
  };
  for (const [name, group] of Object.entries(tune)) {
    const f = gui.addFolder(NAMES[name] ?? name);
    sliders(f, group);
    f.close();
  }
  const garage = gui.addFolder('Your cars').close();
  for (const car of Object.values(cars)) sliders(garage.addFolder(car.name).close(), car);
  const kinds = gui.addFolder('Traffic vehicles (affects new ones)').close();
  for (const [name, group] of Object.entries(vehicleTuning)) sliders(kinds.addFolder(name).close(), group);

  const copy = gui.add({
    copy: async () => {
      const text = JSON.stringify({ tune, cars, vehicleTuning }, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        copy.name('Copied');
      } catch {
        console.log(text);
        copy.name('Copy blocked: see browser console');
      }
      setTimeout(() => copy.name('Copy all values'), 1500);
    },
  }, 'copy').name('Copy all values');
  gui.add({ reset: () => gui.reset() }, 'reset').name('Back to config.ts values');
  return gui.hide();
}
