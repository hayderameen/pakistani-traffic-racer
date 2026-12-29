import {
  BackSide, CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, RepeatWrapping, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader,
  Vector2, Vector4,
} from 'three';
import { graphics } from '../../config';
import { RIVERS, TOLLS } from '../../sim/m2';
import { bendable, type Shader } from '../bend';

const FILES = {
  road: 1, 'road-bumps': 0, turf: 1, 'turf-bumps': 0, dry: 1, soil: 1, rock: 1, 'rock-bumps': 0, plants: 1, 'plants-shape': 0, grass: 1, 'grass-shape': 0, sky: 1,
} as const; // 1 = a colour picture, 0 = data
export type Pictures = Record<keyof typeof FILES, Texture>;

/** Loads the photo textures (public/scenery). Kept for the whole session. */
export async function loadPictures(anisotropy: number): Promise<Pictures> {
  const loader = new TextureLoader().setPath(`${import.meta.env.BASE_URL}scenery/`);
  const all = await Promise.all((Object.keys(FILES) as (keyof typeof FILES)[]).map(async (name) => {
    const t = await loader.loadAsync(`${name}.jpg`);
    if (FILES[name]) t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    if (!/plants|grass|sky/.test(name)) { t.wrapT = RepeatWrapping; t.anisotropy = Math.min(8, anisotropy); }
    return [name, t] as const;
  }));
  return Object.fromEntries(all) as Pictures;
}

export const HAZE = new Color(0xc6d3dc);
/** Shared by every shader: how far along the route the car is, and the clock for wind and water. */
export const clock = { s: { value: 0 }, time: { value: 0 } };

const COMMON = /* glsl */ `
  float hash21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
  float vnoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hash21( i ), hash21( i + vec2( 1, 0 ) ), f.x ), mix( hash21( i + vec2( 0, 1 ) ), hash21( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
`;

