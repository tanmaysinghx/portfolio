// `npm run dev`: recompiles on save (tsc --watch) and restarts the server (node --watch).
import { spawn } from 'node:child_process';

const run = args => spawn(process.execPath, args, { stdio: 'inherit' });
const children = [run(['node_modules/typescript/bin/tsc', '--watch', '--preserveWatchOutput']), run(['--watch', 'dist/src/main.js'])];
const stop = () => children.forEach(child => child.kill());
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
