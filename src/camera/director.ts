import * as THREE from 'three';
import gsap from 'gsap';
import type { Quality } from '../config/quality';
import { registerStation, stations, type Station } from '../config/stations';
import { timings } from '../config/timings';
import { computeTerminalPose, terminalFill, type ScreenFrame } from './framing';

export interface DirectorOptions {
  camera: THREE.PerspectiveCamera;
  q: Quality;
  screen: ScreenFrame;
  /** Bulb + dust level, 0..1. */
  setLight(level: number): void;
  /** CRT power, 0 (off) .. 1 (on). */
  setScreenPower(power: number): void;
  setBloom(strength: number): void;
  bloomBase: number;
  /** Starts the terminal boot text once the camera has arrived. */
  bootTerminal(): void;
  /** Fast-forwards the boot text (Skip). */
  finishTerminal(): void;
  onTerminalReady(): void;
  /** The camera has flown back to the terminal from elsewhere in the room. */
  onTerminalReturn(): void;
  /** Black overlay used for the reduced-motion cut. */
  fade: HTMLElement;
}

export type DirectorState = 'idle' | 'intro' | 'terminal' | 'moving' | 'shelf' | 'wall' | 'contact' | 'about' | 'radio';

/** The state the camera is in once it stands at a station. Both views of the certificates are 'wall'. */
const STANDING: Record<string, DirectorState> = { terminal: 'terminal', shelf: 'shelf', wall: 'wall', certificate: 'wall', contact: 'contact', about: 'about', radio: 'radio' };

export interface Director {
  readonly state: DirectorState;
  playIntro(): void;
  skip(): void;
  goTo(id: string, opts?: { duration?: number }): Promise<void>;
  update(dt: number): void;
  setPointer(nx: number, ny: number): void;
  reframe(): void;
}

const FLICKER: [level: number, hold: number][] = [
  [1, 0.07],
  [0, 0.13],
  [0.35, 0.09],
  [1, 0.05],
  [0.08, 0.06],
  [0.85, 0.22],
  [0, 0.28],
];

const DEFAULT_FLIGHT = 1.6;
/** A flight bows up and toward the room, so it reads as walking over rather than sliding. */
const SWING = new THREE.Vector3(0, 0.06, 0.12);

