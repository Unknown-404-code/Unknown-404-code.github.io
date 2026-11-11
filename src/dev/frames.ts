/**
 * Development only: the certificate frames hung on the room's left wall under the bulb, to judge
 * their look before they join the portfolio. Open `/frames.html`; add `?bright=1` to inspect them
 * in more light than the room has. Drag to look around.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import '../styles/main.css';
import { detectQuality, readDeviceInfo } from '../config/quality';
import { createComposer } from '../core/composer';
import { createRenderer } from '../core/renderer';
import { createBulb } from '../world/bulb';
import { createEnvironment, ENV_INTENSITY } from '../world/environment';
import { createFrame } from '../world/frame';
import { frameStyle } from '../world/frameStyle';
import { createRoom, ROOM } from '../world/room';

const A4 = { width: 0.297, height: 0.21 };
const CERTIFICATES = [A4, { width: 0.21, height: 0.297 }, { width: 0.279, height: 0.216 }, { width: 0.2, height: 0.15 }, A4, { width: 0.216, height: 0.279 }];

async function boot() {
  const q = detectQuality(readDeviceInfo());
  const { renderer, onResize } = createRenderer(document.querySelector<HTMLCanvasElement>('#scene')!, q);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 20);
  camera.position.set(-0.55, 1.5, -0.9);

  const room = createRoom(q);
  const bulb = createBulb(q, { ceilingY: ROOM.height, hangY: 1.95, x: 0, z: room.deskCenter.z + 0.3, floorY: room.deskTopY });
  bulb.setLevel(1);
  const bright = new URLSearchParams(location.search).has('bright');
  scene.add(room.object3D, bulb.object3D, new THREE.AmbientLight('#ffd9b0', bright ? 0.8 : 0.02));
  if (q.reflections) {
    scene.environment = createEnvironment(renderer, bulb.cone.apex).texture;
    scene.environmentIntensity = ENV_INTENSITY;
  }

  await document.fonts.load('16px "IM Fell English SC"').catch(() => undefined);
  const frames = CERTIFICATES.map((certificate, i) => {
    const frame = createFrame({ certificate, style: frameStyle(i) }, q);
    // Three across, two rows, on the left wall, facing into the room.
    frame.object3D.position.set(-ROOM.width / 2, 1.72 - Math.floor(i / 3) * 0.46, -1.42 + (i % 3) * 0.52);
    frame.object3D.rotation.y = Math.PI / 2;
    scene.add(frame.object3D);
    return frame;
  });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-ROOM.width / 2, 1.5, -0.9);
  controls.update();

  const post = createComposer(renderer, scene, camera, q);
  onResize((w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
  });
  renderer.setAnimationLoop(() => post.composer.render());
  Object.assign(window, { __frames: { renderer, scene, camera, controls, frames, bulb } });
}

void boot();
