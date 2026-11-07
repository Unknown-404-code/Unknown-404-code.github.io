import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { CURVATURE } from './screenMapping';

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uFlicker;
  uniform float uCurvature;
  uniform float uAberration;
  uniform float uScanlines;
  uniform float uBrightness;
  uniform float uGlow;
  uniform float uReflection;
  uniform vec3 uReflectColor;
  varying vec2 vUv;

  vec2 barrel(vec2 uv, float k) {
    vec2 c = uv * 2.0 - 1.0;
    c *= 1.0 + k * dot(c, c);
    return c * 0.5 + 0.5;
  }

  float hash(float n) { return fract(sin(n) * 43758.5453123); }

  void main() {
    vec2 uv = barrel(vUv, uCurvature);
    // soft black edge where the curved image leaves the tube
    vec2 e = smoothstep(vec2(0.0), vec2(0.012), uv) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - uv);
    float inside = e.x * e.y;

    vec2 fromCenter = uv - 0.5;
    vec2 dir = fromCenter / max(length(fromCenter), 1e-4);
    vec2 shift = dir * uAberration * length(fromCenter) * 2.0;
    vec3 col;
    col.r = texture2D(uMap, uv + shift).r;
    col.g = texture2D(uMap, uv).g;
    col.b = texture2D(uMap, uv - shift).b;

    float scan = 0.78 + 0.22 * sin(uv.y * uScanlines * 6.2831853);
    float flicker = 1.0 - uFlicker * hash(floor(uTime * 24.0));
    float band = 1.0 + 0.05 * uFlicker * 25.0 * smoothstep(0.92, 1.0, fract(uv.y * 0.6 - uTime * 0.07));
    float vignette = smoothstep(0.85, 0.25, length(fromCenter * vec2(1.0, 1.15)));

    vec3 phosphor = col * scan * flicker * band * uGlow * uBrightness;
    vec3 tube = vec3(0.003, 0.009, 0.004);
    vec3 color = (tube + phosphor) * mix(0.35, 1.0, vignette) * inside;

    // glass: a faint glare across the top and the bulb's warm reflection
    float glare = smoothstep(0.55, 1.0, vUv.y) * smoothstep(1.0, 0.0, vUv.x) * 0.025;
    float spot = exp(-dot((vUv - vec2(0.62, 0.9)) * vec2(1.0, 1.3), (vUv - vec2(0.62, 0.9)) * vec2(1.0, 1.3)) * 140.0);
    color += (vec3(glare) + uReflectColor * spot * 0.35) * uReflection;

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CrtUniforms {
  uMap: { value: THREE.Texture };
  uTime: { value: number };
  uFlicker: { value: number };
  uCurvature: { value: number };
  uAberration: { value: number };
  uScanlines: { value: number };
  uBrightness: { value: number };
  uGlow: { value: number };
  uReflection: { value: number };
  uReflectColor: { value: THREE.Color };
  [name: string]: THREE.IUniform;
}

export type CrtMaterial = THREE.ShaderMaterial & { uniforms: CrtUniforms };

export function createCrtMaterial(map: THREE.Texture, q: Quality, rows: number): CrtMaterial {
  const uniforms: CrtUniforms = {
    uMap: { value: map },
    uTime: { value: 0 },
    uFlicker: { value: q.reducedMotion ? 0 : 0.025 },
    uCurvature: { value: CURVATURE },
    uAberration: { value: 0.0016 },
    uScanlines: { value: rows * 7 },
    uBrightness: { value: 1 },
    uGlow: { value: 2.2 },
    uReflection: { value: 0 },
    uReflectColor: { value: new THREE.Color('#ffb36b') },
  };
  return new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms }) as CrtMaterial;
}