export function createDirector(o: DirectorOptions): Director {
  const { camera, q } = o;
  const look = new THREE.Vector3();
  const v = new THREE.Vector3();
  const light = { level: 0 };
  const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  let state: DirectorState = 'idle';
  let tl: gsap.core.Timeline | null = null;
  let ready = false;
  /** Where parallax orbits. */
  let current = 'terminal';

  const terminalStation = (): Station => {
    const pose = computeTerminalPose(o.screen, camera.aspect, camera.fov, terminalFill(camera.aspect));
    return { id: 'terminal', position: pose.position, lookAt: pose.lookAt };
  };
  registerStation(terminalStation());

  const place = (s: Station) => {
    camera.position.set(s.position.x, s.position.y, s.position.z);
    look.set(s.lookAt.x, s.lookAt.y, s.lookAt.z);
    camera.lookAt(look);
  };

  const applyLight = () => o.setLight(light.level);

  const arrive = () => {
    if (ready) return;
    ready = true;
    state = 'terminal';
    place(stations.terminal);
    light.level = 1;
    applyLight();
    o.setScreenPower(1);
    o.setBloom(o.bloomBase);
    o.bootTerminal();
    o.onTerminalReady();
  };

  /** Camera along a gently raised curve from doorway to the screen, look target easing across. */
  function addPush(timeline: gsap.core.Timeline, at: number, duration: number) {
    const from = stations.doorway;
    const to = stations.terminal;
    const a = new THREE.Vector3(from.position.x, from.position.y, from.position.z);
    const c = new THREE.Vector3(to.position.x, to.position.y, to.position.z);
    const b = a.clone().lerp(c, 0.55).add(new THREE.Vector3(0, 0.1, 0));
    const curve = new THREE.CatmullRomCurve3([a, b, c]);
    const lookFrom = new THREE.Vector3(from.lookAt.x, from.lookAt.y, from.lookAt.z);
    const lookTo = new THREE.Vector3(to.lookAt.x, to.lookAt.y, to.lookAt.z);
    const p = { t: 0 };
    timeline.to(
      p,
      {
        t: 1,
        duration,
        ease: 'power2.inOut',
        onUpdate() {
          curve.getPoint(p.t, camera.position);
          look.lerpVectors(lookFrom, lookTo, gsap.parseEase('power1.inOut')(p.t));
          camera.lookAt(look);
          o.setBloom(o.bloomBase + 0.15 * Math.sin(p.t * Math.PI));
        },
      },
      at,
    );
  }

  function fullIntro(timeline: gsap.core.Timeline) {
    // 0–1.0 s: black. 1.0–2.5 s: the bulb catches.
    let t = 1.0;
    for (const [level, hold] of FLICKER) {
      timeline.set(light, { level, onUpdate: applyLight, onComplete: applyLight }, t);
      t += hold;
    }
    timeline.to(light, { level: 1, duration: 2.5 - t, ease: 'power1.in', onUpdate: applyLight }, t);
    // 2.5–4.0 s: hold in the doorway with a tiny drift.
    timeline.to(camera.position, { x: '+=0.02', duration: 0.75, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 2.5);
    // 4.0–7.0 s: push in to the screen.
    addPush(timeline, 4.0, 3.0);
  }

  function reducedIntro(timeline: gsap.core.Timeline) {
    timeline.to(light, { level: 1, duration: 0.6, ease: 'none', onUpdate: applyLight }, 0.3);
    timeline.to(o.fade, { opacity: 1, duration: 0.25 }, 1.4);
    timeline.call(() => place(stations.terminal), [], 1.65);
    timeline.to(o.fade, { opacity: 0, duration: 0.25 }, 1.65);
  }

  return {
    get state() {
      return state;
    },

    playIntro() {
      if (state !== 'idle') return;
      state = 'intro';
      place(stations.doorway);
      light.level = 0;
      applyLight();
      o.setScreenPower(0.25);
      tl = gsap.timeline({ onComplete: arrive });
      if (q.reducedMotion) reducedIntro(tl);
      else fullIntro(tl);
    },

    skip() {
      if (state !== 'intro' && state !== 'idle') {
        o.finishTerminal();
        return;
      }
      tl?.kill();
      tl = null;
      gsap.set(o.fade, { opacity: 0 });
      arrive();
      o.finishTerminal();
    },

    goTo(id, opts = {}) {
      const s = id === 'terminal' ? terminalStation() : stations[id];
      if (!s || state === 'intro' || state === 'moving') return Promise.resolve();
      state = 'moving';
      return new Promise((resolve) => {
        const finish = () => {
          // The window may have changed shape on the way: land on the pose as it is now.
          if (id === 'terminal') registerStation(terminalStation());
          place(stations[id] ?? s);
          current = id;
          state = STANDING[id] ?? 'idle';
          if (id === 'terminal') o.onTerminalReturn();
          resolve();
        };
        if (q.reducedMotion) {
          gsap
            .timeline({ onComplete: finish })
            .to(o.fade, { opacity: 1, duration: timings.reducedFade })
            .call(() => place(s))
            .to(o.fade, { opacity: 0, duration: timings.reducedFade });
          return;
        }
        const lookFrom = look.clone();
        const lookTo = new THREE.Vector3(s.lookAt.x, s.lookAt.y, s.lookAt.z);
        const start = camera.position.clone();
        const end = new THREE.Vector3(s.position.x, s.position.y, s.position.z);
        const curve = new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).add(SWING), end]);
        const p = { t: 0 };
        gsap.to(p, {
          t: 1,
          duration: opts.duration ?? DEFAULT_FLIGHT,
          ease: 'power2.inOut',
          onUpdate() {
            curve.getPoint(p.t, camera.position);
            look.lerpVectors(lookFrom, lookTo, p.t);
            camera.lookAt(look);
          },
          onComplete: finish,
        });
      });
    },

    update(dt) {
      if ((state !== 'terminal' && state !== 'shelf' && state !== 'wall' && state !== 'contact' && state !== 'about' && state !== 'radio') || !q.parallax) return;
      const k = 1 - Math.exp(-dt * 4);
      parallax.x += (parallax.tx - parallax.x) * k;
      parallax.y += (parallax.ty - parallax.y) * k;
      const s = stations[current];
      // Sideways as the camera sees it: the wall station looks along x, the others along z.
      v.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(parallax.x * 0.015);
      camera.position.set(s.position.x + v.x, s.position.y + parallax.y * 0.01, s.position.z + v.z);
      camera.lookAt(look);
    },

    setPointer(nx, ny) {
      parallax.tx = nx;
      parallax.ty = ny;
    },

    reframe() {
      registerStation(terminalStation());
      if (state === 'terminal') place(stations.terminal);
      if (state === 'shelf' || state === 'wall' || state === 'contact' || state === 'about' || state === 'radio') place(stations[current]);
    },
  };
}
