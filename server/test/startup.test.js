import 'dotenv/config';
import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uniqueTestDatabaseUri } from './test-database.js';

const serverDir = fileURLToPath(new URL('../', import.meta.url));

describe('documented local startup', () => {
  it('loads an env file when launched from the server workspace without using the operational database', async () => {
    const testUri = uniqueTestDatabaseUri(process.env.MONGODB_TEST_URI, 'start');
    const directory = await mkdtemp(join(tmpdir(), 'fixrelay-startup-'));
    const envFile = join(directory, '.env');
    await writeFile(envFile, `MONGODB_URI=${testUri}\n`);
    const environment = { ...process.env, PORT: '0', FIXRELAY_ENV_FILE: envFile };
    delete environment.MONGODB_URI;
    delete environment.MONGODB_TEST_URI;
    const child = spawn(process.execPath, ['src/index.js'], { cwd: serverDir, env: environment });
    let output = '';
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Startup timed out: ${output}`)), 10000);
        child.stdout.on('data', (data) => { output += data.toString(); if (output.includes('FixRelay API listening')) { clearTimeout(timer); resolve(); } });
        child.stderr.on('data', (data) => { output += data.toString(); });
        child.on('error', (error) => { clearTimeout(timer); reject(error); });
        child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Startup exited ${code}: ${output}`)); });
      });
      expect(output).toContain('FixRelay API listening');
    } finally { child.kill(); await rm(directory, { recursive: true, force: true }); }
  });
});
