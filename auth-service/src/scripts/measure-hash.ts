import { hashPassword } from '../lib/password.js';

const runs = 10;
const start = performance.now();

for (let i = 0; i < runs; i++) {
  await hashPassword('measure-this-password');
}

const msPerHash = (performance.now() - start) / runs;
console.log(`argon2id: ${msPerHash.toFixed(0)} ms per hash`);
