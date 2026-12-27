// Prints an ADMIN_PASSWORD_HASH for a new /admin password. The password is never shown or stored.
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';

const ask = question => new Promise(resolve => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl.question(question, answer => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  rl._writeToOutput = () => {}; // typed characters stay hidden
});

const password = await ask('New admin password (hidden, at least 12 characters): ');
if (password.length < 12 || password.length > 256) { console.error('Use 12 to 256 characters.'); process.exit(1); }
if (password !== await ask('Type it again: ')) { console.error('The passwords do not match.'); process.exit(1); }
const salt = randomBytes(16).toString('hex');
console.log(`ADMIN_PASSWORD_HASH=${salt}:${scryptSync(password, salt, 64).toString('hex')}`);
