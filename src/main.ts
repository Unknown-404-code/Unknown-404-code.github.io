import './styles/main.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { chooseGrid, detectQuality, readDeviceInfo } from './config/quality';
import { site } from './config/site';
import { createRenderer } from './core/renderer';
import { createLoop } from './core/loop';
import { createComposer } from './core/composer';
import { createRoom, ROOM } from './world/room';
import { createBulb } from './world/bulb';
import { createDust } from './world/dust';
import { createEnvironment, ENV_INTENSITY } from './world/environment';
import { loadCrt } from './world/crt';
import { createDeskLamp } from './world/deskLamp';
import { createRadio } from './world/radio';
import { createSound } from './audio/sound';
import { ambience, sfx, tracks } from './config/radio';
import { loadBookcase, PROJECT_SHELF, type Bookcase } from './world/bookcase';
import { projects } from './config/projects';
import { BOOK, computeReadingPose, shelfSlots } from './book/bookPose';
import { createBookMesh, type BookMesh } from './book/bookMesh';
import { createBookReader } from './book/bookReader';
import { createPageArt } from './book/pageArt';
import { createShelfFlow } from './shelf/shelfFlow';
import { createShelfScene } from './shelf/shelfScene';
import { attachShelfInput } from './shelf/shelfInput';
import { certificates } from './config/certificates';
import { contacts } from './config/contact';
import { diskFor, disks, type Disk } from './config/about';
import { createFloppyDesk } from './about/floppyDesk';
import { createGameScreen } from './game/gameScreen';
import { createCertWall } from './wall/certWall';
import { createContactCorner } from './contact/contactCorner';
import { Terminal, type TerminalEffect } from './screen/terminal';
import { createTerminalCanvas } from './screen/terminalCanvas';
import { createCrtMaterial } from './screen/crtMaterial';
import { attachScreenInput } from './screen/screenInput';
import { createDirector } from './camera/director';
import { computeShelfPose, terminalFill } from './camera/framing';
import { registerStation, stations } from './config/stations';
import { timings } from './config/timings';
import { createBackButton } from './ui/back';
import { createLoader } from './ui/loader';
import { showFallback } from './ui/fallback';
import { createSkip } from './ui/skip';
import { createA11yMirror } from './ui/a11yMirror';
import { createCredits } from './ui/credits';
import { hideFallback } from './ui/fallback';

