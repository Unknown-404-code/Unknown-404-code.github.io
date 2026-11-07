import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { disposeTree, type World } from './types';

export interface DustCone {
  apex: THREE.Vector3;
  axisLength: number;
  radius: number;
}

export interface Dust extends World {
  setLevel(v: number): void;
}

const vertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uApex;
  uniform float uLength;
  uniform float uRadius;
  varying float vMask;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    float t = uTime * (0.015 + aSeed * 0.02);
    // slow drift: sink a little, wander sideways, wrap vertically inside the column
    p.y = uApex.y - mod(uApex.y - p.y + t * 0.6, uLength + 0.1);
    p.x += sin(uTime * 0.11 + aSeed * 37.0) * 0.06;
    p.z += cos(uTime * 0.09 + aSeed * 53.0) * 0.06;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (2.0 + aSeed * 3.0) * uPixelRatio * (1.0 / -mv.z);

    float h = clamp((uApex.y - p.y) / uLength, 0.0, 1.0);
    float rAtH = max(uRadius * h, 0.02);
    float d = length(p.xz - uApex.xz);
    vMask = (1.0 - smoothstep(rAtH * 0.55, rAtH, d)) * smoothstep(0.0, 0.15, h);
    vTwinkle = 0.6 + 0.4 * sin(uTime * (0.5 + aSeed) + aSeed * 90.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLevel;
  varying float vMask;
  varying float vTwinkle;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(c));
    float alpha = a * vMask * vTwinkle * uLevel * 0.55;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(uColor * alpha, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createDust(q: Quality, cone: DustCone): Dust {
  const count = q.dustCount;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const h = Math.random();
    const r = cone.radius * Math.sqrt(Math.random()) * 1.1;
    const a = Math.random() * Math.PI * 2;
    positions[i * 3] = cone.apex.x + Math.cos(a) * r;
    positions[i * 3 + 1] = cone.apex.y - h * cone.axisLength;
    positions[i * 3 + 2] = cone.apex.z + Math.sin(a) * r;
    seeds[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: q.pixelRatio * 2.2 },
      uApex: { value: cone.apex.clone() },
      uLength: { value: cone.axisLength },
      uRadius: { value: cone.radius },
      uColor: { value: new THREE.Color('#ffd2a0') },
      uLevel: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // positions move in the shader
  points.renderOrder = 3;

  return {
    object3D: points,
    update(_dt, t) {
      material.uniforms.uTime.value = t;
    },
    setLevel(v) {
      material.uniforms.uLevel.value = v;
      points.visible = v > 0.001;
    },
    dispose: () => disposeTree(points),
  };
}
