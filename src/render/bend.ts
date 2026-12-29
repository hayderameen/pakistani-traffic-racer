import { Color, type Material, MeshLambertMaterial, Vector2 } from 'three';

/**
 * The road is really dead straight. While drawing, the graphics card bends
 * everything sideways and up/down the further away it is, so we get curves and
 * hills while traffic and collisions stay simple.
 */
export const bendUniform = { value: new Vector2() };

type Shader = Parameters<Material['onBeforeCompile']>[0];

export function bendable<T extends Material>(m: T, extra?: (s: Shader) => void): T {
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
  m.customProgramCacheKey = () => (extra ? 'bend-vehicle' : 'bend');
  return m;
}

/** 1 while your own car is braking. Traffic has one value per vehicle instead. */
export const playerBrake = { value: 0 };

/** Paint colour of your own car. */
export const playerPaint = { value: new Color('#f2f2ee') };

/**
 * One material for every vehicle. The fourth colour byte says what each part is
 * (see compact() in shapes.ts), so only bodywork takes the paint colour and the
 * lamps light up without needing any extra objects.
 */
export function vehicleMaterial(): MeshLambertMaterial {
  return bendable(new MeshLambertMaterial({ vertexColors: true }), (s) => {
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
