import './styles/main.css';
import * as THREE from 'three';
import { detectQuality, readDeviceInfo } from './config/quality';
import { createRenderer } from './core/renderer';
import { createLoop } from './core/loop';
import { createComposer } from './core/composer';
import { createRoom, ROOM } from './world/room';
import { createBulb } from './world/bulb';
import { createDust } from './world/dust';
import { loadCrt } from './world/crt';
import { createLoader } from './ui/loader';
import { showFallback } from './ui/fallback';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function boot() {
  const fallbackRoot = $('#fallback');
  const loaderRoot = $('#loader');
  if (!hasWebGL2()) {
    loaderRoot.hidden = true;
    showFallback('webgl', fallbackRoot);
    return;
  }

  const q = detectQuality(readDeviceInfo());
  const { renderer, onResize } = createRenderer($<HTMLCanvasElement>('#scene'), q);
  const loader = createLoader(loaderRoot);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#000000', 3, 9);
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 20);
  camera.position.set(0, 1.6, 1.8);
  camera.lookAt(0, 0.9, -1.6);

  const room = createRoom(q);
  scene.add(room.object3D);
  const bulb = createBulb(q, { ceilingY: ROOM.height, hangY: 1.95, x: 0, z: room.deskCenter.z + 0.3, floorY: room.deskTopY });
  scene.add(bulb.object3D, new THREE.AmbientLight('#ffffff', 0.02));
  const dust = createDust(q, bulb.cone);
  scene.add(dust.object3D);

  const fontReady = document.fonts.load('16px VGA').catch(() => undefined);
  let crt;
  try {
    crt = await loadCrt(loader.manager, q, room, (f) => loader.progress(f * 0.85));
  } catch (err) {
    console.error(err);
    loaderRoot.hidden = true;
    showFallback('load', fallbackRoot);
    return;
  }
  scene.add(crt.object3D);
  await fontReady;
  loader.progress(0.92);

  const post = createComposer(renderer, scene, camera, q);
  bulb.setLevel(1);
  dust.setLevel(1);
  await renderer.compileAsync(scene, camera);

  const loop = createLoop(renderer);
  loop.add((dt, t) => dust.update?.(dt, t));
  loop.setRender(() => post.composer.render());
  onResize((w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
  });
  await loader.done();

  Object.assign(window, { __debug: { renderer, scene, camera, post, bulb, dust, crt } });
}

boot();
