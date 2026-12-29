// Turns the downloaded car files in models/ into small game-ready ones in public/models/cars/.
//   node tools/build-cars.mjs          all cars
//   node tools/build-cars.mjs alto     just one
// Each car gets  <id>.glb      the one you drive: paint, glass, pictures, separate wheels
//          and   <id>-far.glb  a very light one-piece version for traffic
// What each part of a file is (paint, glass, tyres...) is listed in cars.mjs.
// Uses macOS's own "sips" to shrink pictures.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Color, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { CARS } from './cars.mjs';

const root = new URL('..', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'cars-'));
const SIZES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const PLAIN = ['paint', 'glass', 'lens', 'redlens', 'tint']; // coloured by the game
const CODE = { paint: 255, tail: 170, head: 85, none: 0 };

// ---- reading ----------------------------------------------------------------

function readGlb(file) {
  const b = readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'glTF' || b.readUInt32LE(8) !== b.length) throw new Error(`${file} is damaged or incomplete`);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + n));
  const bin = b.subarray(28 + n);
  const accessor = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = SIZES[a.componentType];
    const w = WIDTH[a.type];
    const stride = v.byteStride || w * T.BYTES_PER_ELEMENT;
    const out = new Float64Array(a.count * w);
    const start = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    const dv = new DataView(bin.buffer);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    const div = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) out[k * w + c] = dv[get](start + k * stride + c * T.BYTES_PER_ELEMENT, true) / div;
    return out;
  };
  const image = (i) => {
    const im = json.images[i];
    const v = json.bufferViews[im.bufferView];
    return { bytes: bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), type: im.mimeType };
  };
  return { json, accessor, image };
}

/** Every triangle of the file, in world space: { mat, node, p:[9], n:[9], uv:[6] } */
function triangles({ json, accessor }, skip) {
  const out = [];
  // Some files hang their parts on a skeleton: work out where each bone ends up
  const world = [];
  const local = (n) => (n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(
    new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1]))));
  const place = (i, parent) => { world[i] = local(json.nodes[i]).premultiply(parent); for (const c of json.nodes[i].children ?? []) place(c, world[i]); };
  for (const i of json.scenes[json.scene ?? 0].nodes) place(i, new Matrix4());
  const bones = (json.skins ?? []).map((s) => { const inv = accessor(s.inverseBindMatrices); return s.joints.map((b, k) => new Matrix4().fromArray(inv, k * 16).premultiply(world[b])); });
  const walk = (i, parent, path) => {
    const n = json.nodes[i];
    const m = local(n).premultiply(parent);
    const name = `${path}/${n.name ?? ''}`;
    if (n.mesh !== undefined) {
      for (const prim of json.meshes[n.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4 || skip(json.materials?.[prim.material]?.name ?? '', name)) continue;
        const J = n.skin === undefined ? null : accessor(prim.attributes.JOINTS_0);
        const W = J && accessor(prim.attributes.WEIGHTS_0);
        const boneOf = (j) => { let best = 0; for (let k = 1; k < 4; k++) if (W[j * 4 + k] > W[j * 4 + best]) best = k; return bones[n.skin][J[j * 4 + best]]; };
        let at = m; let nm = new Matrix3().getNormalMatrix(m); let flip = m.determinant() < 0;
        const P = accessor(prim.attributes.POSITION);
        const N = prim.attributes.NORMAL !== undefined ? accessor(prim.attributes.NORMAL) : null;
        const U = prim.attributes.TEXCOORD_0 !== undefined ? accessor(prim.attributes.TEXCOORD_0) : null;
        const I = prim.indices !== undefined ? accessor(prim.indices) : P.map((_, k) => k).subarray(0, P.length / 3);
        const v = new Vector3();
        for (let k = 0; k < I.length; k += 3) {
          if (J && boneOf(I[k]) !== at) { at = boneOf(I[k]); nm = new Matrix3().getNormalMatrix(at); flip = at.determinant() < 0; }
          const t = { mat: prim.material, node: name, p: [], n: [], uv: [] };
          for (const c of flip ? [0, 2, 1] : [0, 1, 2]) {
            const j = I[k + c];
            v.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]).applyMatrix4(at); t.p.push(v.x, v.y, v.z);
            if (N) { v.set(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]).applyMatrix3(nm).normalize(); t.n.push(v.x, v.y, v.z); }
            t.uv.push(U ? U[j * 2] : 0, U ? U[j * 2 + 1] : 0);
          }
          if (!N) {
            const [a, b, c] = [0, 3, 6].map((o) => new Vector3(t.p[o], t.p[o + 1], t.p[o + 2]));
            const f = b.sub(a).cross(c.sub(a)).normalize();
            t.n.push(f.x, f.y, f.z, f.x, f.y, f.z, f.x, f.y, f.z);
          }
          out.push(t);
        }
      }
    }
    for (const c of n.children ?? []) walk(c, m, name);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) walk(i, new Matrix4(), '');
  return out;
}

// ---- pictures ---------------------------------------------------------------