/** Room fill while standing at the shelf, whose inside the desk's bulb barely reaches. */
const AMBIENT = { room: 0.02, shelf: 0.5, wall: 0.5, contact: 0.25, about: 0.3, radio: 0.25 };
/** How far the room falls away while a book is open. */
const READING_DIM = { bulb: 0.6, ambient: 0.4 };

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
  const { renderer, onResize, onContextLost, onContextRestored } = createRenderer($<HTMLCanvasElement>('#scene'), q);
  const loader = createLoader(loaderRoot);

  // Skip is live from the very first frame; before the scene is ready it just remembers the request.
  let skipRequested = false;
  let skipNow: () => void = () => (skipRequested = true);
  const skip = createSkip($('#skip'), () => skipNow());

  // Corner links, usable from the first frame.
  const hud = $('#hud');
  hud.innerHTML = `<button type="button" data-credits>credits</button><a href="${site.classicUrl}">classic view</a><button type="button" data-sound></button>`;
  const sound = createSound(tracks, ambience, sfx);
  const soundButton = hud.querySelector<HTMLButtonElement>('[data-sound]')!;
  const showSound = () => {
    soundButton.textContent = sound.muted ? 'sound: off' : 'sound: on';
    soundButton.setAttribute('aria-pressed', String(!sound.muted));
  };
  soundButton.addEventListener('click', () => {
    sound.setMuted(!sound.muted);
    showSound();
  });
  showSound();
  let refocus: () => void = () => {};
  const credits = createCredits($<HTMLDialogElement>('#credits'), site.credits, () => refocus());
  hud.querySelector('[data-credits]')!.addEventListener('click', () => credits.open());

  // ── scene ──────────────────────────────────────────────
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#000000', 3, 9);
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 20);

  // Generated textures and geometry are made while the loader shows; this adds up what they cost.
  let startupMs = 0;
  const timed = <T>(make: () => T): T => {
    const start = performance.now();
    const made = make();
    startupMs += performance.now() - start;
    return made;
  };

  const room = timed(() => createRoom(q));
  const bulb = createBulb(q, { ceilingY: ROOM.height, hangY: 1.95, x: 0, z: room.deskCenter.z + 0.3, floorY: room.deskTopY });
  const dust = createDust(q, bulb.cone);
  const ambient = new THREE.AmbientLight('#ffd9b0', AMBIENT.room);
  scene.add(room.object3D, bulb.object3D, dust.object3D, ambient);
  // A faint reflection of the room, for plastic, glass and gilt. It dims and flickers with the bulb.
  let env = q.reflections ? timed(() => createEnvironment(renderer, bulb.cone.apex)) : null;
  scene.environment = env?.texture ?? null;
  const setBulb = (level: number) => {
    bulb.setLevel(level);
    dust.setLevel(level);
    scene.environmentIntensity = ENV_INTENSITY * level;
  };

  const fontReady = Promise.all([document.fonts.load('16px VGA'), document.fonts.load('16px "Courier Prime"'), document.fonts.load('16px "IM Fell English SC"')]).catch(() => undefined);
  // The phone, pen and mug load alongside the PC. The card is drawn, so the corner never fails.
  const corner = createContactCorner({
    contacts,
    heading: site.name,
    q,
    camera,
    canvas: renderer.domElement,
    manager: loader.manager,
    room,
    fly: (duration) => director.goTo('contact', { duration }),
    active: () => director.state === 'contact',
    onView: (open) => (open ? back.show('back to terminal') : back.hide()),
    onLeave: () => leaveShelf(),
  });
  scene.add(corner.object3D);
  let crt: Awaited<ReturnType<typeof loadCrt>>;
  try {
    crt = await loadCrt(loader.manager, q, room, (f) => loader.progress(f * 0.5));
  } catch (err) {
    console.error(err);
    loaderRoot.hidden = true;
    skip.hide();
    showFallback('load', fallbackRoot);
    return;
  }
  scene.add(crt.object3D);
  const floppies = createFloppyDesk({
    disks,
    q,
    camera,
    canvas: renderer.domElement,
    manager: loader.manager,
    room,
    pc: crt.object3D,
    fly: (duration) => director.goTo('about', { duration }),
    active: () => director.state === 'about',
    onView: (open) => (open ? back.show('back to terminal') : back.hide()),
    onLeave: () => leaveShelf(),
    // Back at the screen first, then the drive is read.
    onInsert(disk) {
      fillRoom(AMBIENT.room, timings.flyToTerminal);
      void director.goTo('terminal', { duration: timings.flyToTerminal }).then(() => readDisk(disk));
    },
  });
  scene.add(floppies.object3D);
  // After the disks: both listen to the pointer, and the lamp's cursor must be set last.
  const lamp = createDeskLamp({ q, camera, canvas: renderer.domElement, manager: loader.manager, room, active: () => director.state === 'about' });
  scene.add(lamp.object3D);
  /** Switches the radio's music over. False if it has none. */
  const toggleRadio = (): boolean => {
    const switched = sound.setRadio(!sound.radioOn);
    radio.setOn(sound.radioOn);
    return switched;
  };
  const radio = createRadio({ q, camera, canvas: renderer.domElement, manager: loader.manager, room, active: () => director.state === 'contact' || director.state === 'radio',
    onClick: toggleRadio,
    fly: (duration) => director.goTo('radio', { duration }),
    onView: (open) => (open ? back.show('back to terminal') : back.hide()),
    onLeave: () => leaveShelf(),
  });
  scene.add(radio.object3D);

  // Losing the bookcase costs the projects room, not the site: the terminal says so and carries on.
  let bookcase: Bookcase | null = null;
  try {
    bookcase = await loadBookcase(loader.manager, q, room, (f) => loader.progress(0.5 + f * 0.35));
    room.setDeskWood(bookcase.deskWood);
    scene.add(bookcase.object3D);
  } catch (err) {
    console.error(err);
  }
  await Promise.all([corner.ready, floppies.ready, lamp.ready, radio.ready]);
  radio.setOn(sound.radioOn);
  loader.progress(0.85);

  const books: BookMesh[] = bookcase ? timed(() => projects.map((project, i) => createBookMesh(project, i, q))) : [];
  const slots = shelfSlots(books.map((b) => b.thickness), PROJECT_SHELF.xMin, PROJECT_SHELF.xMax);
  books.forEach((book, i) => {
    // Spine out, standing on the board.
    book.object3D.position.set(slots[i].x, PROJECT_SHELF.boardTopY + book.height / 2, PROJECT_SHELF.spineZ);
    book.object3D.rotation.y = Math.PI / 2;
    book.object3D.scale.z = slots[i].thickness / book.thickness;
    scene.add(book.object3D);
  });

  const projectsEntry = site.menu.find((m) => m.id === 'projects')!;
  const registerShelf = () => registerStation({ id: 'shelf', ...computeShelfPose(camera.aspect, camera.fov) });
  if (bookcase) registerShelf();
  else {
    projectsEntry.station = undefined;
    projectsEntry.comingSoon = 'The bookshelf is out of reach right now. Type classic to read about my projects.';
  }
  await fontReady;
  timed(() => books.forEach((b) => b.redrawTitles()));
  corner.redraw();
  floppies.redraw();
  loader.progress(0.92);

  // ── terminal on the glass ──────────────────────────────
  const grid = chooseGrid(window.innerWidth, window.innerHeight, crt.screenInfo.aspect, terminalFill(window.innerWidth / window.innerHeight));
  // A screen-reader menu choice during the intro skips to the terminal first, so the command runs.
  const mirror = createA11yMirror($('#a11y'), site, projects, certificates, contacts, disks, (id) => {
    director.skip();
    terminal.run(id);
  });
  const onEffect = (e: TerminalEffect) => {
    if (e.type === 'goto' && e.station === 'shelf') goToShelf();
    else if (e.type === 'goto' && e.station === 'wall') goToWall();
    else if (e.type === 'goto' && e.station === 'contact') goToContact();
    else if (e.type === 'goto' && e.station === 'about') goToAbout();
    else if (e.type === 'goto' && e.station === 'radio') goToRadio();
    else if (e.type === 'goto' && stations[e.station]) void director.goTo(e.station);
    else if (e.type === 'classic') window.location.href = site.classicUrl;
    else if (e.type === 'credits') credits.open();
  };
  // Dev mode's hook. It stays empty in the published site: see the development-only block below.
  let devUnknown: ((raw: string) => boolean) | undefined;
  const terminal: Terminal = new Terminal({
    ...grid,
    site,
    onEffect,
    onLine: (l) => mirror.line(l),
    onSound: (s) => sound.play(s),
    // A disk's file name typed at the prompt reads it without a walk to the desk.
    onUnknown(raw) {
      const disk = diskFor(raw, disks);
      if (disk) readDisk(disk, true);
      // The lamp's switch for those who cannot click it.
      const switched = /^(lamp|light)$/i.test(raw.trim()) && lamp.toggle();
      if (switched) terminal.say([`The desk lamp is ${lamp.on ? 'on' : 'off'}.`]);
      // And the radio's.
      const tuned = /^music$/i.test(raw.trim()) && toggleRadio();
      if (tuned) terminal.say([`The radio is ${sound.radioOn ? 'on' : 'off'}.`]);
      return !!disk || switched || tuned || (devUnknown?.(raw) ?? false);
    },
  });
  const termCanvas = createTerminalCanvas(Math.max(640, window.innerWidth * q.pixelRatio), crt.screenInfo.aspect, q.tier === 'high' ? 1536 : 1024);
  // The bulb hangs above the glass, so its true mirror image never reaches the chair. The glass reflects
  // a point over the visitor's right shoulder instead, which puts the glint in the top right corner.
  const reflected = crt.screenInfo.center.clone().add(new THREE.Vector3(0.45, 0.635, 0)).addScaledVector(crt.screenInfo.normal, 0.787);
  const crtMat = createCrtMaterial(termCanvas.texture, q, grid.rows, reflected);
  crt.screen.material = crtMat;
  termCanvas.draw(terminal);

  // ── the disks ──────────────────────────────────────────
  const secret = disks.find((d) => d.game)?.text ?? '';
  const game = createGameScreen({
    canvas: termCanvas.canvas,
    texture: termCanvas.texture,
    surface: renderer.domElement,
    secret,
    onExit(g) {
      drawn.version = -1; // the terminal takes its screen back
      back.hide();
      floppies.eject();
      terminal.say([g.phase === 'won' ? `File recovered: ${secret}` : `Disk ejected. ${g.got} of ${g.goal} bytes recovered.`]);
      screenInput.focus();
    },
  });
  /** Has the terminal read a disk: type its file out, or run the game on it. */
  function readDisk(disk: Disk, typed = false) {
    if (disk.game) {
      terminal.finishTyping();
      game.open();
      back.show('eject disk');
    } else terminal.say([...(typed ? [] : [`A:\\>TYPE ${disk.file}`, '']), ...disk.text.split('\n')]);
  }

  const screenGlow = new THREE.PointLight('#8cff5a', 0, 1.2, 2);
  screenGlow.position.copy(crt.screenInfo.center).addScaledVector(crt.screenInfo.normal, 0.25);
  scene.add(screenGlow);
  const SCREEN_GLOW_CD = 0.06;

  const post = createComposer(renderer, scene, camera, q);

  // ── the shelf ──────────────────────────────────────────
  const back = createBackButton($('#back'), () => (game.running ? game.close() : floppies.open ? floppies.back() : corner.open ? corner.back() : radio.open ? radio.back() : wall.view ? wall.back() : shelfInput.back()));
  const fillRoom = (level: number, duration: number) => gsap.to(ambient, { intensity: level, duration, overwrite: true });
  function goToShelf() {
    // Only from the terminal: the screen-reader menu can ask from anywhere.
    if (director.state !== 'terminal') return;
    fillRoom(AMBIENT.shelf, timings.flyToShelf);
    void director.goTo('shelf', { duration: timings.flyToShelf }).then(() => {
      if (director.state === 'shelf') shelfScene.dispatch({ type: 'enter' });
    });
  }
  function leaveShelf() {
    fillRoom(AMBIENT.room, timings.flyToTerminal);
    void director.goTo('terminal', { duration: timings.flyToTerminal });
  }
  // Left to right on screen; the shelf packs project order from the right.
  const shelfFlow = createShelfFlow([...books].reverse().map((b) => b.project.id));
  // The page is its share of the viewport's limiting side, sized for the device's pixels.
  const pagePixels = () => {
    const { singlePage, distance } = computeReadingPose(camera.aspect, camera.fov, BOOK.pageW, BOOK.pageH);
    const shown = singlePage ? BOOK.pageH / (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) : 0.85;
    return window.innerHeight * q.pixelRatio * shown;
  };
  const reader = createBookReader(createPageArt(pagePixels, (texture) => renderer.initTexture(texture)), q.reducedMotion);
  const shelfScene = createShelfScene({
    camera,
    q,
    books,
    flow: shelfFlow,
    reader,
    fade: $('#fade'),
    setDim(a) {
      setBulb(THREE.MathUtils.lerp(1, READING_DIM.bulb, a));
      ambient.intensity = AMBIENT.shelf * THREE.MathUtils.lerp(1, READING_DIM.ambient, a);
    },
    onLeave: leaveShelf,
    onState(state) {
      // Page drags must not scroll or zoom on a phone.
      renderer.domElement.style.touchAction = state === 'left' ? '' : 'none';
      if (state === 'left') back.hide();
      else back.show(state === 'browsing' || state === 'hovering' ? 'back to terminal' : 'close book');
    },
  });
  const shelfInput = attachShelfInput({
    canvas: renderer.domElement,
    camera,
    books,
    flow: shelfFlow,
    scene: shelfScene,
    reader,
    active: () => director.state === 'shelf',
  });

  // ── the certificates ───────────────────────────────────
  const verify = document.createElement('a');
  verify.className = 'skip verify';
  verify.target = '_blank';
  verify.rel = 'noopener';
  verify.textContent = 'verify certificate';
  verify.hidden = true;
  $('#back').prepend(verify);
  const wall = timed(() =>
    createCertWall({
      certificates,
      q,
      camera,
      canvas: renderer.domElement,
      fly: (station, duration) => director.goTo(station, { duration }),
      active: () => director.state === 'wall',
      onView(view) {
        if (!view) return back.hide();
        back.show(view === 'wall' ? 'back to terminal' : 'back to wall');
        const url = view === 'wall' ? undefined : view.url;
        verify.hidden = !url;
        if (url) verify.href = url;
      },
      onLeave: leaveShelf,
      onPan: () => director.reframe(),
    }),
  );
  scene.add(wall.object3D);
  function goToWall() {
    if (director.state !== 'terminal') return;
    fillRoom(AMBIENT.wall, timings.flyToShelf);
    wall.enter();
  }

  function goToContact() {
    if (director.state !== 'terminal') return;
    fillRoom(AMBIENT.contact, timings.flyToShelf);
    corner.enter();
  }

  function goToRadio() {
    if (director.state !== 'terminal') return;
    fillRoom(AMBIENT.radio, timings.flyToShelf);
    radio.enter();
  }

  function goToAbout() {
    if (director.state !== 'terminal') return;
    fillRoom(AMBIENT.about, timings.flyToShelf);
    floppies.enter();
  }

  // ── camera director ────────────────────────────────────
  const screenInput = attachScreenInput({
    terminal,
    site,
    canvas: renderer.domElement,
    camera,
    screen: crt.screen,
    enabled: () => director.state === 'terminal' && !game.running,
  });
  const director = createDirector({
    camera,
    q,
    screen: crt.screenInfo,
    setLight(level) {
      setBulb(level);
      crtMat.uniforms.uReflection.value = level;
    },
    setScreenPower(p) {
      crtMat.uniforms.uBrightness.value = p;
      screenGlow.intensity = SCREEN_GLOW_CD * p;
    },
    setBloom: (s) => (post.bloom.strength = s),
    bloomBase: q.bloomStrength,
    bootTerminal: () => terminal.boot(),
    finishTerminal: () => terminal.finishTyping(),
    onTerminalReady() {
      skip.hide();
      bulb.freezeShadows();
      screenInput.focus();
    },
    onTerminalReturn: () => screenInput.focus(),
    fade: $('#fade'),
  });

  // Compile every program with the lights on so the first flicker doesn't stall.
  setBulb(1);
  camera.position.set(stations.doorway.position.x, stations.doorway.position.y, stations.doorway.position.z);
  camera.lookAt(stations.doorway.lookAt.x, stations.doorway.lookAt.y, stations.doorway.lookAt.z);
  // The composer renders into a render target, which uses different (linear, untone-mapped)
  // program variants than the screen: compile those, then draw one frame behind the loader so
  // the bloom passes and the shadow-depth program are built too.
  // The page sheets join in just for this, so the first book opened doesn't stall on their shaders.
  const pages = reader.object3D;
  pages.traverse((o) => (o.visible = true));
  scene.add(pages);
  renderer.setRenderTarget(post.composer.renderTarget1);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  post.composer.render();
  pages.removeFromParent();
  const compiledPrograms = renderer.info.programs?.length ?? 0;

  const loop = createLoop(renderer);
  let drawn = { version: -1, cursor: true };
  loop.add((dt, t) => {
    dust.update?.(dt, t);
    terminal.tick(dt * 1000);
    if (game.running) game.frame(dt);
    else if (terminal.version !== drawn.version || terminal.cursorOn !== drawn.cursor) {
      termCanvas.draw(terminal);
      drawn = { version: terminal.version, cursor: terminal.cursorOn };
    }
    crtMat.uniforms.uTime.value = t;
    director.update(dt);
  });
  loop.setRender(() => post.composer.render());

  onResize((w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
    const g = chooseGrid(w, h, crt.screenInfo.aspect, terminalFill(w / h));
    terminal.resize(g.cols, g.rows);
    crtMat.uniforms.uScanlines.value = g.rows * 7;
    if (bookcase) registerShelf();
    wall.reframe();
    corner.reframe();
    radio.reframe();
    floppies.reframe();
    director.reframe();
    shelfScene.reframe();
  });
  window.addEventListener('pointermove', (e) => {
    director.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
  });

  refocus = () => {
    if (director.state === 'terminal') screenInput.focus();
  };
  onContextLost(() => {
    loop.pause();
    showFallback('context', fallbackRoot);
  });
  onContextRestored(() => {
    if (env) {
      env.dispose();
      env = createEnvironment(renderer, bulb.cone.apex);
      scene.environment = env.texture;
    }
    hideFallback(fallbackRoot);
    loop.resume();
  });

  director.playIntro(); // the full intro, on every load
  skipNow = () => director.skip();
  await loader.done();
  if (skipRequested) director.skip();

  // Development only: the shipped site must not hand out the parsed bookcase model.
  if (import.meta.env.DEV) {
    devUnknown = await (await import('./dev/devMode')).initDevMode({ terminal, certificates, projects, contacts, disks, tracks, ambience, sfx });
    const { createLookdev } = await import('./dev/lookdev');
    const lookdev = createLookdev({ renderer, scene, camera, post, startupMs });
    Object.assign(window, { __debug: { gsap, shelfFlow, reader, renderer, scene, camera, post, bulb, dust, crt, bookcase, books, corner, floppies, lamp, radio, sound, game, terminal, termCanvas, crtMat, director, compiledPrograms, lookdev } });
  }
}

boot();
