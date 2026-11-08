/** Camera framing math for the terminal station. Pure: no three.js dependency. */

export interface Vector3Like {
  x: number;
  y: number;
  z: number;
}

export interface ScreenFrame {
  center: Vector3Like;
  /** Unit vector pointing out of the screen, toward the viewer. */
  normal: Vector3Like;
  width: number;
  height: number;
}

/**
 * How much of the view the screen fills at the terminal station. Landscape leaves a margin so the
 * monitor around the glass stays in shot; portrait phones keep the screen big so text stays legible.
 */
export function terminalFill(aspect: number): number {
  return aspect < 1 ? 0.9 : 0.78;
}

/**
 * At the shelf: the whole opening on landscape, just the project books on portrait, where the
 * opening would come out too small to read a spine.
 */
export function computeShelfPose(aspect: number, fovDeg: number): { position: Vector3Like; lookAt: Vector3Like } {
  const portrait = aspect < 1;
  return computeTerminalPose(
    {
      center: { x: portrait ? 1.47 : 1.3, y: 1.33, z: -1.69 },
      normal: { x: 0, y: 0, z: 1 },
      width: portrait ? 0.55 : 0.95,
      height: 0.6,
    },
    aspect,
    fovDeg,
    1,
  );
}

/**
 * Places the camera on the screen's normal at the distance where the screen
 * (shrunk by `fill`) exactly fits the view: width-limited on portrait, height-limited on landscape.
 */
export function computeTerminalPose(
  screen: ScreenFrame,
  aspect: number,
  fovDeg: number,
  fill = 0.96,
): { position: Vector3Like; lookAt: Vector3Like } {
  const tanHalf = Math.tan((fovDeg * Math.PI) / 180 / 2);
  const distH = screen.height / fill / 2 / tanHalf;
  const distW = screen.width / fill / 2 / (tanHalf * aspect);
  const d = Math.max(distH, distW);
  const n = screen.normal;
  const len = Math.hypot(n.x, n.y, n.z) || 1;
  return {
    position: {
      x: screen.center.x + (n.x / len) * d,
      y: screen.center.y + (n.y / len) * d,
      z: screen.center.z + (n.z / len) * d,
    },
    lookAt: screen.center,
  };
}
