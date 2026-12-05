import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tscBin = path.resolve(apiRoot, '../../node_modules/.bin/tsc');

const initialBuild = spawnSync(tscBin, ['-p', 'tsconfig.json'], {
  cwd: apiRoot,
  stdio: 'inherit',
});

if (initialBuild.status !== 0 || !existsSync(path.join(apiRoot, 'dist/main.js'))) {
  process.exit(initialBuild.status ?? 1);
}

const tscWatch = spawn(tscBin, ['-p', 'tsconfig.json', '--watch'], {
  cwd: apiRoot,
  stdio: 'inherit',
});

const nodeWatch = spawn(process.execPath, ['--watch', 'dist/main.js'], {
  cwd: apiRoot,
  stdio: 'inherit',
});

function shutdown(signal) {
  tscWatch.kill(signal);
  nodeWatch.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

nodeWatch.on('exit', (code) => {
  tscWatch.kill('SIGTERM');
  process.exit(code ?? 0);
});