/** Shrinks a picture. Also returns a way to read its colours. */
function picture({ bytes, type }, max, alpha) {
  const key = createHash('md5').update(bytes).digest('hex').slice(0, 10);
  const src = join(tmp, key + (type === 'image/png' ? '.png' : '.jpg'));
  writeFileSync(src, bytes);
  const out = join(tmp, `${key}-${max}.${alpha ? 'png' : 'jpg'}`);
  const w = Number(/pixelWidth: (\d+)/.exec(execFileSync('sips', ['-g', 'pixelWidth', src]).toString())[1]);
  const h = Number(/pixelHeight: (\d+)/.exec(execFileSync('sips', ['-g', 'pixelHeight', src]).toString())[1]);
  const size = Math.max(w, h) > max ? ['-Z', String(max)] : [];
  execFileSync('sips', [...size, '-s', 'format', alpha ? 'png' : 'jpeg', ...(alpha ? [] : ['-s', 'formatOptions', '82']), src, '--out', out], { stdio: 'pipe' });
  const bmpFile = join(tmp, `${key}.bmp`);
  execFileSync('sips', ['-Z', '256', '-s', 'format', 'bmp', src, '--out', bmpFile], { stdio: 'pipe' });
  const bmp = readFileSync(bmpFile);
  const [off, bw, bh, bpp] = [bmp.readUInt32LE(10), bmp.readInt32LE(18), bmp.readInt32LE(22), bmp.readUInt16LE(28) / 8];
  const row = Math.ceil((bw * bpp) / 4) * 4;
  const wrap = (t, n) => Math.min(n - 1, Math.floor((t - Math.floor(t)) * n));
  return {
    key: `${key}${alpha}`, bytes: readFileSync(out), type: alpha ? 'image/png' : 'image/jpeg',
    at: (u, v) => {
      const y = wrap(v, Math.abs(bh));
      const o = off + (bh > 0 ? bh - 1 - y : y) * row + wrap(u, bw) * bpp;
      return [bmp[o + 2] / 255, bmp[o + 1] / 255, bmp[o] / 255];
    },
  };
}

// ---- shrinking shapes ---------------------------------------------------------

/** Joins identical corners, then removes triangles that add the least to the shape. */
function mesh(tris, target, error, far = 0, rough = false, most = 0.07) {
  const seen = new Map();
  const pos = []; const att = []; const idx = [];
  for (const t of tris) {
    for (let c = 0; c < 3; c++) {
      const a = [t.n[c * 3], t.n[c * 3 + 1], t.n[c * 3 + 2], t.pic ? t.uv[c * 2] : 0, t.pic ? t.uv[c * 2 + 1] : 0, ...t.col];
      const key = [t.p[c * 3], t.p[c * 3 + 1], t.p[c * 3 + 2]].map((v) => Math.round(v * 20000)).join() + '|' + a.map((v) => Math.round(v * 250)).join();
      let i = seen.get(key);
      if (i === undefined) {
        seen.set(key, (i = pos.length / 3));
        pos.push(t.p[c * 3], t.p[c * 3 + 1], t.p[c * 3 + 2]);
        att.push(...a);
      }
      idx.push(i);
    }
  }
  let I = new Uint32Array(idx);
  const P = new Float32Array(pos);
  const A = new Float32Array(att);
  const goal = Math.floor(target) * 3;
  const bend = 0.5; // how much it cares about keeping the shading exact
  const shrink = (flags, e) => { [I] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 9, [bend, bend, bend, 0.5, 0.5, 1, 1, 1, 1], null, goal, e, flags); };
  if (goal < I.length) shrink(['Prune'], error);
  // Traffic: 'Prune' drops separate parts smaller than the error, so past `far` it stays off or whole doors would vanish
  if (far) {
    for (const e of [0.004, 0.01, 0.02, 0.04, 0.07].filter((q) => q <= most)) if (goal * 1.1 < I.length) shrink(e <= far ? ['Prune', 'Permissive'] : ['Permissive'], e);
    if (rough && goal * 1.1 < I.length) {
      [I] = MeshoptSimplifier.simplifySloppy(I, P, 3, null, goal, 0.2);
      // Rough trim can poke through the paint: tuck it in by about a centimetre
      if (rough === 'tuck') for (let i = 0; i < P.length; i++) P[i] = i % 3 === 1 ? 0.6 + (P[i] - 0.6) * 0.98 : P[i] * 0.985;
    }
  }
  // Still too heavy: allow hard edges to be merged as well
  else if (goal * 1.15 < I.length) for (const e of [error, error * 3, error * 8]) if (goal * 1.3 < I.length) shrink(['Prune', 'Permissive'], e);
  const map = new Map();
  const order = [];
  const index = Array.from(I, (i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
  return { index, order, P, A };
}

/**
 * Keeps only the triangles that can be seen from outside, looking from 25 directions, and turns
 * each to face the viewer. Seats, inner panels and engine parts would waste the traffic car's few triangles.
 */
function visible(tris) {
  const N = 420; const span = 6; const depth = new Float32Array(N * N);
  const views = [[0, Math.PI / 2]];
  for (const up of [0.06, 0.4, 0.85]) for (let k = 0; k < 8; k++) views.push([(k * Math.PI) / 4 + up, up]);
  const seen = new Uint8Array(tris.length); const side = new Float32Array(tris.length);
  const S = new Float32Array(tris.length * 9);
  for (const [turn, up] of views) {
    const d = [Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)]; // towards the viewer
    const r = [Math.cos(turn), 0, -Math.sin(turn)];
    const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
    depth.fill(-1e9);
    tris.forEach((t, i) => {
      for (let c = 0; c < 3; c++) {
        const [x, y, z] = [t.p[c * 3], t.p[c * 3 + 1] - 0.75, t.p[c * 3 + 2]];
        S[i * 9 + c * 3] = ((x * r[0] + y * r[1] + z * r[2]) / span + 0.5) * N;
        S[i * 9 + c * 3 + 1] = ((x * u[0] + y * u[1] + z * u[2]) / span + 0.5) * N;
        S[i * 9 + c * 3 + 2] = x * d[0] + y * d[1] + z * d[2];
      }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = S.subarray(i * 9, i * 9 + 9);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) return;
      for (let py = Math.max(0, Math.ceil(Math.min(ay, by, cy))); py <= Math.min(N - 1, Math.max(ay, by, cy)); py++) {
        for (let px = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); px <= Math.min(N - 1, Math.max(ax, bx, cx)); px++) {
          const w1 = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area;
          const w2 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area;
          if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = az + w1 * (bz - az) + w2 * (cz - az);
          if (z > depth[py * N + px]) depth[py * N + px] = z;
        }
      }
    });
    for (let i = 0; i < tris.length; i++) {
      const o = i * 9;
      const [x, y, z] = [0, 1, 2].map((k) => (S[o + k] + S[o + 3 + k] + S[o + 6 + k]) / 3);
      const at = Math.round(y) * N + Math.round(x);
      if (z < depth[at] - 0.02) continue;
      const facing = (S[o + 3] - S[o]) * (S[o + 7] - S[o + 1]) - (S[o + 4] - S[o + 1]) * (S[o + 6] - S[o]);
      if (Math.abs(facing) < 1e-6) continue;
      seen[i] = 1; side[i] += Math.abs(facing) > 0 ? facing : 0;
    }
  }
  const swap = (a, n) => [...a.slice(0, n), ...a.slice(2 * n), ...a.slice(n, 2 * n)];
  return tris.filter((t, i) => seen[i] && ((t.back = side[i] < 0), true)).map((t) => (t.back ? { ...t, p: swap(t.p, 3), n: swap(t.n, 3).map((q) => -q) } : t));
}

