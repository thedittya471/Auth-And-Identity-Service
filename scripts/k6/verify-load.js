import { check } from 'k6';
import http from 'k6/http';

const AUTH_URL = __ENV.AUTH_URL || 'http://localhost:4000';
const EVENTS_URL = __ENV.EVENTS_URL || 'http://localhost:4001';

export const options = {
  scenarios: {
    verify: {
      executor: 'constant-arrival-rate',
      rate: 2000, // 2,000 requests...
      timeUnit: '1s', // ...per second, each one verifies a JWT locally
      duration: '1m',
      preAllocatedVUs: 200,
      maxVUs: 600,
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
  },
};

export function setup() {
  const res = http.post(
    `${AUTH_URL}/login`,
    JSON.stringify({ email: 'load0@test.local', password: 'load-test-password-123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  return { accessToken: res.json('accessToken') };
}

export default function (data) {
  const res = http.get(`${EVENTS_URL}/events`, {
    headers: { Authorization: `Bearer ${data.accessToken}` },
  });

  check(res, { verified: (r) => r.status === 200 });
}
