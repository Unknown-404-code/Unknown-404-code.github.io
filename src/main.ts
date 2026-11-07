import './styles/main.css';
import * as THREE from 'three';
import { chooseGrid, detectQuality, readDeviceInfo } from './config/quality';
import { site } from './config/site';
import { createRenderer } from './core/renderer';
import { createLoop } from './core/loop';
import { createComposer } from './core/composer';
import { createRoom, ROOM } from './world/room';
import { createBulb } from './world/bulb';
import { createDust } from './world/dust';
import { loadCrt } from './world/crt';
import { createLoader } from './ui/loader';
import { showFallback } from './ui/fallback';
import { Terminal } from './screen/terminal';
import { createTerminalCanvas } from './screen/terminalCanvas';
import { createCrtMaterial } from './screen/crtMaterial';
import { computeTerminalPose } from './camera/framing';
import { attachScreenInput } from './screen/screenInput';
import { createA11yMirror } from './ui/a11yMirror';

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

  // Terminal on the CRT glass.
  const grid = chooseGrid(window.innerWidth, window.innerHeight, crt.screenInfo.aspect);
  const mirror = createA11yMirror($('#a11y'), site, (id) => terminal.run(id));
  const terminal: Terminal = new Terminal({
    ...grid,
    site,
    onEffect: (e) => console.info('terminal effect', e),
    onLine: (l) => mirror.line(l),
  });
  const termCanvas = createTerminalCanvas(Math.max(640, window.innerWidth * q.pixelRatio), crt.screenInfo.aspect);
  const crtMat = createCrtMaterial(termCanvas.texture, q, grid.rows);
  crt.screen.material = crtMat;
  const screenGlow = new THREE.PointLight('#8cff5a', 0.06, 1.2, 2);
  screenGlow.position.copy(crt.screenInfo.center).addScaledVector(crt.screenInfo.normal, 0.25);
  scene.add(screenGlow);
  terminal.boot();
  terminal.finishTyping();
  termCanvas.draw(terminal);
  const screenInput = attachScreenInput({
    terminal,
    site,
    canvas: renderer.domElement,
    camera,
    screen: crt.screen,
    enabled: () => true, // TEMP (Task 9): the director gates this in Task 10
  });

  // TEMP (Task 8): frame the terminal until the director exists (Task 10).
  const frame = () => {
    const pose = computeTerminalPose(crt.screenInfo, camera.aspect, camera.fov);
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
  };
  frame();

  const post = createComposer(renderer, scene, camera, q);
  bulb.setLevel(1);
  dust.setLevel(1);
  crtMat.uniforms.uReflection.value = 1;
  await renderer.compileAsync(scene, camera);

  const loop = createLoop(renderer);
  let drawn = { version: -1, cursor: true };
  loop.add((dt, t) => {
    dust.update?.(dt, t);
    terminal.tick(dt * 1000);
    if (terminal.version !== drawn.version || terminal.cursorOn !== drawn.cursor) {
      termCanvas.draw(terminal);
      drawn = { version: terminal.version, cursor: terminal.cursorOn };
    }
    crtMat.uniforms.uTime.value = t;
  });
  loop.setRender(() => post.composer.render());
  onResize((w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
    terminal.resize(...(Object.values(chooseGrid(w, h, crt.screenInfo.aspect)) as [number, number]));
    frame();
  });
  await loader.done();
  screenInput.focus();

  Object.assign(window, { __debug: { renderer, scene, camera, post, bulb, dust, crt, terminal, crtMat, screenGlow, termCanvas } });
}

boot();
