import { Color, type CubeTexture, type Material, MeshStandardMaterial, type Texture, Vector2 } from 'three';

/**
 * The road is really dead straight. While drawing, the graphics card bends
 * everything sideways and up/down the further away it is, so we get curves and
 * hills while traffic and collisions stay simple.
 */
export const bendUniform = { value: new Vector2() };

export type Shader = Parameters<Material['onBeforeCompile']>[0];

/** `key` must differ for every different `extra`, or three.js would mix the materials up. */
export function bendable<T extends Material>(m: T, extra?: (s: Shader) => void, key = 'vehicle'): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = bendUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uBend;')
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelMatrix * mvPosition;
        float ahead = max( 0.0, -mvPosition.z );
        mvPosition.xy += uBend * ahead * ahead * 0.5;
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
          #define BRAKE brake
        #else
          uniform float uBrake;
          uniform vec3 uPaint;
          #define BRAKE uBrake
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
