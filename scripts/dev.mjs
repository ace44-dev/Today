import { spawn } from 'node:child_process';
import process from 'node:process';

const useShell = process.platform === 'win32';
const children = [
  spawn('npm', ['run', 'dev:client'], { stdio: 'inherit', shell: useShell }),
  spawn('npm', ['run', 'dev:server'], { stdio: 'inherit', shell: useShell }),
];

let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

for (const child of children) {
  child.on('error', (error) => {
    console.error(error);
    shutdown(1);
  });
  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
    console.error(`Dev process stopped (${reason}).`);
    shutdown(code ?? 1);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
