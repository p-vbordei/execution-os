import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';
import { seatRolesSchema, createSeatSchema, updateSeatSchema } from '../src/modules/org/validation';

describe('Empirical Challenger: Milestone 1 Iteration 2 seatRolesSchema Hardening Probes', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Mandatory Invalid Payloads from tests/challenger-m4-it2.test.ts:567-575
  // ===========================================================================
  describe('1. Adversarial & Invalid Payloads Probing', () => {
    const invalidPayloads = [
      '["1","2","3","4","5","6"]',
      '["a","b","c","d","e","f","g"]',
      '{ invalid json',
      '{"title":"hacked"}',
      'null',
      '12345',
      'true',
    ];

    for (const payload of invalidPayloads) {
      it(`seatRolesSchema directly rejects: ${payload}`, () => {
        const result = seatRolesSchema.safeParse(payload);
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
        }
      });

      it(`createSeatSchema rejects: ${payload}`, () => {
        const result = createSeatSchema.safeParse({ roles: payload });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
        }
      });

      it(`updateSeatSchema rejects: ${payload}`, () => {
        const result = updateSeatSchema.safeParse({ roles: payload });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
        }
      });

      it(`HTTP POST /seats rejects: ${payload} with HTTP 400 and /at most 5 core roles/i`, async () => {
        const req = new Request(
          'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Adversarial Test Seat',
              roles: payload,
            }),
          }
        );
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toMatch(/at most 5 core roles/i);
      });
    }
  });

  // ===========================================================================
  // 2. Mandatory Valid Cases Probing
  // ===========================================================================
  describe('2. Valid Payloads Probing', () => {
    it('handles null -> empty array []', () => {
      const res = seatRolesSchema.safeParse(null);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual([]);
      }

      const resSeat = createSeatSchema.safeParse({ roles: null });
      expect(resSeat.success).toBe(true);
      if (resSeat.success) {
        expect(resSeat.data.roles).toEqual([]);
      }
    });

    it('handles "" (empty string) -> empty array []', () => {
      const res = seatRolesSchema.safeParse('');
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual([]);
      }

      const resSeat = createSeatSchema.safeParse({ roles: '' });
      expect(resSeat.success).toBe(true);
      if (resSeat.success) {
        expect(resSeat.data.roles).toEqual([]);
      }
    });

    it('handles ["R1", "R2"] (native array) -> ["R1", "R2"]', () => {
      const res = seatRolesSchema.safeParse(['R1', 'R2']);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual(['R1', 'R2']);
      }

      const resSeat = createSeatSchema.safeParse({ roles: ['R1', 'R2'] });
      expect(resSeat.success).toBe(true);
      if (resSeat.success) {
        expect(resSeat.data.roles).toEqual(['R1', 'R2']);
      }
    });

    it('handles \'["R1", "R2"]\' (double-quoted JSON string array) -> ["R1", "R2"]', () => {
      const res = seatRolesSchema.safeParse('["R1", "R2"]');
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual(['R1', 'R2']);
      }

      const resSeat = createSeatSchema.safeParse({ roles: '["R1", "R2"]' });
      expect(resSeat.success).toBe(true);
      if (resSeat.success) {
        expect(resSeat.data.roles).toEqual(['R1', 'R2']);
      }
    });

    it('handles "[\'R1\', \'R2\']" (single-quoted JSON string array) -> ["R1", "R2"]', () => {
      const res = seatRolesSchema.safeParse("['R1', 'R2']");
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual(['R1', 'R2']);
      }

      const resSeat = createSeatSchema.safeParse({ roles: "['R1', 'R2']" });
      expect(resSeat.success).toBe(true);
      if (resSeat.success) {
        expect(resSeat.data.roles).toEqual(['R1', 'R2']);
      }
    });

    it('HTTP POST /seats cleanly handles all valid payloads with HTTP 201 Created', async () => {
      const testCases = [
        { payload: null, expected: [] },
        { payload: '', expected: [] },
        { payload: ['R1', 'R2'], expected: ['R1', 'R2'] },
        { payload: '["R1", "R2"]', expected: ['R1', 'R2'] },
        { payload: "['R1', 'R2']", expected: ['R1', 'R2'] },
      ];

      for (const tc of testCases) {
        const req = new Request(
          'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Valid Probe Seat',
              roles: tc.payload,
            }),
          }
        );
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        expect(body.seat.roles).toEqual(tc.expected);
      }
    });
  });

  // ===========================================================================
  // 3. HTTP PATCH Edge Cases & Direct Boundary Probes
  // ===========================================================================
  describe('3. HTTP PATCH & Boundary Condition Probing', () => {
    it('HTTP PATCH /seats/:id rejects invalid payloads matching /at most 5 core roles/i', async () => {
      // Create a seat first
      const createReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Base Seat for Patch',
            roles: ['Role A'],
          }),
        }
      );
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const seatId = (await createRes.json() as any).seat.id;

      // Attack PATCH with invalid payloads
      const attackPayloads = [
        '["1","2","3","4","5","6"]',
        '{ invalid json',
        '{"title":"hacked"}',
        '12345',
      ];

      for (const attack of attackPayloads) {
        const patchReq = new Request(
          `http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/${seatId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roles: attack,
            }),
          }
        );
        const patchRes = await app.fetch(patchReq as any, env);
        expect(patchRes.status).toBe(400);
        const body = (await patchRes.json()) as any;
        expect(body.error).toMatch(/at most 5 core roles/i);
      }

      // Valid PATCH succeeds
      const patchValidReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/${seatId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roles: "['Updated Role 1', 'Updated Role 2']",
          }),
        }
      );
      const patchValidRes = await app.fetch(patchValidReq as any, env);
      expect(patchValidRes.status).toBe(200);
      const patchBody = (await patchValidRes.json()) as any;
      expect(patchBody.seat.roles).toEqual(['Updated Role 1', 'Updated Role 2']);
    });

    it('handles native array with 6 roles -> rejects matching /at most 5 core roles/i', () => {
      const sixRoles = ['1', '2', '3', '4', '5', '6'];
      const res = seatRolesSchema.safeParse(sixRoles);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
      }
    });

    it('handles non-array primitives like 12345 (number) -> rejects matching /at most 5 core roles/i', () => {
      const res = seatRolesSchema.safeParse(12345);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
      }
    });

    it('handles non-array primitives like true (boolean) -> rejects matching /at most 5 core roles/i', () => {
      const res = seatRolesSchema.safeParse(true);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
      }
    });

    it('handles plain object {} -> rejects matching /at most 5 core roles/i', () => {
      const res = seatRolesSchema.safeParse({});
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toMatch(/at most 5 core roles/i);
      }
    });

    it('handles prototype pollution attempt without polluting Object.prototype', () => {
      const attackPayload = '[{"__proto__": {"polluted": "yes"}}]';
      const res = seatRolesSchema.safeParse(attackPayload);
      expect(res.success).toBe(true);
      expect((Object.prototype as any).polluted).toBeUndefined();
    });
  });
});
