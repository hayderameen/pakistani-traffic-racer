import { Color, type CubeTexture, type Material, MeshStandardMaterial, type Texture } from 'three';

import { bendAt, hillAt, type RoadMap } from '../sim/maps';

const KNOTS = 24;
const GAP = 38; // metres of road between two knots
const path = { value: new Float32Array(KNOTS * 4) }; // where the road really goes: x, y, z, and its heading
const lean = { value: new Float32Array(KNOTS * 2) }; // how steep it is there, and the general direction of the country around it
const PARTS = 5;
const WIDE = 190; // metres either way that "general direction" is averaged over
const EXTRA = Math.ceil((WIDE / GAP) * PARTS);
const sums = new Float32Array((KNOTS - 1) * PARTS + EXTRA + 1); // running total of the heading

/**
 * The road is really dead straight, which keeps traffic and collisions simple. Only while drawing
 * does the graphics card lay everything along the road's true shape ahead of the car, curves and
 * hills included. This works that shape out, from the car forwards.
 */
export function layRoad(map: RoadMap, s: number): void {
  const p = path.value;
  let [x, y, z, turn, slope] = [0, 0, 0, 0, 0];
  const step = GAP / PARTS;
  for (let n = 0; n < sums.length; n++) {
    if (n % PARTS === 0 && n / PARTS < KNOTS) {
      const i = n / PARTS;
      p[i * 4] = x; p[i * 4 + 1] = y; p[i * 4 + 2] = z; p[i * 4 + 3] = turn;
      lean.value[i * 2] = slope;
    }
    sums[n] = (n ? sums[n - 1] : 0) + turn;
    const at = s + (n + 0.5) * step;
    const [k, h] = [bendAt(map, at), hillAt(map, at)];
    const [t, u] = [turn + (k * step) / 2, slope + (h * step) / 2];
    x += Math.sin(t) * step; z -= Math.cos(t) * step; y += u * step;
    turn += k * step; slope += h * step;
  }
  for (let i = 0; i < KNOTS; i++) {
    const n = i * PARTS;
    const w = Math.min(n, EXTRA);
    lean.value[i * 2 + 1] = w ? (sums[n + w] - (n - w ? sums[n - w - 1] : 0)) / (2 * w + 1) : 0;
  }
}

export type Shader = Parameters<Material['onBeforeCompile']>[0];

const BENT = /* glsl */ `
  uniform vec4 uPath[ ${KNOTS} ];
  uniform vec2 uLean[ ${KNOTS} ];
  vec3 bent( vec3 p ) {
    float d = - p.z / ${GAP}.0;
    if ( d <= 0.0 ) return p;
    float f = min( d, ${KNOTS - 1}.0 - 0.001 );
    int i = int( f );
    float t = f - float( i ), t2 = t * t, t3 = t2 * t;
    vec4 a = uPath[ i ], b = uPath[ i + 1 ];
    vec3 ta = vec3( sin( a.w ), uLean[ i ].x, - cos( a.w ) ), tb = vec3( sin( b.w ), uLean[ i + 1 ].x, - cos( b.w ) );
    vec3 at = ( 2.0 * t3 - 3.0 * t2 + 1.0 ) * a.xyz + ( 3.0 * t2 - 2.0 * t3 ) * b.xyz + ${GAP}.0 * ( ( t3 - 2.0 * t2 + t ) * ta + ( t3 - t2 ) * tb + ( d - f ) * tb );
    float turn = mix( a.w, b.w, t );
    // Land far from the road follows the general direction only, so the inside of a sharp bend never folds over itself
    float near = 70.0 * tanh( p.x / 70.0 ), away = p.x - near;
    float wide = mix( uLean[ i ].y, uLean[ i + 1 ].y, t );
    return vec3( at.x + near * cos( turn ) + away * cos( wide ), at.y + p.y, at.z + near * sin( turn ) + away * sin( wide ) );
  }`;

/** `key` must differ for every different `extra`, or three.js would mix the materials up. */
export function bendable<T extends Material>(m: T, extra?: (s: Shader) => void, key = 'vehicle'): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPath = path;
    shader.uniforms.uLean = lean;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${BENT}`)
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelMatrix * mvPosition;
        mvPosition.xyz = bent( mvPosition.xyz );
        mvPosition = viewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    extra?.(shader);
  };
  m.customProgramCacheKey = () => (extra ? `bend-${key}` : 'bend');
  return m;
}

/** 1 while your own car is braking. Traffic has one value per vehicle instead. */
export const playerBrake = { value: 0 };

/** The live picture of what is around your car, for its paint and glass to mirror (see Motorway.reflect). */
export const playerMirror = { map: { value: null as CubeTexture | null }, on: { value: 0 } };

/** Adds the live picture to one of your car's shiny materials. `share` = how mirror-like it is. */
export function mirrored(m: MeshStandardMaterial, share: number): void {
  m.onBeforeCompile = (s) => {
    s.uniforms.uMirror = playerMirror.map;
    s.uniforms.uMirrorOn = playerMirror.on;
    s.uniforms.uShare = { value: share };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform samplerCube uMirror;\nuniform float uMirrorOn, uShare;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        if ( uMirrorOn > 0.5 ) {
          vec3 seen = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
          float shine = 0.05 + 0.95 * pow( 1.0 - saturate( dot( geometryViewDir, normal ) ), 4.0 );
          vec3 around = min( textureCube( uMirror, seen ).rgb, vec3( 2.0 ) );
          outgoingLight = mix( outgoingLight, around, clamp( shine * uShare, 0.0, 0.8 ) );
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'mirrored';
}

/** Paint colour of your own car. */
export const playerPaint = { value: new Color('#f2f2ee') };

/**
 * One material for every vehicle. The fourth colour byte says what each part is
 * (see compact() in shapes.ts), so only bodywork takes the paint colour and the
 * lamps light up without needing any extra objects.
 */
export function vehicleMaterial(sky: Texture | null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, envMap: sky, envMapIntensity: 0.6 });
  return bendable(m, (s) => {
    s.uniforms.uBrake = playerBrake;
    s.uniforms.uPaint = playerPaint;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        #ifdef USE_INSTANCING
          attribute float brake;
          attribute float roll; // how far this vehicle's wheels have turned, in radians
          attribute vec2 hub; // where the axle is, for corners that belong to a wheel (see markWheels)
          #define BRAKE brake
        #else
          uniform float uBrake;
          uniform vec3 uPaint;
          #define BRAKE uBrake
        #endif`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
        #ifdef USE_INSTANCING
          mat2 rolled = mat2( cos( roll ), sin( roll ), - sin( roll ), cos( roll ) );
          if ( hub.y > 0.0 ) objectNormal.yz = rolled * objectNormal.yz;
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          if ( hub.y > 0.0 ) {
            vec2 axle = hub.yx * 0.001;
            transformed.yz = axle + rolled * ( transformed.yz - axle );
          }
        #endif`)
      .replace('#include <color_vertex>', /* glsl */ `
        vColor = vec4( color.rgb, 1.0 );
        if ( color.a > 0.9 ) {
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb = instanceColor.rgb;
          #else
            vColor.rgb = uPaint;
          #endif
        } else if ( color.a > 0.5 ) {
          vColor.rgb = mix( vec3( 0.28, 0.012, 0.012 ), vec3( 3.0, 0.12, 0.05 ), BRAKE );
        } else if ( color.a > 0.2 ) {
          vColor.rgb = vec3( 1.1, 1.12, 1.0 );
        }`);
  });
}