/** Gives a shader the point on the route (x across, y along) and height of every pixel. */
function withRoute(s: Shader, uniforms: Record<string, { value: unknown }>): void {
  Object.assign(s.uniforms, uniforms, { uS: clock.s, uTime: clock.time });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uS;\nvarying vec3 vRoute;\nvarying vec3 vFace;')
    .replace('#include <fog_vertex>', /* glsl */ `#include <fog_vertex>
      vec4 routeAt = vec4( transformed, 1.0 );
      vFace = objectNormal;
      #ifdef USE_INSTANCING
        routeAt = instanceMatrix * routeAt;
        vFace = mat3( instanceMatrix ) * vFace;
      #endif
      routeAt = modelMatrix * routeAt;
      vFace = normalize( mat3( modelMatrix ) * vFace );
      vRoute = vec3( routeAt.x, uS - routeAt.z, routeAt.y );`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uS;\nuniform float uTime;\nvarying vec3 vRoute;\nvarying vec3 vFace;\n${COMMON}`);
}

/** Land: four photo textures blended, with a patchwork of fields beyond the fence. */
export function groundMaterial(p: Pictures): MeshLambertMaterial {
  return bendable(new MeshLambertMaterial(), (s) => {
    withRoute(s, { uTurf: { value: p.turf }, uDry: { value: p.dry }, uSoil: { value: p.soil }, uRock: { value: p.rock }, uTurfN: { value: p['turf-bumps'] }, uRockN: { value: p['rock-bumps'] } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMix;\nattribute float aField;\nvarying vec4 vMix;\nvarying float vField;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vField = aField;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uTurf, uDry, uSoil, uRock, uTurfN, uRockN;\nvarying vec4 vMix;\nvarying float vField;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 q = vRoute.xy;
        float far = smoothstep( 20.0, 140.0, vFogDepth );
        vec3 turfA = texture2D( uTurf, q / 3.4 ).rgb, turfB = texture2D( uTurf, q.yx / 23.0 ).rgb;
        vec3 turf = mix( turfA, turfB, 0.35 + 0.5 * far ) * mix( vec3( 0.62, 0.86, 0.46 ), vec3( 0.86, 0.98, 0.56 ), vnoise( q / 19.0 ) );
        vec3 dry = mix( texture2D( uDry, q / 4.3 ).rgb, texture2D( uDry, q.yx / 29.0 ).rgb, 0.3 + 0.5 * far ) * vec3( 0.92, 0.88, 0.66 );
        vec3 soil = mix( texture2D( uSoil, q / 3.8 ).rgb, texture2D( uSoil, q.yx / 21.0 ).rgb, 0.3 + 0.5 * far ) * vec3( 2.5, 2.3, 2.1 );
        // Rock is laid on from the side, so the layers run level along the cutting
        vec2 ru = abs( vFace.x ) > abs( vFace.y ) * 0.8 ? vec2( q.y, vRoute.z ) : q.yx;
        ru += ( vec2( vnoise( q / 13.0 ), vnoise( q.yx / 9.0 + 5.0 ) ) - 0.5 ) * vec2( 9.0, 2.5 ); // so the picture's repeats do not line up
        float away = smoothstep( 35.0, 120.0, vFogDepth );
        vec3 rock = mix( texture2D( uRock, ru / 7.0 ).rgb, texture2D( uRock, ru / 43.0 + 0.3 ).rgb, 0.35 + 0.6 * away );
        rock = pow( rock, vec3( 1.15 ) ) * vec3( 2.5, 2.75, 3.0 );
        rock *= mix( vec3( 1.0 ), vec3( 1.12, 0.9, 0.86 ), smoothstep( 0.5, 0.8, vnoise( vec2( vRoute.z / 2.6 + q.y / 60.0, q.y / 90.0 ) ) ) ); // pink salt beds
        vec4 w = vMix * vMix;
        // let the taller-looking texture win at the joins, so they are ragged rather than smeared
        w *= vec4( 0.4 + turfA.g * 2.0, 0.5 + dry.r, 0.4 + soil.r * 1.5, 0.6 + rock.r );
        w /= dot( w, vec4( 1.0 ) );
        vec3 land = turf * w.x + dry * w.y + soil * w.z + rock * w.w;

        if ( vField > 0.01 ) {
          float col = floor( q.x / 68.0 );
          vec2 cell = vec2( q.x / 68.0, q.y / 96.0 + hash21( vec2( col, 3.0 ) ) );
          vec2 id = floor( cell ), f = fract( cell );
          vec2 edge = min( f, 1.0 - f ) * vec2( 68.0, 96.0 );
          float kind = hash21( id + 7.0 );
          float rows = 0.5 + 0.5 * sin( ( kind > 0.5 ? q.x : q.y ) * 7.0 );
          rows = mix( rows, 0.5, smoothstep( 30.0, 110.0, vFogDepth ) );
          float patchy = vnoise( q / 7.0 ) * 0.5 + vnoise( q / 31.0 ) * 0.5;
          vec3 grain = turf / vec3( 0.2, 0.22, 0.06 );
          vec3 wheat = vec3( 0.105, 0.215, 0.035 ), mustard = vec3( 0.6, 0.47, 0.03 ), ripe = vec3( 0.44, 0.33, 0.12 ), cane = vec3( 0.075, 0.145, 0.03 );
          vec3 crop = kind < 0.42 ? wheat : kind < 0.6 ? mix( wheat, mustard, 0.45 + 0.5 * patchy ) : kind < 0.74 ? soil : kind < 0.86 ? ripe : cane;
          crop *= mix( 1.0, 0.6 + 0.4 * dot( grain, vec3( 0.333 ) ), 0.7 ) * ( 0.78 + 0.22 * rows ) * ( 0.8 + 0.4 * patchy );
          land = mix( land, mix( dry * 0.85, crop, smoothstep( 0.7, 1.5, min( edge.x, edge.y ) ) ), vField );
        }
        land *= 0.84 + 0.32 * vnoise( q / 57.0 );
        diffuseColor.rgb = land;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 gb = ( texture2D( uTurfN, q / 3.4 ).xy - 0.5 ) * 1.6 * ( 1.0 - w.w );
        vec2 rb = ( texture2D( uRockN, ru / 7.0 ).xy - 0.5 ) * 3.4 * w.w;
        float fade = 1.0 - smoothstep( 40.0, 160.0, vFogDepth );
        vec3 bump = vec3( gb.x, 0.0, -gb.y ) * fade + vec3( 0.0, rb.y, -rb.x );
        normal = normalize( normal + ( viewMatrix * vec4( bump, 0.0 ) ).xyz );`);
  }, 'm2-ground');
}

