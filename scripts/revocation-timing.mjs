// Usage: node scripts/revocation-timing.mjs <admin-email> <admin-password> <target-email> <target-password>
// The target must currently be an admin. Neither account may have 2FA on.
const AUTH_URL = process.env.AUTH_URL ?? 'http://localhost:4000';
const ADMIN_SERVICE_URL = process.env.ADMIN_SERVICE_URL ?? 'http://localhost:4002';
const [adminEmail, adminPassword, targetEmail, targetPassword] = process.argv.slice(2);

if (!targetPassword) {
  console.error(
    'Usage: node scripts/revocation-timing.mjs <admin-email> <admin-password> <target-email> <target-password>',
  );
  process.exit(1);
}

async function login(email, password) {
  const res = await fetch(`${AUTH_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login failed for ${email}: ${res.status}`);
  return (await res.json()).accessToken;
}

const adminToken = await login(adminEmail, adminPassword);
const targetToken = await login(targetEmail, targetPassword);

const users = await fetch(`${AUTH_URL}/admin/users`, {
  headers: { Authorization: `Bearer ${adminToken}` },
}).then((res) => res.json());
const target = users.users.find((u) => u.email === targetEmail.toLowerCase());

const before = await fetch(`${ADMIN_SERVICE_URL}/admin/stats`, {
  headers: { Authorization: `Bearer ${targetToken}` },
});
console.log(`Target calls demo-admin before removal -> HTTP ${before.status}`);

await fetch(`${AUTH_URL}/admin/users/${target.id}/roles`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ roles: ['member'] }),
});
const removedAt = Date.now();
console.log('Admin role removed. Polling demo-admin every second...');

while (true) {
  const res = await fetch(`${ADMIN_SERVICE_URL}/admin/stats`, {
    headers: { Authorization: `Bearer ${targetToken}` },
  });
  const seconds = ((Date.now() - removedAt) / 1000).toFixed(1);

  if (res.status !== 200) {
    console.log(`Access lost after ${seconds}s (HTTP ${res.status}).`);
    console.log(Number(seconds) < 60 ? 'PASS: under 1 minute.' : 'FAIL: over 1 minute.');
    process.exit(Number(seconds) < 60 ? 0 : 1);
  }

  await new Promise((resolve) => setTimeout(resolve, 1000));
}
