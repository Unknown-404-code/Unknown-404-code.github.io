/** The fine pebbled texture of moulded plastic, seen only from close by. */
import * as THREE from 'three';
import { heightToNormal, tilingNoise } from '../core/noise';

const SIZE = 64;
const REPEATS = 90;

let shared: THREE.DataTexture | null = null;
/** One small tile for every plastic part: the slope of the grain in red and green, its height in blue. */
function grainTexture(): THREE.DataTexture {
  if (shared) return shared;
  const height = tilingNoise(SIZE, 16, 2, 31);
  const data = heightToNormal(height, SIZE, 6);
  for (let i = 0; i < height.length; i++) data[i * 4 + 2] = Math.round(height[i] * 255);
  shared = new THREE.DataTexture(data, SIZE, SIZE);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.magFilter = THREE.LinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  return shared;
}

const GRAIN_PARS = /* glsl */ `
uniform sampler2D uGrain;
vec3 plasticGrain = vec3(0.5);
float plasticGrainFade = 0.0;
`;

/** Rougher on the bumps, smoother in the dips, so the sheen breaks up. */
const GRAIN_ROUGHNESS = /* glsl */ `
#ifdef USE_MAP
  plasticGrainFade = 1.0 - smoothstep(0.5, 1.6, length(vViewPosition));
  plasticGrain = texture2D(uGrain, vMapUv * ${REPEATS.toFixed(1)}).rgb;
  roughnessFactor = clamp(roughnessFactor + (plasticGrain.b - 0.5) * 0.2 * plasticGrainFade, 0.04, 1.0);
#endif
`;

const GRAIN_NORMAL = /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
  normal = normalize(normal + tbn * vec3((plasticGrain.rg * 2.0 - 1.0) * 0.18 * plasticGrainFade, 0.0));
#endif
`;

/** Adds fine grain to the material's normal and roughness, fading out between 0.5 and 1.6 m from the camera. */
export function addPlasticGrain(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grainTexture() };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GRAIN_PARS}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${GRAIN_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRAIN_NORMAL}`);
  };
  material.customProgramCacheKey = () => 'plastic-grain';
}