/** Tarmac. Lines are worked out per pixel, so they stay razor sharp right under the car. */
export function roadMaterial(p: Pictures, sky: Texture | null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.82, metalness: 0, envMap: sky, envMapIntensity: 0.55 });
  return bendable(m, (s) => {
    withRoute(s, {
      uRoad: { value: p.road }, uRoadN: { value: p['road-bumps'] }, uHaze: { value: HAZE },
      uBridge: { value: RIVERS.map((r) => new Vector2(r.from, r.to)) }, uToll: { value: new Vector2(TOLLS[0], TOLLS[1]) },
    });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uRoad, uRoadN;
        uniform vec3 uHaze;
        uniform vec2 uBridge[ 3 ];
        uniform vec2 uToll;
        // how much of this pixel a stripe covers, so distant lines fade instead of flickering
        float stripe( float v, float centre, float halfWidth, float px ) {
          return clamp( ( halfWidth - abs( v - centre ) ) / px + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * halfWidth / px );
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 q = vRoute.xy;
        vec2 px = max( fwidth( q ), vec2( 0.0005 ) );
        float bridge = 0.0;
        for ( int i = 0; i < 3; i ++ ) bridge = max( bridge, step( uBridge[ i ].x, q.y ) * step( q.y, uBridge[ i ].y ) );
        float toll = max( 1.0 - smoothstep( 58.0, 58.6, abs( q.y - uToll.x ) ), 1.0 - smoothstep( 58.0, 58.6, abs( q.y - uToll.y ) ) );
        float concrete = max( bridge, toll );

        vec3 fine = texture2D( uRoad, q / 2.7 ).rgb, broad = texture2D( uRoad, q.yx / 19.0 ).rgb;
        float grit = fine.g / 0.22, blotch = broad.g / 0.22;
        vec3 base = vec3( 0.082, 0.083, 0.087 ) * mix( 1.0, grit, 0.75 ) * mix( 1.0, blotch, 0.8 );
        // each lane was resurfaced in long strips, a little lighter or darker
        float lane = floor( ( q.x + 5.4 ) / 3.6 );
        float strip1 = hash21( vec2( lane, floor( q.y / 143.0 + hash21( vec2( lane, 1.0 ) ) ) ) );
        base *= 0.84 + 0.34 * strip1;
        // wheels polish two tracks in each lane; oil drips between them
        float inLane = abs( fract( ( q.x + 5.4 ) / 3.6 ) - 0.5 ) * 3.6;
        float track = smoothstep( 0.42, 0.0, abs( inLane - 0.8 ) );
        float onLanes = step( -5.4, q.x ) * step( q.x, 5.4 ) + step( 9.0, q.x ) * step( q.x, 19.8 );
        base *= 1.0 + onLanes * ( track * 0.16 - 0.2 * smoothstep( 0.55, 0.0, inLane ) * ( 0.5 + 0.5 * vnoise( q / vec2( 0.6, 14.0 ) ) ) );
        // sealed cracks
        float wander = q.x + ( vnoise( vec2( q.y / 5.0, floor( q.x / 3.6 ) ) ) - 0.5 ) * 2.2 + ( vnoise( q / 0.7 ) - 0.5 ) * 0.25;
        float seam = stripe( fract( wander / 3.6 ) * 3.6, 1.1, 0.022, px.x ) * step( 0.76, vnoise( vec2( q.y / 37.0, floor( wander / 3.6 ) * 9.1 ) ) );
        float across = q.y + ( vnoise( vec2( q.x / 2.0, floor( q.y / 31.0 ) ) ) - 0.5 ) * 1.6;
        seam = max( seam, stripe( fract( across / 31.0 ) * 31.0, 15.0, 0.03, px.y ) * step( 0.72, hash21( vec2( floor( across / 31.0 ), 4.0 ) ) ) );
        base *= 1.0 - 0.6 * seam * ( 1.0 - concrete );
        // concrete decks, with joints
        vec3 slab = vec3( 0.24, 0.235, 0.22 ) * mix( 1.0, grit, 0.55 ) * mix( 1.0, blotch, 0.9 ) * ( 1.0 - 0.18 * track * onLanes );
        float jointAt = mix( 6.0, 30.0, bridge );
        float joint = stripe( fract( q.y / jointAt ) * jointAt, jointAt * 0.5, mix( 0.015, 0.09, bridge ), px.y ) + ( 1.0 - bridge ) * stripe( fract( q.x / 3.6 ) * 3.6, 1.8, 0.015, px.x );
        slab *= 1.0 - 0.7 * clamp( joint, 0.0, 1.0 );
        base = mix( base, slab, concrete );
        // dust gathers on the shoulders
        float edge = min( abs( q.x + 8.8 ), abs( q.x - 23.2 ) );
        base = mix( base, vec3( 0.3, 0.26, 0.19 ) * grit, ( 1.0 - smoothstep( 0.0, 1.5, edge + ( vnoise( q / 1.3 ) - 0.5 ) * 1.4 ) ) * 0.75 );

        float worn = smoothstep( 0.16, 0.62, vnoise( q / 0.16 ) * 0.35 + vnoise( q / 1.7 ) * 0.4 + grit * 0.22 );
        float dash = stripe( fract( q.y / 12.0 ) * 12.0, 2.2, 2.2, px.y );
        float white = dash * ( stripe( q.x, -1.8, 0.075, px.x ) + stripe( q.x, 1.8, 0.075, px.x ) + stripe( q.x, 12.6, 0.075, px.x ) + stripe( q.x, 16.2, 0.075, px.x ) );
        white += stripe( q.x, 5.4, 0.09, px.x ) + stripe( q.x, 9.0, 0.09, px.x );
        float yellow = stripe( q.x, -5.55, 0.1, px.x ) + stripe( q.x, 19.95, 0.1, px.x );
        // give-way bars and hatching before each toll plaza
        float away = min( abs( q.y - uToll.x ), abs( q.y - uToll.y ) );
        float bars = onLanes * step( 62.0, away ) * step( away, 120.0 ) * stripe( fract( away / 7.0 ) * 7.0, 3.5, 0.22, px.y );
        yellow = max( yellow, bars );
        white *= mix( 0.62, 1.0, worn ); yellow *= mix( 0.62, 1.0, worn );
        base = mix( base, vec3( 0.74, 0.74, 0.71 ) * mix( 1.0, grit, 0.3 ), clamp( white, 0.0, 1.0 ) );
        base = mix( base, vec3( 0.78, 0.47, 0.05 ) * mix( 1.0, grit, 0.3 ), clamp( yellow, 0.0, 1.0 ) );
        float paint = clamp( white + yellow, 0.0, 1.0 );
        diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = mix( 0.86 - 0.16 * track * onLanes, 0.62, paint ) + ( grit - 1.0 ) * 0.12;
        roughnessFactor = clamp( roughnessFactor - 0.25 * seam, 0.35, 1.0 );`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 rn = ( texture2D( uRoadN, q / 2.7 ).xy - 0.5 ) * 1.1 * ( 1.0 - smoothstep( 12.0, 70.0, vFogDepth ) );
        // rumble strip cut into the hard shoulder
        float rumble = stripe( q.x, -6.2, 0.2, px.x ) + stripe( q.x, 20.6, 0.2, px.x );
        rn.y += rumble * 0.7 * cos( q.y * 20.0 ) * ( 1.0 - smoothstep( 0.05, 0.2, px.y ) ) * ( 1.0 - concrete );
        normal = normalize( normal + ( viewMatrix * vec4( rn.x, 0.0, -rn.y, 0.0 ) ).xyz );`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // hot tarmac mirrors the sky far ahead, seen at a very shallow angle
        float graze = 1.0 - clamp( dot( normalize( vViewPosition ), normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ), 0.0, 1.0 );
        float mirage = smoothstep( 0.982, 0.9975, graze ) * smoothstep( 90.0, 260.0, vFogDepth ) * ( 0.4 + 0.35 * vnoise( vec2( q.x / 3.0, q.y / 16.0 + uTime * 0.4 ) ) );
        outgoingLight = mix( outgoingLight, uHaze * 0.95, mirage * 0.75 );
        #include <opaque_fragment>`);
  }, 'm2-road');
}

