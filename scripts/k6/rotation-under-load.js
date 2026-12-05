import { check, sleep } from 'k6';
import http from 'k6/http';

const AUTH_URL = __ENV.AUTH_URL || 'http://localhost:4000';
const EVENTS_URL = __ENV.EVENTS_URL || 'http://localhost:4001';
const DURATION = __ENV.DURATION || '3m';

const credentials = JSON.stringify({
  email: 'load0@test.local',
  password: 'load-test-password-123',
});
const jsonHeaders = { headers: { 'Content-Type': 'application/json' } };

export const options = {
  scenarios: {
    oldToken: {
      executor: 'constant-arrival-rate',
      rate: 200,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 50,
      exec: 'useOldToken',
    },
    freshLogins: {
      executor: 'constant-vus',
      vus: 1,
      duration: DURATION,
      exec: 'loginAndCall',
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
  },
};

export function setup() {
  const res = http.post(`${AUTH_URL}/login`, credentials, jsonHeaders);
  return { accessToken: res.json('accessToken') };
}

export function useOldToken(data) {
  const res = http.get(`${EVENTS_URL}/events`, {
    headers: { Authorization: `Bearer ${data.accessToken}` },
  });
  check(res, { 'old token still verifies': (r) => r.status === 200 });
}

export function loginAndCall() {
  const login = http.post(`${AUTH_URL}/login`, credentials, jsonHeaders);
  const res = http.get(`${EVENTS_URL}/events`, {
    headers: { Authorization: `Bearer ${login.json('accessToken')}` },
  });
  check(res, { 'fresh token verifies': (r) => r.status === 200 });
  sleep(5);
}
