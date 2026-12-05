import { check } from 'k6';
import http from 'k6/http';

const AUTH_URL = __ENV.AUTH_URL || 'http://localhost:4000';
const USERS = Number(__ENV.USERS || 50);

export const options = {
  scenarios: {
    logins: {
      executor: 'constant-arrival-rate',
      rate: 300, // 300 logins...
      timeUnit: '1m', // ...per minute
      duration: '2m',
      preAllocatedVUs: 20,
      maxVUs: 60,
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<1000'],
  },
};

export default function () {
  const n = Math.floor(Math.random() * USERS);

  const res = http.post(
    `${AUTH_URL}/login`,
    JSON.stringify({ email: `load${n}@test.local`, password: 'load-test-password-123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(res, { 'login succeeded': (r) => r.status === 200 });
}
