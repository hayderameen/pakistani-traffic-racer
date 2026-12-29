// Lists what is inside a downloaded model, to help fill in cars.mjs:  node tools/list-parts.mjs models/file.glb
// Every material (or, with "parts", every part) with its triangles, colour and place: x across, y up, z along, each from 0 to 1.
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';

const [file, byPart] = process.argv.slice(2);
const b = readFileSync(file);
const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
const all = new Box3(); const groups = new Map();
const walk = (i, parent, path) => {
  const n = j.nodes[i];
  const m = (n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])))).premultiply(parent);
  for (const p of n.mesh === undefined ? [] : j.meshes[n.mesh].primitives) {
    const a = j.accessors[p.attributes.POSITION];
    const box = new Box3(new Vector3(...a.min), new Vector3(...a.max)).applyMatrix4(m);
    const mat = j.materials?.[p.material]; const name = byPart ? `${path.split('/').at(-1)}/${n.name} [${mat?.name}]` : mat?.name;
    const g = groups.get(name) ?? { box: new Box3(), t: 0, mat }; groups.set(name, g);
    g.box.union(box); all.union(box); g.t += (j.accessors[p.indices]?.count ?? a.count) / 3;
  }
  for (const c of n.children ?? []) walk(c, m, `${path}/${n.name}`);
};
for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, new Matrix4(), '');
const size = all.getSize(new Vector3());
console.log('size', size.toArray().map((v) => v.toFixed(3)).join(' '), 'min', all.min.toArray().map((v) => v.toFixed(3)).join(' '));
for (const [name, g] of groups) {
  const r = ['x', 'y', 'z'].map((k) => `${k} ${((g.box.min[k] - all.min[k]) / size[k]).toFixed(2)}-${((g.box.max[k] - all.min[k]) / size[k]).toFixed(2)}`).join('  ');
  const q = g.mat?.pbrMetallicRoughness ?? {};
  console.log(name, g.t, r, (q.baseColorFactor ?? [1, 1, 1, 1]).map((v) => v.toFixed(2)).join(), q.baseColorTexture ? 'picture' : '', g.mat?.alphaMode ?? '');
}
