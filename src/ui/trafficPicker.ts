import { type TrafficLevelId, trafficLevels } from '../config';

const ids = Object.keys(trafficLevels) as TrafficLevelId[];
const saved = localStorage.getItem('traffic') as TrafficLevelId;

/** The traffic the player asked for. Remembered between visits. */
export let trafficLevel: TrafficLevelId = ids.includes(saved) ? saved : 'normal';

/** A row of buttons, calm to chaos. Also works while paused. */
export function createTrafficPicker(onChange: (id: TrafficLevelId) => void): HTMLElement {
  const root = document.createElement('div');
  root.className = 'levels';
  root.role = 'group';
  root.ariaLabel = 'Traffic';
  const title = document.createElement('span');
  title.textContent = 'Traffic';
  const row = document.createElement('div');
  const about = document.createElement('small');
  const show = () => {
    [...row.children].forEach((b, i) => { b.ariaPressed = String(ids[i] === trafficLevel); });
    about.textContent = trafficLevels[trafficLevel].about;
  };
  for (const id of ids) {
    const b = document.createElement('button');
    b.textContent = trafficLevels[id].name;
    b.onclick = () => {
      trafficLevel = id;
      localStorage.setItem('traffic', id);
      show();
      onChange(id);
    };
    row.append(b);
  }
  root.append(title, row, about);
  show();
  return root;
}
