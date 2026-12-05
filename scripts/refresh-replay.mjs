// Usage: node scripts/refresh-replay.mjs <email> <password>   (account without 2FA)
const AUTH_URL = process.env.AUTH_URL ?? 'http://localhost:4000';
const ORIGIN = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
const [email, password] = process.argv.slice(2);

if (!email || !password) {
  console.error('Usage: node scripts/refresh-replay.mjs <email> <password>');
  process.exit(1);
}

function readRefreshCookie(res) {
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('refresh_token='));
  return cookie?.split(';')[0].slice('refresh_token='.length) ?? '';
}

async function refresh(refreshToken) {
  const res = await fetch(`${AUTH_URL}/token/refresh`, {
    method: 'POST',
    headers: { Cookie: `refresh_token=${refreshToken}`, Origin: ORIGIN },
  });
  return { status: res.status, next: readRefreshCookie(res) };
}

const login = await fetch(`${AUTH_URL}/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const stolenToken = readRefreshCookie(login);
console.log(`1. User logs in                          -> HTTP ${login.status}`);

const userRefresh = await refresh(stolenToken);
console.log(`2. User refreshes (token rotated)        -> HTTP ${userRefresh.status}`);

const attacker = await refresh(stolenToken);
console.log(`3. Attacker replays the old token        -> HTTP ${attacker.status}`);

const userAgain = await refresh(userRefresh.next);
console.log(`4. User refreshes with their new token   -> HTTP ${userAgain.status}`);

const passed = userRefresh.status === 200 && attacker.status === 401 && userAgain.status === 401;
console.log(passed ? '\nPASS: the whole session was revoked.' : '\nFAIL');
process.exit(passed ? 0 : 1);
