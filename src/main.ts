import './styles/main.css';
import * as THREE from 'three';
import { detectQuality, readDeviceInfo } from './config/quality';
import { createRenderer } from './core/renderer';
import { createLoop } from './core/loop';
import { createComposer } from './core/composer';
import { createRoom } from './world/room';

const q = detectQuality(readDeviceInfo());
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const { renderer, onResize } = createRenderer(canvas, q);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#000000', 3, 9);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 20);
camera.position.set(0, 1.6, 1.8);
camera.lookAt(0, 0.9, -1.6);

const room = createRoom(q);
scene.add(room.object3D);

// TEMP (Task 4): light so the room can be checked; replaced by the bulb in Task 5.
const temp = new THREE.PointLight('#ffb36b', 25, 6, 2);
temp.position.set(0, 1.65, -1.55);
temp.castShadow = q.shadows;
scene.add(temp, new THREE.AmbientLight('#ffffff', 0.02));

const post = createComposer(renderer, scene, camera, q);
const loop = createLoop(renderer);
loop.setRender(() => post.composer.render());
onResize((w, h) => {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  post.setSize(w, h);
});

Object.assign(window, { __debug: { renderer, scene, camera, post } });