/** Concrete, brick, plaster and painted things: flat colours, roughened and stained. */
export function stoneMaterial(p: Pictures, sky: Texture | null): MeshStandardMaterial {
  return bendable(new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMap: sky, envMapIntensity: 0.35 }), (s) => {
    withRoute(s, { uRoad: { value: p.road } });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uRoad;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 an = abs( vFace );
        vec2 u = an.y > an.x && an.y > an.z ? vRoute.xy : an.x > an.z ? vRoute.yz : vRoute.xz;
        float g1 = texture2D( uRoad, u / 2.3 ).g / 0.22, g2 = texture2D( uRoad, u / 11.0 ).g / 0.22;
        float drip = vnoise( vec2( u.x * 2.2, u.y * 0.25 ) ) * ( 1.0 - an.y );
        diffuseColor.rgb *= mix( 1.0, g1 * g2, 0.5 ) * ( 1.0 - 0.22 * drip );`);
  }, 'm2-stone');
}
export function metalMaterial(sky: Texture | null): MeshStandardMaterial {
  return bendable(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.75, envMap: sky, envMapIntensity: 1 }));
}
export function glassMaterial(sky: Texture | null): MeshStandardMaterial {
  return bendable(new MeshStandardMaterial({ color: 0x14202a, roughness: 0.08, metalness: 0.1, envMap: sky, envMapIntensity: 1.1 }));
}

/** River and lake water: rippled, mirroring the sky. */
export function waterMaterial(sky: Texture | null, color: number): MeshStandardMaterial {
  return bendable(new MeshStandardMaterial({ color, roughness: 0.14, metalness: 0, envMap: sky, envMapIntensity: 0.8 }), (s) => {
    withRoute(s, {});
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= 0.72 + 0.56 * vnoise( vRoute.xy / vec2( 34.0, 11.0 ) );')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 q = vRoute.xy; float e = 0.25;
        #define WAVE( v ) ( vnoise( ( v ) / 1.4 + vec2( uTime * 0.7, uTime * 0.2 ) ) + 0.6 * vnoise( ( v ) / 0.55 - vec2( uTime * 0.5, 0.0 ) ) )
        float w0 = WAVE( q );
        vec2 slope = vec2( WAVE( q + vec2( e, 0.0 ) ) - w0, WAVE( q + vec2( 0.0, e ) ) - w0 ) / e * 0.05 * ( 1.0 - smoothstep( 60.0, 300.0, vFogDepth ) * 0.8 );
        normal = normalize( normal + ( viewMatrix * vec4( - slope.x, 0.0, slope.y, 0.0 ) ).xyz );`);
  }, 'm2-water');
}