// ---- writing ------------------------------------------------------------------

class Writer {
  json = { asset: { version: '2.0', generator: 'build-cars' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [{ wrapS: 10497, wrapT: 10497, magFilter: 9729, minFilter: 9987 }], accessors: [], bufferViews: [] };
  chunks = [];
  size = 0;
  view(buf, target) {
    const b = Buffer.from(buf.buffer ?? buf, buf.byteOffset ?? 0, buf.byteLength);
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: b.length, ...(target && { target }) });
    const pad = (4 - (b.length % 4)) % 4;
    this.chunks.push(b, Buffer.alloc(pad));
    this.size += b.length + pad;
    return this.json.bufferViews.length - 1;
  }
  attr(array, type, componentType, count, extra) {
    this.json.accessors.push({ bufferView: this.view(array, extra?.index ? 34963 : 34962), type, componentType, count, ...(extra?.normalized && { normalized: true }), ...(extra?.min && { min: extra.min, max: extra.max }) });
    return this.json.accessors.length - 1;
  }
  shape({ index, order, P, A }, { uv, color }) {
    const n = order.length;
    const p = new Float32Array(n * 3); const nn = new Int8Array(n * 4); const t = new Float32Array(n * 2); const c = new Uint8Array(n * 4);
    order.forEach((o, i) => {
      for (let k = 0; k < 3; k++) { p[i * 3 + k] = P[o * 3 + k]; nn[i * 4 + k] = Math.round(A[o * 9 + k] * 127); }
      t[i * 2] = A[o * 9 + 3]; t[i * 2 + 1] = A[o * 9 + 4];
      for (let k = 0; k < 4; k++) c[i * 4 + k] = Math.round(Math.min(1, A[o * 9 + 5 + k]) * 255);
    });
    const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
    p.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
    const normals = this.attr(nn, 'VEC3', 5120, n, { normalized: true });
    this.json.bufferViews.at(-1).byteStride = 4;
    const attributes = { POSITION: this.attr(p, 'VEC3', 5126, n, { min, max }), NORMAL: normals };
    if (uv) attributes.TEXCOORD_0 = this.attr(t, 'VEC2', 5126, n);
    if (color) attributes.COLOR_0 = this.attr(c, 'VEC4', 5121, n, { normalized: true });
    const I = n > 65535 ? new Uint32Array(index) : new Uint16Array(index);
    return { attributes, indices: this.attr(I, 'SCALAR', n > 65535 ? 5125 : 5123, index.length, { index: true }) };
  }
  texture(pic) {
    this.pics ??= new Map();
    if (!this.pics.has(pic.key)) {
      this.json.images.push({ bufferView: this.view(pic.bytes), mimeType: pic.type });
      this.json.textures.push({ source: this.json.images.length - 1, sampler: 0 });
      this.pics.set(pic.key, this.json.textures.length - 1);
    }
    return this.pics.get(pic.key);
  }
  save(file) {
    this.json.buffers = [{ byteLength: this.size }];
    for (const k of ['materials', 'textures', 'images']) if (!this.json[k].length) delete this.json[k];
    let j = Buffer.from(JSON.stringify(this.json));
    j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
    const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + this.size, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16);
    const mid = Buffer.alloc(8); mid.writeUInt32LE(this.size, 0); mid.write('BIN\0', 4);
    writeFileSync(file, Buffer.concat([head, j, mid, ...this.chunks]));
    return 28 + j.length + this.size;
  }
}

