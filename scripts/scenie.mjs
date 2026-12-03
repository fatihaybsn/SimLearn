import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.SIMLEARN_PORT ?? '3471');
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError('SIMLEARN_PORT 1–65535 aralığında bir tamsayı olmalı.');
}

const configDir = await mkdtemp(join(tmpdir(), 'simlearn-scenie-'));
try {
  await writeFile(join(configDir, 'config.json'), JSON.stringify({ workspace, port }));
  const cli = fileURLToPath(new URL('../node_modules/scenie/bin/scenie.js', import.meta.url));
  const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], {
    cwd: workspace,
    env: { ...process.env, SCENIE_CONFIG_DIR: configDir },
    stdio: 'inherit',
  });
  const stop = (signal) => child.kill(signal);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  try {
    process.exitCode = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 143)));
    });
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
} finally {
  await rm(configDir, { force: true, recursive: true });
}
