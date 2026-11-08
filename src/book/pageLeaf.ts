import * as THREE from 'three';
import { BOOK } from './bookPose';

/** Sets reading brightness: the page's own texture, self-lit. Below the bloom threshold of 1.8. */
export const READING_GAIN = 1.05;
const LIT_FLOOR = 0.15;
/** How far the paper stops short of the cover's top, bottom and outer edges. */
export const PAPER_MARGIN = 0.007;
export const PAPER_W = BOOK.pageW - PAPER_MARGIN;
export const DEFAULT_CURL = 0.9;

export interface PageLeaf {
  object3D: THREE.Group;
  setProgress(p: number, curl?: number, twist?: number): void;
  setFaces(front: THREE.Texture | null, back: THREE.Texture | null): void;
  setReadingMix(m: number): void;
  setOpacity(o: number): void;
  dispose(): void;
}

const BEND_COMMON = /* glsl */ `
  uniform float uProgress;
  uniform float uCurl;
  uniform float uTwist;
  uniform float uWidth;
  uniform float uHeight;
  varying float vCurlShade;
  float leafAngle(float s) {
    float y01 = position.y / uHeight + 0.5;
    float base = 3.14159265 * (uProgress + uTwist * (y01 - 0.5) * sin(3.14159265 * uProgress));
    return base + uCurl * sin(3.14159265 * uProgress) * s;
  }
`;

const BEND_NORMAL = /* glsl */ `
  float leafS = position.x / uWidth;
  float leafA = leafAngle(leafS);
  vec3 objectNormal = vec3(-sin(leafA), 0.0, cos(leafA));
  vCurlShade = abs(objectNormal.z);
  #ifdef USE_TANGENT
    vec3 objectTangent = vec3(tangent.xyz);
  #endif
`;

const BEND_POSITION = /* glsl */ `
  float leafBase = leafAngle(0.0);
  float leafK = leafA - leafBase;
  vec2 leafXZ = abs(leafK) < 1e-3
    ? uWidth * leafS * vec2(cos(leafBase), sin(leafBase))
    : (uWidth * leafS / leafK) * vec2(sin(leafA) - sin(leafBase), cos(leafBase) - cos(leafA));
  vec3 transformed = vec3(leafXZ.x, position.y, leafXZ.y);
`;

/** A sheet's self-lit brightness still follows its curl, so a turning page keeps its shape. */
const SHADE_FRAGMENT = /* glsl */ `
  #include <emissivemap_fragment>
  totalEmissiveRadiance *= mix(0.62, 1.0, vCurlShade);
`;

const makeGeometry = (flipU: boolean) => {
  const geo = new THREE.PlaneGeometry(PAPER_W, BOOK.pageH, 24, 16);
  geo.translate(PAPER_W / 2, 0, 0);
  if (flipU) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  return geo;
};
let frontGeo: THREE.PlaneGeometry | null = null;
let backGeo: THREE.PlaneGeometry | null = null;

export function createPageLeaf(blank: THREE.Texture, transparent = false): PageLeaf {
  frontGeo ??= makeGeometry(false);
  backGeo ??= makeGeometry(true);
  const uniforms = {
    uProgress: { value: 0 },
    uCurl: { value: DEFAULT_CURL },
    uTwist: { value: 0 },
    uWidth: { value: PAPER_W },
    uHeight: { value: BOOK.pageH },
  };
  const makeMaterial = (side: THREE.Side) => {
    const mat = new THREE.MeshStandardMaterial({
      side,
      map: blank,
      emissiveMap: blank,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.95,
      transparent,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${BEND_COMMON}`)
        .replace('#include <beginnormal_vertex>', BEND_NORMAL)
        .replace('#include <begin_vertex>', BEND_POSITION);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCurlShade;')
        .replace('#include <emissivemap_fragment>', SHADE_FRAGMENT);
    };
    mat.customProgramCacheKey = () => 'page-leaf';
    return mat;
  };
  const frontMat = makeMaterial(THREE.FrontSide);
  const backMat = makeMaterial(THREE.BackSide);
  const front = new THREE.Mesh(frontGeo, frontMat);
  const back = new THREE.Mesh(backGeo, backMat);
  front.frustumCulled = back.frustumCulled = false;
  const group = new THREE.Group();
  group.add(front, back);

  return {
    object3D: group,
    setProgress(p, curl = DEFAULT_CURL, twist = 0) {
      uniforms.uProgress.value = p;
      uniforms.uCurl.value = curl;
      uniforms.uTwist.value = twist;
    },
    setFaces(frontTex, backTex) {
      if (frontTex) frontMat.map = frontMat.emissiveMap = frontTex;
      if (backTex) backMat.map = backMat.emissiveMap = backTex;
    },
    setReadingMix(m) {
      for (const mat of [frontMat, backMat]) {
        mat.color.setScalar(THREE.MathUtils.lerp(1, LIT_FLOOR, m));
        mat.emissiveIntensity = m * READING_GAIN;
      }
    },
    setOpacity(o) {
      frontMat.opacity = backMat.opacity = o;
    },
    dispose() {
      frontMat.dispose();
      backMat.dispose();
    },
  };
}