/** A dark block just inside the windows, so thinned-out glass never shows daylight through the car. */
function darkCore(glass) {
  const pts = glass.flatMap((t) => [0, 3, 6].map((i) => t.p.slice(i, i + 3)));
  const cut = (list, q) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];
  const ys = pts.map((p) => p[1]);
  const [low, high] = [cut(ys, 0.03), cut(ys, 0.97)];
  const ring = (from, to, y) => {
    const band = pts.filter((p) => p[1] >= from && p[1] <= to);
    const centre = (cut(band.map((p) => p[2]), 0.02) + cut(band.map((p) => p[2]), 0.98)) / 2;
    const x = cut(band.filter((p) => p[2] > centre).map((p) => Math.abs(p[0])), 0.9) - 0.09; // rear half only: door mirrors are glass too
    const [a, b] = [cut(band.map((p) => p[2]), 0.02) + 0.25, cut(band.map((p) => p[2]), 0.98) - 0.12];
    return [[-x, y, a], [x, y, a], [x, y, b], [-x, y, b]];
  };
  const step = (high - low) * 0.25;
  const middle = ring(low, low + step, low + 0.03);
  const top = ring(high - step, high, high - 0.05);
  const rings = [middle.map(([x, , z]) => [x * 0.95, low - 0.3, z]), middle, top];
  const out = [];
  const add = (a, b, c) => {
    const [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    const unit = n.map((q) => q / l);
    out.push({ ...glass[0], p: [...a, ...b, ...c], n: [...unit, ...unit, ...unit] });
  };
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    const [a, b, c, d] = [rings[r][i], rings[r][(i + 1) % 4], rings[r + 1][(i + 1) % 4], rings[r + 1][i]];
    add(a, d, c); add(a, c, b);
  }
  add(top[0], top[3], top[2]); add(top[0], top[2], top[1]);
  return out;
}

/** A plain wheel for traffic: tyre, side wall and rim, 60 triangles. */
function simpleWheel(h, rim) {
  const out = [];
  const side = Math.sign(h.x);
  const N = 12;
  const at = (i, r, x) => { const a = (i / N) * Math.PI * 2; return [h.x + side * x, h.y + Math.sin(a) * r, h.z + Math.cos(a) * r]; };
  // Mirroring for the left side turns triangles inside out, so swap two corners back
  const tri = (a, b, c, n, col) => out.push({ p: side > 0 ? [...a, ...b, ...c] : [...a, ...c, ...b], n: n ?? (side > 0 ? [a, b, c] : [a, c, b]).flatMap((q) => [0, (q[1] - h.y) / h.r, (q[2] - h.z) / h.r]), uv: [0, 0, 0, 0, 0, 0], col: [...col, 0] });
  const flat = [side, 0, 0, side, 0, 0, side, 0, 0];
  const black = [0.012, 0.012, 0.013];
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [at(i, h.r, h.w), at(i + 1, h.r, h.w), at(i, h.r, -h.w), at(i + 1, h.r, -h.w)];
    const [e, f] = [at(i, h.r * 0.68, h.w), at(i + 1, h.r * 0.68, h.w)];
    tri(a, b, c, null, black); tri(b, d, c, null, black);
    tri(a, e, b, flat, black); tri(b, e, f, flat, black);
    tri(e, at(0, 0, h.w * 0.8), f, flat, i % 2 ? rim : rim.map((q) => q * 0.35));
  }
  return out;
}

// ---- one car --------------------------------------------------------------------

