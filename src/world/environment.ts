import * as THREE from 'three';

/** How strongly the room reflects in shiny things when the bulb is fully on. */
export const ENV_INTENSITY = 0.35;

/**
 * What the room looks like to anything shiny: a dark box with one warm glow where the bulb hangs.
 * Drawn once into a small prefiltered cube map.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer, bulb: THREE.Vector3): { texture: THREE.Texture; dispose(): void } {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 4), new THREE.MeshBasicMaterial({ color: '#0d0906', side: THREE.BackSide }));
  room.position.y = 1.3;
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(40) }));
  glow.position.copy(bulb);
  scene.add(room, glow);
  const pmrem = new THREE.PMREMGenerator(renderer);
  // Seen from between the desk and the bookcase, where the shiny things are.
  const target = pmrem.fromScene(scene, 0.03, 0.1, 10, { position: new THREE.Vector3(0.6, 1.1, -1.3) });
  pmrem.dispose();
  for (const mesh of [room, glow]) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  return { texture: target.texture, dispose: () => target.dispose() };
}

/**
 * Scales how much of the room's reflection one material shows; 0 mutes it. three.js ignores a
 * material's own `envMapIntensity` when the reflection comes from the scene, so this patches the shader.
 */
export function scaleReflection(material: THREE.MeshStandardMaterial, factor: number): void {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <envmap_physical_pars_fragment>',
      THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('envMapIntensity', `(envMapIntensity * ${factor.toFixed(3)})`),
    );
  };
  material.customProgramCacheKey = () => `${key}|reflection ${factor}`;
}
