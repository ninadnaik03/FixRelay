import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
const serverDir = fileURLToPath(new URL('../', import.meta.url));

describe('documented local startup', () => {
  it.skipIf(!existsSync(rootEnv))('loads root .env when launched from server workspace', async () => {
    const environment = { ...process.env, PORT: '0' };
    delete environment.MONGODB_URI;
    delete environment.MONGODB_TEST_URI;
    const child = spawn(process.execPath, ['src/index.js'], { cwd: serverDir, env: environment });
    let output = '';
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Startup timed out: ${output}`)), 10000);
        child.stdout.on('data', (data) => { output += data.toString(); if (output.includes('FixRelay API listening')) { clearTimeout(timer); resolve(); } });
        child.stderr.on('data', (data) => { output += data.toString(); });
        child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Startup exited ${code}: ${output}`)); });
      });
      expect(output).toContain('FixRelay API listening');
    } finally { child.kill(); }
  });
});
