// Usage: node scripts/brute-force.mjs <victim-email>
const AUTH_URL = process.env.AUTH_URL ?? 'http://localhost:4000';
const email = process.argv[2];

if (!email) {
  console.error('Usage: node scripts/brute-force.mjs <victim-email>');
  process.exit(1);
}

console.log(`Guessing passwords for ${email}...\n`);

for (let attempt = 1; attempt <= 8; attempt++) {
  const res = await fetch(`${AUTH_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: `guess-number-${attempt}` }),
  });
  const body = await res.json();

  console.log(`attempt ${attempt}: HTTP ${res.status}  ${body.error ?? ''}`);
}

console.log('\nExpected: attempts 1-5 -> 401, attempts 6-8 -> 429 (account locked).');
