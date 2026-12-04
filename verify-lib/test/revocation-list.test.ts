import { describe, expect, it } from 'vitest';

import { RevocationList } from '../src/revocation-list.js';

describe('RevocationList', () => {
  it('rejects revoked sessions', () => {
    const list = new RevocationList();
    list.apply({ now: new Date().toISOString(), sessions: ['s1'], users: [] });

    expect(list.isRevoked('s1', 'u1', 1)).toBe(true);
    expect(list.isRevoked('s2', 'u1', 1)).toBe(false);
  });

  it('rejects tokens older than the minimum version after a role change', () => {
    const list = new RevocationList();
    list.apply({
      now: new Date().toISOString(),
      sessions: [],
      users: [{ userId: 'u1', minVersion: 3 }],
    });

    expect(list.isRevoked('s1', 'u1', 2)).toBe(true);
    expect(list.isRevoked('s1', 'u1', 3)).toBe(false);
  });

  it('never lowers a minimum version', () => {
    const list = new RevocationList();
    const now = new Date().toISOString();
    list.apply({ now, sessions: [], users: [{ userId: 'u1', minVersion: 3 }] });
    list.apply({ now, sessions: [], users: [{ userId: 'u1', minVersion: 2 }] });

    expect(list.isRevoked('s1', 'u1', 2)).toBe(true);
  });

  it('is stale until the first update and after missed updates', () => {
    const list = new RevocationList();
    expect(list.isStale(45_000)).toBe(true);

    list.apply({ now: new Date().toISOString(), sessions: [], users: [] }, 1_000);
    expect(list.isStale(45_000, 2_000)).toBe(false);
    expect(list.isStale(45_000, 50_000)).toBe(true);
  });

  it('prunes old session entries', () => {
    const list = new RevocationList();
    list.apply({ now: new Date().toISOString(), sessions: ['s1'], users: [] }, 0);

    list.prune(10_000, 20_000);
    expect(list.isRevoked('s1', 'u1', 1)).toBe(false);
  });
});
