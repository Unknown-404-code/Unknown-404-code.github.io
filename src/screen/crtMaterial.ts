import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { CURVATURE } from './screenMapping';

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * world;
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
  uniform vec3 uBulbPos;
  uniform float uMaskStrength;
  uniform vec2 uTexSize;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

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
    // Shadow mask: one red, green and blue stripe per pixel of the picture. It fades out before the
    // stripes get finer than the display's own pixels, where they would shimmer.
    float column = uv.x * uTexSize.x;
    float mask = uMaskStrength * (1.0 - smoothstep(0.35, 0.9, fwidth(column)));
    vec3 triad = 0.5 + 0.5 * cos(6.2831853 * (column - vec3(0.0, 1.0, 2.0) / 3.0));
    phosphor *= mix(vec3(1.0), triad, mask) * (1.0 + 0.5 * mask);
    vec3 tube = vec3(0.003, 0.009, 0.004);
    vec3 color = (tube + phosphor) * mix(0.35, 1.0, vignette) * inside;

    // Glass: the room's light mirrored where the eye would see it, a halo round that, and a sheen at grazing angles.
    vec3 n = normalize(vWorldNormal);
    vec3 view = normalize(cameraPosition - vWorldPos);
    float toward = max(dot(reflect(-view, n), normalize(uBulbPos - vWorldPos)), 0.0);
    float bulb = pow(toward, 220.0) + 0.06 * pow(toward, 24.0);
    float sheen = 0.05 * pow(1.0 - max(dot(n, view), 0.0), 3.0);
    color += (uReflectColor * bulb + vec3(sheen)) * uReflection;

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
  uBulbPos: { value: THREE.Vector3 };
  uMaskStrength: { value: number };
  uTexSize: { value: THREE.Vector2 };
  [name: string]: THREE.IUniform;
}

export type CrtMaterial = THREE.ShaderMaterial & { uniforms: CrtUniforms };

/** `bulb` is the point of light the glass mirrors, in world space. */
export function createCrtMaterial(map: THREE.Texture, q: Quality, rows: number, bulb: THREE.Vector3): CrtMaterial {
  const image = map.image as { width: number; height: number };
  const uniforms: CrtUniforms = {
    uMap: { value: map },
    uTime: { value: 0 },
    uFlicker: { value: q.reducedMotion ? 0 : 0.025 },
    uCurvature: { value: CURVATURE },
    uAberration: { value: 0.0016 },
    uScanlines: { value: rows * 7 },
    uBrightness: { value: 1 },
    uGlow: { value: 2.6 },
    uReflection: { value: 0 },
    uReflectColor: { value: new THREE.Color('#ffb36b') },
    uBulbPos: { value: bulb.clone() },
    uMaskStrength: { value: q.reflections ? 0.14 : 0 },
    uTexSize: { value: new THREE.Vector2(image.width, image.height) },
  };
  return new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms }) as CrtMaterial;
}
