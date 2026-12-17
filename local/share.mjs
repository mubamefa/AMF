import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

const buildResult = spawnSync(process.execPath, [viteBin, 'build'], {
  cwd: rootDir,
  stdio: 'inherit',
});

if (buildResult.status !== 0) {
  process.exit(buildResult.status ?? 1);
}

const apiProc = spawn(process.execPath, [path.join(__dirname, 'server.mjs')], {
  cwd: rootDir,
  stdio: 'inherit',
});

const previewProc = spawn(
  process.execPath,
  [viteBin, 'preview', '--port', '5173', '--strictPort'],
  {
    cwd: rootDir,
    stdio: 'inherit',
  }
);

const shutdown = code => {
  apiProc.kill();
  previewProc.kill();
  process.exit(code ?? 0);
};

apiProc.on('exit', code => {
  if (code) shutdown(code);
});
previewProc.on('exit', code => shutdown(code ?? 0));
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
