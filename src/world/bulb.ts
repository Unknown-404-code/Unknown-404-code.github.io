import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Quality } from '../config/quality';
import { disposeTree, type World } from './types';

/** Candela at level 1. Tuned in the browser against the dark-room mood. */
export const MAX_CD = 5;
/** Candela of the light the lit floor throws back up, at level 1. */
const BOUNCE_CD = 1;
const BULB_EMISSIVE = 14;
const WARM = new THREE.Color('#ffb36b');

export interface BulbOptions {
  ceilingY: number;
  hangY: number;
  x: number;
  z: number;
  /** Height of the surface the light cone lands on. */
  floorY: number;
}

export interface Bulb extends World {
  light: THREE.PointLight;
  level: number;
  setLevel(v: number): void;
  freezeShadows(): void;
  cone: { apex: THREE.Vector3; axisLength: number; radius: number };
}

const coneVertex = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vHeight;
  uniform float uLength;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vHeight = clamp(0.5 - position.y / uLength, 0.0, 1.0); // 0 at apex, 1 at base
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const coneFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vHeight;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float facing = abs(dot(normalize(vWorldNormal), viewDir));
    float edge = pow(facing, 2.5);                         // soft silhouette
    float fall = smoothstep(0.0, 0.12, vHeight) * (1.0 - smoothstep(0.55, 1.0, vHeight));
    gl_FragColor = vec4(uColor * uOpacity * edge * fall, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBulb(q: Quality, o: BulbOptions): Bulb {
  const group = new THREE.Group();
  group.name = 'bulb';

  const cordLength = o.ceilingY - o.hangY - 0.09;
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, cordLength, 6),
    new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.7 }),
  );
  cord.position.set(o.x, o.ceilingY - cordLength / 2, o.z);
  group.add(cord);

  const socketY = o.hangY + 0.065;
  // The ceiling rose rides in the socket's geometry, so it costs no draw call.
  const rose = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20).translate(0, o.ceilingY - 0.006 - socketY, 0);
  const socket = new THREE.Mesh(
    mergeGeometries([new THREE.CylinderGeometry(0.018, 0.022, 0.05, 12), rose], false),
    new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.4, metalness: 0.6 }),
  );
  socket.position.set(o.x, socketY, o.z);
  group.add(socket);

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#3b3630',
    emissive: WARM,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), glassMat);
  glass.scale.set(1, 1.25, 1);
  glass.position.set(o.x, o.hangY, o.z);
  group.add(glass);

  const light = new THREE.PointLight(WARM, 0, 6, 2);
  light.position.set(o.x, o.hangY - 0.01, o.z);
  if (q.shadows) {
    light.castShadow = true;
    light.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.02;
    light.shadow.radius = 4;
  }
  group.add(light);

  // The floor's bounce. The bulb hangs behind the desk's front edge, so nothing else reaches the drawer and legs.
  // It sits under the floor, in front of the desk: the floor faces away from it and stays as the bulb lit it.
  const bounce = new THREE.PointLight('#ffb070', 0, 1.7, 2);
  bounce.position.set(o.x, -0.35, o.z + 0.55);
  group.add(bounce);

  // Faint additive light cone from the bulb down to the desk.
  const axisLength = o.hangY - o.floorY;
  const radius = axisLength * 0.62;
  const coneMat = new THREE.ShaderMaterial({
    vertexShader: coneVertex,
    fragmentShader: coneFragment,
    uniforms: {
      uColor: { value: WARM.clone() },
      uOpacity: { value: 0 },
      uLength: { value: axisLength },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, axisLength, 40, 1, true), coneMat);
  cone.position.set(o.x, o.hangY - axisLength / 2, o.z);
  cone.renderOrder = 2;
  group.add(cone);

  let level = 0;
  const bulb: Bulb = {
    object3D: group,
    light,
    get level() {
      return level;
    },
    set level(v: number) {
      bulb.setLevel(v);
    },
    setLevel(v: number) {
      level = THREE.MathUtils.clamp(v, 0, 1.2);
      light.intensity = MAX_CD * level;
      bounce.intensity = BOUNCE_CD * level;
      glassMat.emissiveIntensity = BULB_EMISSIVE * level;
      coneMat.uniforms.uOpacity.value = 0.08 * level;
      cone.visible = level > 0.001;
    },
    freezeShadows() {
      if (!light.castShadow) return;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true;
    },
    cone: { apex: new THREE.Vector3(o.x, o.hangY, o.z), axisLength, radius },
    dispose: () => disposeTree(group),
  };
  return bulb;
}