function build(id, spec) {
  const file = join(root, 'models', spec.file);
  if (!existsSync(file)) return console.log(`${id.padEnd(12)} waiting for models/${spec.file}`);
  const glb = readGlb(file);
  const mats = glb.json.materials ?? [];
  const nameOf = (t) => mats[t.mat]?.name ?? '';
  const known = new Map(); // the answer is the same for every triangle of a part, so remember it
  const matches = (list, name, node) => {
    if (!known.has(list)) known.set(list, new Map());
    const key = `${name}|${node}`; const seen = known.get(list);
    if (!seen.has(key)) seen.set(key, list.some((r) => (r instanceof RegExp ? r.test(name) || r.test(node) : r === name)));
    return seen.get(key);
  };
  const is = (list, t) => !!list && matches(list, nameOf(t), t.node);
  let tris = triangles(glb, (name, node) => !!spec.skip && matches(spec.skip, name, node));

  // Turn to face -z, scale to the real length, stand it on the road
  const turn = new Matrix4().makeRotationY(((spec.turn ?? 0) * Math.PI) / 180);
  const v = new Vector3();
  const each = (t, m, key) => { for (let c = 0; c < 9; c += 3) { v.fromArray(t[key], c).applyMatrix4(m); v.toArray(t[key], c); } };
  for (const t of tris) { each(t, turn, 'p'); each(t, turn, 'n'); }
  const bounds = (list) => {
    const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    for (const t of list) for (let i = 0; i < 9; i++) { b.min[i % 3] = Math.min(b.min[i % 3], t.p[i]); b.max[i % 3] = Math.max(b.max[i % 3], t.p[i]); }
    return b;
  };
  if (spec.frontWheelsFromRear) { // this file has its front wheels turned to one side
    const isWheel = (t) => is(spec.tyre, t);
    const rear = tris.filter((t) => isWheel(t) && t.p[2] > 0);
    tris = tris.filter((t) => !isWheel(t) || t.p[2] > 0);
    for (const t of rear) tris.push({ ...t, p: t.p.map((q, i) => (i % 3 === 2 ? q + spec.frontWheelsFromRear : q)), n: [...t.n], uv: [...t.uv] });
  }
  const b = bounds(tris);
  if (!spec.whole) b.min[1] = bounds(tris.filter((t) => is(spec.ground ?? spec.tyre, t))).min[1];
  const s = spec.length / (b.max[2] - b.min[2]);
  const place = new Matrix4().makeScale(s, s, s).multiply(new Matrix4().makeTranslation(-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2));
  for (const t of tris) each(t, place, 'p');

  // Wheels: found from the tyres, one per corner
  const corner = (t) => { const m = mid(t); return (m[0] < 0 ? 0 : 1) + (m[2] < 0 ? 0 : 2); };
  const tyres = tris.filter((t) => is(spec.hub ?? spec.tyre, t));
  const hubs = (spec.whole ? [] : [0, 1, 2, 3]).map((k) => {
    const w = bounds(tyres.filter((t) => corner(t) === k));
    return { x: (w.min[0] + w.max[0]) / 2, y: (w.min[1] + w.max[1]) / 2, z: (w.min[2] + w.max[2]) / 2, r: (w.min[1] + w.max[1]) / 2, w: (w.max[0] - w.min[0]) / 2 };
  });
  const wheelOf = (t) => {
    if (spec.whole) return -1;
    // Everything inside the wheel turns with it, unless the file names its rims
    if (spec.rim ? !is(spec.tyre, t) && !is(spec.rim, t) : is(spec.paint, t) || is(spec.glass, t)) return -1;
    const k = corner(t); const h = hubs[k];
    const inside = [0, 3, 6].every((c) => Math.hypot(t.p[c + 1] - h.y, t.p[c + 2] - h.z) < h.r * 1.03 && Math.abs(t.p[c] - h.x) < h.w + (spec.rim ? 0.12 : spec.wide ?? 0.015));
    return inside ? k : -1;
  };

  // What each triangle is
  const pics = new Map();
  const pictureFor = (t) => {
    const m = mats[t.mat];
    const tex = m?.pbrMetallicRoughness?.baseColorTexture ?? m?.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture;
    if (!tex) return null;
    if (!pics.has(t.mat)) pics.set(t.mat, picture(glb.image(glb.json.textures[tex.index].source), spec.picture ?? 512, (m.alphaMode ?? 'OPAQUE') !== 'OPAQUE' && !is(spec.inside, t)));
    return pics.get(t.mat);
  };
  for (const t of tris) {
    const m = mats[t.mat] ?? {};
    const f = m.pbrMetallicRoughness?.baseColorFactor ?? m.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseFactor ?? [0.8, 0.8, 0.8, 1];
    const c = mid(t);
    // Some files shade a surface as if it faced the other way, which makes it look pale: match it to its real side
    const [e, g] = [3, 6].map((o) => [0, 1, 2].map((i) => t.p[o + i] - t.p[i]));
    const facing = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    if (facing.reduce((sum, q, i) => sum + q * (t.n[i] + t.n[i + 3] + t.n[i + 6]), 0) < 0) t.n = t.n.map((q) => -q);
    const pic = pictureFor(t);
    t.wheel = wheelOf(t);
    t.sample = pic ? pic.at((t.uv[0] + t.uv[2] + t.uv[4]) / 3, (t.uv[1] + t.uv[3] + t.uv[5]) / 3) : null;
    t.flat = t.sample ? new Color().setRGB(...t.sample, 'srgb').toArray().map((q, i) => q * f[i]) : f.slice(0, 3);
    const forced = Object.entries(spec.color ?? {}).find(([n]) => n === nameOf(t));
    if (forced) t.flat = new Color(forced[1]).toArray();
    t.tail = is(spec.tail, t) && c[2] > spec.length * 0.25;
    t.head = is(spec.head, t) && c[2] < -spec.length * 0.25;
    if (is(spec.paint, t)) t.role = 'paint';
    else if (is(spec.lens, t)) t.role = 'lens';
    else if (is(spec.redLens, t)) t.role = 'redlens';
    else if (is(spec.tint, t)) t.role = 'tint';
    else if (is(spec.glass, t)) t.role = 'glass';
    else if (t.tail) t.role = 'tail';
    else if (t.head) t.role = 'head';
    else if (pic && !forced) t.role = 'tex';
    else if (is(spec.chrome, t)) t.role = 'chrome';
    else if (is(spec.tyre, t)) t.role = 'rubber';
    else t.role = 'trim';
    // Clear covers over the lamps, as opposed to windows
    if (t.role === 'glass' && Math.abs(c[2]) > spec.length * 0.33 && c[1] < (spec.waist ?? 0.95)) t.role = 'lens';
    if (t.role === 'lens' && c[2] > 0 && !spec.clearRear) t.role = 'redlens';
    if (t.wheel >= 0 && ['tail', 'glass', 'lens', 'redlens', 'tint'].includes(t.role)) t.role = 'trim';
    if (t.wheel >= 0 && spec.rimColor) {
      const h = hubs[t.wheel];
      const d = Math.hypot(c[1] - h.y, c[2] - h.z) / h.r;
      if (d < (spec.rimSize ?? 0.72)) { t.role = 'chrome'; t.flat = new Color(spec.rimColor).toArray(); } else { t.role = 'rubber'; t.flat = [0.012, 0.012, 0.013]; }
    }
    if (spec.fix) spec.fix(t, c, nameOf(t));
    t.pic = ['tex', 'tail', 'head'].includes(t.role) ? pic : null;
    t.alpha = (m.alphaMode ?? 'OPAQUE') !== 'OPAQUE' && !is(spec.inside, t);
  }
  tris = tris.filter((t) => t.role !== 'drop');

  if (spec.add) tris.push(...spec.add().map((t) => ({ mat: -1, node: 'added', wheel: -1, uv: [0, 0, 0, 0, 0, 0], pic: null, ...t })));

  // ---- the car you drive
  const w = new Writer();
  // The game puts its own number plates on the car you drive
  const withPlates = tris;
  if (spec.oldPlate) tris = tris.filter((t) => !spec.oldPlate(mid(t), nameOf(t), t.node));
  // Share out the triangles: big parts get more, but not in full proportion, and the inside gets few
  const groupOf = (t) => `${t.role}|${t.pic?.key ?? ''}|${t.wheel < 0 ? '' : 'w'}|${is(spec.inside, t) ? 'in' : ''}`;
  const sizes = new Map();
  for (const t of tris) sizes.set(groupOf(t), (sizes.get(groupOf(t)) ?? 0) + 1);
  const want = (k, scale) => Math.min(sizes.get(k), scale * sizes.get(k) ** 0.7 * (k.endsWith('in') ? 0.35 : k.startsWith('paint') ? 1.6 : 1));
  let scale = 1e6;
  for (let lo = 0, hi = 1e4, i = 0; i < 40; i++) { scale = (lo + hi) / 2; if ([...sizes.keys()].reduce((n, k) => n + want(k, scale), 0) > (spec.triangles ?? 34000)) hi = scale; else lo = scale; }
  let total = 0; let size = 0;
  const dir = join(root, 'public/models/cars');
  mkdirSync(dir, { recursive: true });
  const material = new Map();
  const add = (list, node, origin) => {
    const groups = new Map();
    for (const t of list) {
      const key = groupOf(t);
      if (!groups.has(key)) groups.set(key, []);
      const plain = t.pic || PLAIN.includes(t.role);
      groups.get(key).push({ ...t, p: t.p.map((q, i) => q - origin[i % 3]), col: plain ? [1, 1, 1, 1] : [...t.flat, 1] });
    }
    const primitives = [];
    for (const [group, g] of groups) {
      const key = group.split('|').slice(0, 2).join('|');
      const { role, pic, alpha } = g[0];
      const m = mesh(g, Math.max(60, g.length * (want(group, scale) / sizes.get(group))), group.endsWith('in') ? 0.05 : group.startsWith('paint') ? 0.0025 : 0.01);
      if (!m.index.length) continue;
      total += m.index.length / 3;
      if (!material.has(key)) {
        w.json.materials.push({
          name: role, doubleSided: true, ...(pic && alpha && { alphaMode: 'BLEND' }),
          pbrMetallicRoughness: { metallicFactor: role === 'chrome' ? 0.9 : 0, roughnessFactor: { chrome: 0.25, rubber: 0.9, tail: 0.2, head: 0.2 }[role] ?? 0.55, ...(pic && { baseColorTexture: { index: w.texture(pic) } }) },
        });
        material.set(key, w.json.materials.length - 1);
      }
      primitives.push({ ...w.shape(m, { uv: !!pic, color: !pic && !PLAIN.includes(role) }), material: material.get(key) });
    }
    w.json.meshes.push({ primitives });
    w.json.nodes.push({ name: node, mesh: w.json.meshes.length - 1, translation: origin });
    w.json.scenes[0].nodes.push(w.json.nodes.length - 1);
  };
  if (!spec.whole) {
    add(tris.filter((t) => t.wheel < 0), 'body', [0, 0, 0]);
    hubs.forEach((h, k) => add(tris.filter((t) => t.wheel === k), `wheel${k}`, [h.x, h.y, h.z]));
    size = w.save(join(dir, `${id}.glb`));
  }

  if (!spec.traffic) return console.log(`${id.padEnd(12)} ${tris.length} -> ${total} triangles, ${(size / 1024).toFixed(0)} KB`);

  // ---- the traffic version: one piece, no pictures
  const far = new Writer();
  const list = withPlates.filter((t) => !is(spec.inside, t)).map((t) => {
    const lamp = t.role === 'lens';
    const red = (t.tail && t.flat[0] > t.flat[1] * 1.7) || t.role === 'redlens';
    const lens = (t.head && Math.min(...t.flat) > 0.2) || (lamp && mid(t)[2] < 0) || (is(spec.headCover, t) && mid(t)[2] < -spec.length * 0.25);
    const code = t.role === 'paint' ? CODE.paint : red ? CODE.tail : lens ? CODE.head : CODE.none;
    const q = t.role === 'glass' || t.role === 'tint' ? [0.009, 0.013, 0.018] : t.flat;
    t.code = code;
    return { ...t, pic: null, uv: [0, 0, 0, 0, 0, 0], col: [...(code ? [1, 1, 1] : q.map((x) => Math.round(x * 12) / 12 * 0.9 + 0.005)), code / 255] };
  });
  const rims = list.filter((t) => t.wheel >= 0 && Math.max(...t.flat) > 0.06);
  const rim = [0, 1, 2].map((k) => rims.reduce((n, t) => n + t.flat[k], 0) / Math.max(1, rims.length));
  // The body, the windows and the rest each get their own share, so none of them collapses
  // Very detailed files: thin each part out first. Otherwise the visibility test leaves ragged holes that cannot be simplified
  const piles = new Map();
  for (const t of list) if (t.wheel < 0) { const key = `${t.role}|${t.code}|${t.pic || !PLAIN.includes(t.role) ? t.mat : ""}`; if (!piles.has(key)) piles.set(key, []); piles.get(key).push(t); }
  const thinned = [...piles.values()].flatMap((pile) => {
    if (pile.length < 6000 || spec.whole) return pile;
    const m = mesh(pile, 6000, 0.004);
    return Array.from({ length: m.index.length / 3 }, (_, i) => {
      const at = m.index.slice(i * 3, i * 3 + 3).map((q) => m.order[q]);
      return { ...pile[0], p: at.flatMap((o) => [...m.P.subarray(o * 3, o * 3 + 3)]), n: at.flatMap((o) => [...m.A.subarray(o * 9, o * 9 + 3)]) };
    });
  });
  const outside = visible(thinned);
  const lamp = (t) => t.code === CODE.tail || t.code === CODE.head;
  const windows = (t) => t.role === 'glass' || t.role === 'tint';
  // [which parts, share of the triangles, how big a separate part may be dropped, small trim may be done roughly]
  // A one-piece vehicle shares its triangles between its materials instead, so their colours stay clean
  const heaps = new Map();
  if (spec.whole) for (const t of outside) heaps.set(t.mat, (heaps.get(t.mat) ?? 0) + 1);
  const sum = [...heaps.values()].reduce((n, q) => n + q ** 0.6, 0);
  const kinds = spec.whole ? [...heaps].map(([m, q]) => [(t) => t.mat === m, q ** 0.6 / sum, 0.02, true]) : [
    [(t) => t.role === 'paint', 0.5, 0.02], [windows, 0.1, 0.02], [lamp, 0.12, 0.01, true],
    [(t) => t.role !== 'paint' && !windows(t) && !lamp(t), 0.28, 0.07, 'tuck'],
  ];
  const parts = [...kinds.map(([k, share, drop, rough]) => mesh(outside.filter(k), (spec.far ?? 2800) * share, 0.003, drop, rough, spec.dents)), ...(spec.whole ? [] : [mesh(hubs.flatMap((h) => simpleWheel(h, rim)), 1e9, 0)])];
  if (!spec.whole) parts.push(mesh(darkCore(outside.filter(windows)), 1e9, 0));
  if (process.env.PARTS) console.log(id, 'paint, windows, lamps, rest, wheels:', parts.map((m) => m.index.length / 3).join(' '));
  const one = { index: [], order: [], P: [], A: [] };
  for (const p of parts.filter((m) => m.index.length)) {
    const at = one.order.length;
    p.order.forEach((o) => { one.order.push(one.order.length); for (let k = 0; k < 3; k++) one.P.push(p.P[o * 3 + k]); for (let k = 0; k < 9; k++) one.A.push(p.A[o * 9 + k]); });
    p.index.forEach((i) => one.index.push(i + at));
  }
  far.json.meshes.push({ primitives: [far.shape(one, { color: true })] });
  const box = (test) => { const g = list.filter(test); if (!g.length) return null; const q = bounds(g.map((t) => ({ p: t.p.map((x, i) => (i % 3 ? x : Math.abs(x))) }))); return { x: (q.min[0] + q.max[0]) / 2, y: (q.min[1] + q.max[1]) / 2, w: q.max[0] - q.min[0], h: q.max[1] - q.min[1], back: q.max[2], front: q.min[2] }; };
  const [tail, head] = [box((t) => t.code === CODE.tail), box((t) => t.code === CODE.head)];
  if (!tail || !head) throw new Error(`${id}: no ${tail ? 'front' : 'rear'} lamps found, check head, lens, tail and redLens in cars.mjs`);
  far.json.nodes.push({ name: 'far', mesh: 0, extras: { tail, head } });
  far.json.scenes[0].nodes.push(0);
  const farSize = far.save(join(dir, `${id}-far.glb`));

  const q = bounds(tris.filter((t) => t.role === 'paint'));
  console.log(`${id.padEnd(12)} ${tris.length} -> ${total} triangles, ${(size / 1024).toFixed(0)} KB; traffic ${one.index.length / 3}, ${(farSize / 1024).toFixed(0)} KB`
    + ` | body ${(q.max[0] - q.min[0]).toFixed(2)} wide, ${(q.max[1]).toFixed(2)} high | wheels ${hubs.map((h) => `${h.x.toFixed(2)},${h.z.toFixed(2)},r${h.r.toFixed(2)}`).join(' ')}`);
}
/**
 * The painted truck: its many small pictures are packed into one. Writes the shape, the pictures (truck.jpg) and
 * a black and white cut-out for the edges (truck-cut.png). The square at 0,512 is left free for the tailgate, painted by the game.
 */
