const { spawn } = require('node:child_process');
const path = require('node:path');

const children = [];
let shuttingDown = false;

function stopChildren(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill(signal);
  }
}

function start(command, args, env) {
  const child = spawn(command, args, {
    cwd: __dirname,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  children.push(child);
  child.once('error', (error) => {
    console.error(`Could not start ${command}: ${error.message}`);
    process.exitCode = 1;
    stopChildren();
  });
  child.once('exit', (code, signal) => {
    if (!shuttingDown) {
      process.exitCode = code || (signal ? 1 : 0);
      stopChildren();
    }
  });
  return child;
}

process.once('SIGINT', () => stopChildren('SIGINT'));
process.once('SIGTERM', () => stopChildren('SIGTERM'));

start(process.execPath, [path.join(__dirname, 'server.cjs')], { PORT: '3001' });
start(process.execPath, [path.join(__dirname, 'node_modules/react-scripts/scripts/start.js')], {
  BROWSER: 'none',
  HOST: '127.0.0.1',
  PORT: process.env.PORT || '3000',
});
