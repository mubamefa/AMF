import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

const apiProc = spawn(process.execPath, [path.join(__dirname, 'server.mjs')], {
  cwd: rootDir,
  stdio: 'inherit',
});

const viteProc = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: 'inherit',
});

const shutdown = code => {
  apiProc.kill();
  viteProc.kill();
  process.exit(code ?? 0);
};

apiProc.on('exit', code => {
  if (code) shutdown(code);
});
viteProc.on('exit', code => shutdown(code ?? 0));
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