/**
 * Plants are flat pictures that always turn towards you. The pictures were
 * made from detailed 3D trees, already lit by the same sun.
 */
export function plantMaterial(picture: Texture, shape: Texture, cells: Vector2, sway: number): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ map: picture, alphaMap: shape, alphaTest: 0.42, alphaToCoverage: true });
  m.shadowSide = DoubleSide;
  return bendable(m, (s) => {
    s.uniforms.uTime = clock.time;
    s.uniforms.uCells = { value: cells };
    s.uniforms.uSway = { value: sway };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;\nuniform vec2 uCells;\nuniform float uTime;\nuniform float uSway;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec2 cellAt = vec2( mod( aCell, uCells.x ), uCells.y - 1.0 - floor( aCell / uCells.x ) );
        vMapUv = vAlphaMapUv = ( vMapUv * 0.985 + 0.0075 + cellAt ) / uCells;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 root = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        vec2 toEye = cameraPosition.xz - root.xz;
        float side = toEye.y < 0.0 ? -1.0 : 1.0; // the car-choosing screen looks at them from the front
        toEye = normalize( vec2( toEye.x * 0.8, side * max( abs( toEye.y ), 0.6 ) ) );
        float lean = uSway * position.y * position.y * ( sin( uTime * 1.7 + root.x * 0.6 + instanceMatrix[ 3 ].z * 0.23 ) + 0.5 * sin( uTime * 4.1 + instanceMatrix[ 3 ].z ) );
        vec3 transformed = vec3( ( position.x + lean ) * toEye.y, position.y, - position.x * toEye.x );`);
    s.fragmentShader = s.fragmentShader
      // far away the picture is blurry and would vanish, so its edge is moved outwards
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = min( 1.0, diffuseColor.a * ( 1.0 + 0.0075 * min( vFogDepth, 220.0 ) ) );\n#include <alphatest_fragment>');
  }, 'm2-plant');
}
/** Shadow version of the above: same cut-out, chosen from the same sheet. */
export function plantShadow<T extends MeshBasicMaterial | import('three').MeshDepthMaterial>(m: T, cells: Vector2): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uCells = { value: cells };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;\nuniform vec2 uCells;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vAlphaMapUv = ( vAlphaMapUv * 0.985 + 0.0075 + vec2( mod( aCell, uCells.x ), uCells.y - 1.0 - floor( aCell / uCells.x ) ) ) / uCells;`);
  };
  m.customProgramCacheKey = () => 'm2-plant-shadow';
  return m;
}

