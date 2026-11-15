import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

/** Words that exist only in dev mode. None may reach the published site. */
const LEAKS = ['__dev', 'DEV_PASSWORD', 'dev_session', 'dev-login', 'dev-form', 'dev-badge', 'Dev mode', 'Dev session', 'add cert', 'edit project', 'add contact', 'add disk'];

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

it('keeps dev mode out of the published build', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devmode-build-'));
  try {
    // The real build command in a clean environment: vitest's own NODE_ENV=test would switch DEV on.
    const { NODE_ENV: _n, VITEST: _v, ...env } = process.env;
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'silent'], { env });
    const files = walk(outDir);
    expect(files.some((f) => f.endsWith('index.html'))).toBe(true);
    expect(files.filter((f) => /dev(Mode|Forms|Login|Api)|formModel/i.test(path.basename(f)))).toEqual([]);
    for (const file of files.filter((f) => /\.(js|css|html)$/.test(f))) {
      const text = fs.readFileSync(file, 'utf8');
      expect(LEAKS.filter((word) => text.includes(word)), path.basename(file)).toEqual([]);
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}, 120_000);
