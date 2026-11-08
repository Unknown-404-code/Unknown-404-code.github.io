import { describe, expect, it } from 'vitest';
import { computeShelfPose, computeTerminalPose } from '../src/camera/framing';

const screen = { center: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 }, width: 0.3, height: 0.25 };
const dist = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - 0, p.y - 1, p.z - 0);

describe('computeTerminalPose', () => {
  it('camera sits on the screen normal', () => {
    const pose = computeTerminalPose(screen, 16 / 9, 40);
    expect(pose.position.x).toBeCloseTo(0);
    expect(pose.position.y).toBeCloseTo(1);
    expect(pose.position.z).toBeGreaterThan(0);
    expect(pose.lookAt).toEqual(screen.center);
  });

  it('portrait fits width, landscape fits height', () => {
    const portrait = computeTerminalPose(screen, 0.46, 40);
    const landscape = computeTerminalPose(screen, 1.6, 40);
    expect(dist(portrait.position)).toBeGreaterThan(dist(landscape.position));

    const fill = 0.96;
    const visibleHeight = 2 * dist(landscape.position) * Math.tan((40 * Math.PI) / 180 / 2);
    expect(visibleHeight).toBeCloseTo(screen.height / fill, 6);

    const visibleWidth = 2 * dist(portrait.position) * Math.tan((40 * Math.PI) / 180 / 2) * 0.46;
    expect(visibleWidth).toBeCloseTo(screen.width / fill, 6);
  });

  it('follows a tilted normal', () => {
    const pose = computeTerminalPose({ ...screen, normal: { x: 1, y: 0, z: 0 } }, 1.5, 40);
    expect(pose.position.x).toBeGreaterThan(0);
    expect(pose.position.z).toBeCloseTo(0);
  });
});

describe('terminalFill', () => {
  it('leaves room for the monitor around the screen on landscape screens', async () => {
    const { terminalFill } = await import('../src/camera/framing');
    expect(terminalFill(16 / 10)).toBeLessThan(0.85);
    expect(terminalFill(16 / 10)).toBeGreaterThan(0.6);
  });

  it('keeps the text large on portrait phones', async () => {
    const { terminalFill } = await import('../src/camera/framing');
    expect(terminalFill(375 / 812)).toBeGreaterThanOrEqual(0.88);
  });

  it('a lower fill puts the camera further away', () => {
    const near = computeTerminalPose(screen, 1.6, 40, 0.96);
    const far = computeTerminalPose(screen, 1.6, 40, 0.78);
    expect(dist(far.position)).toBeGreaterThan(dist(near.position));
  });
});

describe('computeShelfPose', () => {
  it('landscape shows the whole shelf opening, centred on the bookcase', () => {
    const p = computeShelfPose(1.6, 40);
    expect(p.lookAt).toEqual({ x: 1.3, y: 1.33, z: -1.69 });
    expect(p.position.x).toBeCloseTo(1.3);
    expect(p.position.z).toBeCloseTo(-1.69 + 0.82, 1);
  });
  it('portrait centres on the project books and stays in the room', () => {
    const p = computeShelfPose(0.46, 40);
    expect(p.lookAt.x).toBeCloseTo(1.47);
    expect(p.position.z).toBeLessThan(2);
  });
});