/** The photographed sky, melting into haze at the horizon. */
export function skyMaterial(p: Pictures, turn: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { uSky: { value: p.sky }, uHaze: { value: HAZE }, uTurn: turn, uThick: { value: graphics.haze } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uSky; uniform vec3 uHaze; uniform float uTurn, uThick; varying vec3 vDir;
      ${COMMON}
      void main() {
        vec3 d = normalize( vDir );
        float up = max( d.y, 0.0 );
        vec2 uv = vec2( atan( d.z, d.x ) * 0.15915494 + uTurn, clamp( asin( up ) * 0.63661977, 0.003, 0.997 ) );
        // finer billows than the photo holds, only where there is cloud
        vec2 fine = vec2( uv.x * 4.0, uv.y );
        float n1 = vnoise( fine * 90.0 ) * 0.5 + vnoise( fine * 210.0 ) * 0.3 + vnoise( fine * 470.0 ) * 0.2 - 0.5;
        float n2 = vnoise( fine * 80.0 + 31.0 ) * 0.5 + vnoise( fine * 190.0 + 7.0 ) * 0.3 + vnoise( fine * 430.0 + 3.0 ) * 0.2 - 0.5;
        vec3 c = textureGrad( uSky, uv + vec2( n1 * 0.0045, n2 * 0.016 ), vec2( 0.0005, 0.0 ), vec2( 0.0, 0.001 ) ).rgb;
        float cloud = smoothstep( 0.42, 0.8, c.r / max( c.b, 0.01 ) );
        c *= 1.0 + n1 * 0.22 * cloud;
        c = mix( c, uHaze, clamp( exp( - up * 9.0 / max( 0.3, uThick ) ), 0.0, 1.0 ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Ridges on the horizon, rising as you near them. */
export function ridgeMaterial(): { material: ShaderMaterial; rise: { value: Vector4 }; turn: { value: number } } {
  const rise = { value: new Vector4() };
  const turn = { value: 0 };
  const material = new ShaderMaterial({
    depthWrite: false, depthTest: false, side: BackSide,
    uniforms: { uRise: rise, uTurn: turn, uHaze: { value: HAZE } },
    vertexShader: /* glsl */ `
      attribute float aTop; attribute float aLayer;
      uniform vec4 uRise; uniform float uTurn; varying float vUp; varying float vLayer; varying vec2 vAt;
      ${COMMON}
      void main() {
        float a = position.x + uTurn;
        float ahead = 0.5 + 0.5 * cos( position.x ); // 1 = straight in front
        float n = vnoise( vec2( a * 4.0 + aLayer * 17.0, 1.0 ) ) * 0.55 + vnoise( vec2( a * 11.0 + aLayer * 5.0, 2.0 ) ) * 0.28 + vnoise( vec2( a * 34.0, 3.0 + aLayer ) ) * 0.12 + vnoise( vec2( a * 90.0, aLayer ) ) * 0.05;
        float h = ( uRise.x + uRise.y * ahead * ahead ) * ( 0.35 + n ) * ( aLayer < 0.5 ? 1.0 : 0.55 );
        vUp = aTop; vLayer = aLayer; vAt = vec2( a * 60.0, aTop * h );
        vec3 p = vec3( - sin( position.x ) * 850.0, mix( - 25.0, h, aTop ), - cos( position.x ) * 850.0 );
        gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * p, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze; uniform vec4 uRise; varying float vUp; varying float vLayer; varying vec2 vAt;
      ${COMMON}
      void main() {
        float n = vnoise( vAt * vec2( 0.5, 0.09 ) ) * 0.6 + vnoise( vAt * vec2( 1.7, 0.25 ) ) * 0.4;
        vec3 c = mix( vec3( 0.17, 0.2, 0.12 ), vec3( 0.36, 0.31, 0.22 ), n );
        float haze = mix( mix( 0.8, 0.6, vLayer ), 1.0, 1.0 - smoothstep( 0.0, 0.75, vUp ) ) - uRise.z * 0.18;
        gl_FragColor = vec4( mix( c, uHaze, clamp( haze, 0.0, 1.0 ) ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { material, rise, turn };
}

/** A sign board or painted lettering, drawn on a canvas. */
export function pictureOf(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
