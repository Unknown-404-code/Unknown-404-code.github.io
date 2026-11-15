/**
 * A banker's lamp in the desk's back left corner, over the floppy disks. A click switches it on
 * and off. Its light casts no shadows, so the bulb's frozen ones stay good.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Quality } from '../config/quality';
import type { Room } from './room';
import { disposeTree, type World } from './types';

/** Where it stands, as offsets from the desk's centre. `size` is its height in metres. */
const LAMP = { url: '/models/lamp.glb', x: -0.48, z: -0.1, turn: 2, size: 0.36 };
/** The model's names for its bulb, the green outside of its glass shade and the pale inside. */
const BULB = '.001';
const SHADE = 'material_7';
const LINING = 'material_8';
/** The light when on: a warm pool aimed at the disks, and how brightly the bulb and the glass glow. */
const LIGHT = { colour: '#ffcf8a', candela: 1, reach: 1.3, angle: 0.95, aimX: 0.1, aimZ: 0.3, bulbGlow: 4, shadeGlow: 0.35, liningGlow: 1.2, seconds: 0.12 };
/** Until its first click the lamp breathes this faintly, to say it can be switched. */
const HINT = { level: 0.14, seconds: 1.6 };
const CLICK_SLOP = 6;

export interface DeskLampOptions {
  q: Quality;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  manager: THREE.LoadingManager;
  room: Room;
  /** True while the camera stands where the lamp can be reached. */
  active(): boolean;
}

export interface DeskLamp extends World {
  /** Settles once the model has loaded or failed. */
  ready: Promise<void>;
  readonly on: boolean;
  /** Switches it over. False if there is no lamp to switch. */
  toggle(): boolean;
}

export function createDeskLamp(o: DeskLampOptions): DeskLamp {
  const { camera, canvas, q } = o;
  const desk = o.room.deskCenter;
  const group = new THREE.Group();
  group.name = 'lamp';
  const light = new THREE.SpotLight(LIGHT.colour, 0, LIGHT.reach, LIGHT.angle, 1, 2);
  /** 0 off, 1 on: the light and both glows follow it. */
  const power = { level: 0 };
  const hint = { level: 0 };
  let on = false;
  let loaded = false;
  let bulb: THREE.MeshStandardMaterial | undefined;
  let shade: THREE.MeshStandardMaterial | undefined;
  let lining: THREE.MeshStandardMaterial | undefined;

  const show = () => {
    const level = Math.max(power.level, hint.level);
    light.intensity = LIGHT.candela * level;
    if (bulb) bulb.emissiveIntensity = LIGHT.bulbGlow * level;
    if (shade) shade.emissiveIntensity = LIGHT.shadeGlow * level;
    if (lining) lining.emissiveIntensity = LIGHT.liningGlow * level;
  };

  const ready = new GLTFLoader(o.manager)
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(LAMP.url)
    .then(
      ({ scene }) => {
        let glass: THREE.Mesh | undefined;
        let hood: THREE.Mesh | undefined;
        scene.traverse((child) => {
          const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
          if (!mesh.isMesh) return;
          mesh.castShadow = mesh.receiveShadow = q.shadows;
          const mat = mesh.material;
          if (mat.name === BULB) {
            // Real transmission draws the room a second time. Frosted glass that glows passes for it.
            Object.assign(mat, { transmission: 0, transparent: false, opacity: 1 });
            mat.emissive.set(LIGHT.colour);
            mesh.castShadow = false;
            bulb = mat;
            glass = mesh;
          } else if (mat.name === SHADE) {
            // Lit from inside, the glass shows its own colour.
            mat.emissive.set('#ffffff');
            mat.emissiveMap = mat.map;
            shade = mat;
          } else if (mat.name === LINING) {
            mat.emissive.set(LIGHT.colour);
            lining = mat;
            hood = mesh;
          }
        });
        // Stand it on the desk: turned, scaled to its height, its footprint centred on its place.
        const pivot = new THREE.Group();
        pivot.add(scene);
        pivot.rotation.y = LAMP.turn;
        const box = new THREE.Box3().setFromObject(pivot);
        const v = box.getSize(new THREE.Vector3());
        pivot.scale.setScalar(LAMP.size / v.y);
        box.setFromObject(pivot).getCenter(v);
        pivot.position.set(desk.x + LAMP.x - v.x, desk.y - box.min.y, desk.z + LAMP.z - v.z);
        group.add(pivot);
        pivot.updateMatrixWorld(true);

        // The light hangs in the middle of the shade, clear of the brass, and shines down and forward.
        const source = hood ?? glass;
        if (source) new THREE.Box3().setFromObject(source).getCenter(light.position);
        else light.position.set(desk.x + LAMP.x, desk.y + LAMP.size * 0.8, desk.z + LAMP.z);
        light.target.position.set(light.position.x + LIGHT.aimX, desk.y, light.position.z + LIGHT.aimZ);
        group.add(light, light.target);
        loaded = true;
        if (q.reducedMotion) hint.level = HINT.level / 2;
        else gsap.to(hint, { level: HINT.level, duration: HINT.seconds, ease: 'sine.inOut', yoyo: true, repeat: -1, onUpdate: show });
        show();
      },
      (err) => console.error(err), // the desk does without it
    );

  const toggle = () => {
    if (!loaded) return false;
    on = !on;
    gsap.killTweensOf(hint);
    hint.level = 0;
    gsap.to(power, { level: on ? 1 : 0, duration: q.reducedMotion ? 0 : LIGHT.seconds, overwrite: true, onUpdate: show });
    return true;
  };

  // ── pointer ────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const over = (e: PointerEvent): boolean => {
    if (!loaded || !o.active()) return false;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(group, true).length > 0;
  };
  let downAt: { x: number; y: number } | null = null;
  // Listens after the disks, which clear the cursor on every move: so this only ever sets it.
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' && over(e)) canvas.style.cursor = 'pointer';
  };
  const onDown = (e: PointerEvent) => (downAt = over(e) ? { x: e.clientX, y: e.clientY } : null);
  const onUp = (e: PointerEvent) => {
    if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) <= CLICK_SLOP && over(e)) toggle();
    downAt = null;
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  return {
    object3D: group,
    ready,
    get on() {
      return on;
    },
    toggle,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      gsap.killTweensOf(hint);
      gsap.killTweensOf(power);
      disposeTree(group);
    },
  };
}