function buildTruck() {
  const file = join(root, 'models/pakistani_truck.glb');
  if (!existsSync(file)) return console.log('truck        waiting for models/pakistani_truck.glb');
  const glb = readGlb(file); const mats = glb.json.materials;
  const size = { x: 2.46, y: 4.05, z: 7.9 };
  const source = (t) => { const i = mats[t.mat].pbrMetallicRoughness?.baseColorTexture?.index; return i === undefined ? -1 : glb.json.textures[i].source; };
  // the wheels, axles and see-through bed are replaced by simple shapes in the game
  const tris = triangles(glb, (name) => /^Tex_0081|^Box_0010|_NONE$/.test(name));
  const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  for (const t of tris) t.p.forEach((q, i) => { b.min[i % 3] = Math.min(b.min[i % 3], q); b.max[i % 3] = Math.max(b.max[i % 3], q); });
  const used = [...new Set(tris.map(source))];
  const count = (i) => tris.filter((t) => source(t) === i).length;
  used.sort((p, q) => count(q) - count(p));
  const S = 1024; const atlas = Buffer.alloc(S * S * 3); const cut = Buffer.alloc(S * S * 3, 255); const spot = new Map();
  used.forEach((img, k) => {
    const [x, y, w, h] = k === 0 ? [0, 0, 1024, 512] : [320 + ((k - 1) % 4) * 176, 512 + Math.floor((k - 1) / 4) * 128, 176, 128];
    if (k > 16) throw new Error('too many pictures for the truck');
    spot.set(img, [x, y, w, h]);
    const { bytes } = glb.image(img); const src = join(tmp, `t${k}`); const out = `${src}.bmp`;
    writeFileSync(src, bytes);
    execFileSync('sips', ['-z', String(h), String(w), '-s', 'format', 'bmp', src, '--out', out], { stdio: 'pipe' });
    const bmp = readFileSync(out); const [off, bh, bpp] = [bmp.readUInt32LE(10), bmp.readInt32LE(22), bmp.readUInt16LE(28) / 8]; const row = Math.ceil((w * bpp) / 4) * 4;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = off + (bh > 0 ? h - 1 - j : j) * row + i * bpp; const to = ((y + j) * S + x + i) * 3;
      for (let c = 0; c < 3; c++) { atlas[to + c] = bmp[o + c]; cut[to + c] = bpp === 4 ? bmp[o + 3] : 255; }
    }
  });
  const save = (data, name, args) => {
    const head = Buffer.alloc(54); head.write('BM'); head.writeUInt32LE(54 + data.length, 2); head.writeUInt32LE(54, 10); head.writeUInt32LE(40, 14); head.writeInt32LE(S, 18); head.writeInt32LE(-S, 22); head.writeUInt16LE(1, 26); head.writeUInt16LE(24, 28);
    const f = join(tmp, `${name}.bmp`); writeFileSync(f, Buffer.concat([head, data]));
    execFileSync('sips', [...args, f, '--out', join(root, 'public/models', name)], { stdio: 'pipe' });
  };
  save(atlas, 'truck.jpg', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80']);
  save(cut, 'truck-cut.png', ['-Z', '512', '-s', 'format', 'png']);
  const list = tris.map((t) => {
    const [x, y, w, h] = spot.get(source(t));
    // turned round to face -z, and stretched to the real proportions of a Bedford-style lorry
    const p = t.p.map((q, i) => { const a = i % 3; const k = (q - b.min[a]) / (b.max[a] - b.min[a]); return a === 1 ? 0.42 + k * (size.y - 0.42) : (0.5 - k) * size['xyz'[a]]; });
    const edge = (q, from, len) => (from + 1 + Math.min(1, Math.max(0, q)) * (len - 2)) / S;
    return { p, n: t.n.map((q, i) => (i % 3 === 1 ? q : -q)), uv: t.uv.map((q, i) => (i % 2 ? edge(q, y, h) : edge(q, x, w))), pic: true, col: [1, 1, 1, 1] };
  });
  const w = new Writer();
  w.json.meshes.push({ primitives: [w.shape(mesh(list, 1e9, 0), { uv: true })] });
  w.json.nodes.push({ name: 'truck', mesh: 0 }); w.json.scenes[0].nodes.push(0);
  console.log(`truck        ${list.length} triangles, ${used.length} pictures, ${(w.save(join(root, 'public/models/truck.glb')) / 1024).toFixed(0)} KB, biggest picture ${used[0]}`);
}
const mid = (t) => [0, 1, 2].map((k) => (t.p[k] + t.p[k + 3] + t.p[k + 6]) / 3);

await MeshoptSimplifier.ready;
const wanted = process.argv.slice(2);
for (const [id, spec] of Object.entries(CARS)) if (!wanted.length || wanted.includes(id)) build(id, spec);
if (!wanted.length || wanted.includes('truck')) buildTruck();
rmSync(tmp, { recursive: true });
