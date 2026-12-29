// @ts-nocheck
import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Milestone 1: D1 Schema & Wrangler Verification', () => {
  const schemaPath = path.resolve(__dirname, '../schema.sql');
  const wranglerPath = path.resolve(__dirname, '../wrangler.jsonc');

  it('validates schema.sql exists and parses cleanly in SQLite', () => {
    expect(fs.existsSync(schemaPath)).toBe(true);
    const result = () => execSync(`sqlite3 :memory: < "${schemaPath}"`, { stdio: 'pipe' });
    expect(result).not.toThrow();
  });

  it('verifies all 14 engine tables exist with correct schema', () => {
    const tempDb = path.resolve(__dirname, `../temp_test_${Date.now()}.db`);
    try {
      execSync(`sqlite3 "${tempDb}" < "${schemaPath}"`, { stdio: 'pipe' });

      const getTables = () => {
        return execSync(`sqlite3 "${tempDb}" ".tables"`, { stdio: 'pipe' })
          .toString()
          .trim()
          .split(/\s+/)
          .filter(Boolean);
      };

      const tables = getTables();
      const expectedTables = [
        'calendar_connections',
        'calendars',
        'calendar_events',
        'meeting_action_items',
        'webhook_subscriptions',
        'people_analyzer_evaluations',
        'people_analyzer_bars',
        'people_analyzer_strikes',
        'one_on_one_notes',
        'surveys',
        'survey_responses',
        'org_charts',
        'org_seats',
        'org_chart_shares'
      ];

      for (const t of expectedTables) {
        expect(tables).toContain(t);
      }
    } finally {
      if (fs.existsSync(tempDb)) {
        fs.unlinkSync(tempDb);
      }
    }
  });

  it('strictly enforces k-anonymity: survey_responses has NO user identity column', () => {
    const tempDb = path.resolve(__dirname, `../temp_test_anon_${Date.now()}.db`);
    try {
      execSync(`sqlite3 "${tempDb}" < "${schemaPath}"`, { stdio: 'pipe' });

      const cols = execSync(`sqlite3 "${tempDb}" "PRAGMA table_info(survey_responses);"`, { stdio: 'pipe' })
        .toString()
        .trim()
        .split('\n')
        .map((line: string) => line.split('|')[1]);

      expect(cols).toContain('id');
      expect(cols).toContain('survey_id');
      expect(cols).toContain('answers');
      expect(cols).toContain('submitted_at');

      // Strict privacy assertions
      expect(cols).not.toContain('user_id');
      expect(cols).not.toContain('userId');
      expect(cols).not.toContain('email');
      expect(cols).not.toContain('respondent_id');
    } finally {
      if (fs.existsSync(tempDb)) {
        fs.unlinkSync(tempDb);
      }
    }
  });

  it('verifies wrangler.jsonc contains CompiledWasm rule for **/*.wasm', () => {
    expect(fs.existsSync(wranglerPath)).toBe(true);
    const content = fs.readFileSync(wranglerPath, 'utf8');

    // Strip comments preserving string literals
    let inString = false;
    let inSingleComment = false;
    let inMultiComment = false;
    let out = '';
    for (let i = 0; i < content.length; i++) {
      const ch = content[i];
      const next = content[i + 1];
      if (inString) {
        out += ch;
        if (ch === '\\') {
          out += content[++i];
        } else if (ch === '"') {
          inString = false;
        }
      } else if (inSingleComment) {
        if (ch === '\n') {
          inSingleComment = false;
          out += ch;
        }
      } else if (inMultiComment) {
        if (ch === '*' && next === '/') {
          inMultiComment = false;
          i++;
        }
      } else {
        if (ch === '"') {
          inString = true;
          out += ch;
        } else if (ch === '/' && next === '/') {
          inSingleComment = true;
          i++;
        } else if (ch === '/' && next === '*') {
          inMultiComment = true;
          i++;
        } else {
          out += ch;
        }
      }
    }

    const config = JSON.parse(out);
    expect(Array.isArray(config.rules)).toBe(true);
    const wasmRule = config.rules.find((r: any) => r.type === 'CompiledWasm');
    expect(wasmRule).toBeDefined();
    expect(wasmRule.globs).toContain('**/*.wasm');
    expect(wasmRule.fallthrough).toBe(false);
  });
});
