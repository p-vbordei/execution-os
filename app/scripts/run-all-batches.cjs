/**
 * Comprehensive Verification & Regression Sweep Runner
 * Executes all 58 Vitest test suites in structured batches to avoid
 * CPU/subprocess contention on Puppeteer and Wrangler deploy dry-runs.
 */
const { execSync } = require('node:child_process');
const path = require('node:path');

const BATCHES = [
  {
    name: 'Batch 1: Core Tasks, PMTool, Board, Docs, Chat, Whiteboard, Theme, MCP',
    files: [
      'tests/pmtool.test.ts',
      'tests/kanban-interaction-engine.test.ts',
      'tests/whiteboard-interaction-engine.test.ts',
      'tests/mcp-full-coverage.test.ts',
      'tests/theme-engine.test.ts',
      'tests/stress/theme-engine-stress.test.ts',
      'tests/vision-vto.test.ts',
      'tests/demo-tour.test.ts',
      'tests/ai-agents-first-class-citizens.test.ts',
    ],
  },
  {
    name: 'Batch 2: Feedback & Org Modules',
    files: [
      'tests/feedback-engine.test.ts',
      'tests/feedback-adversarial-challenge.test.ts',
      'tests/org-engine.test.ts',
      'tests/adversarial-org-engine.test.ts',
      'tests/challenger-m4-it2.test.ts',
      'tests/challenger-m4-stress.test.ts',
      'tests/shared-feedback-accessibility.test.ts',
      'tests/e2e/feedback-e2e.test.ts',
      'tests/e2e/org-e2e.test.ts',
    ],
  },
  {
    name: 'Batch 3: Rocks, Scorecards, Meetings, Calendar',
    files: [
      'tests/rocks.test.ts',
      'tests/scorecards.test.ts',
      'tests/meetings.test.ts',
      'tests/calendar-engine.test.ts',
      'tests/calendar-adversarial-challenge.test.ts',
      'tests/e2e/calendar-e2e.test.ts',
      'tests/challenger-m2-providers-ical.test.ts',
      'tests/challenger-m2-it2-verification.test.ts',
      'tests/m2-audit-remediation.test.ts',
      'tests/challenger-m2-empirical-rocks-scorecards.test.ts',
      'tests/challenger-m2-empirical-meetings-calendar.test.ts',
      'tests/challenger-m2-r2-interactive-sync.test.ts',
    ],
  },
  {
    name: 'Batch 4A: M1 Schema Hardening, Auth, Security & Regression Suites',
    files: [
      'tests/schema-m1.test.ts',
      'tests/adversarial-schema-m1.test.ts',
      'tests/adversarial-m1-security-verification.test.ts',
      'tests/challenger-m1-2-api-hardening.test.ts',
      'tests/challenger-m1-auth-adversarial.test.ts',
      'tests/challenger-m1-it2-seat-roles.test.ts',
      'tests/challenger-m1-zod-hardening.test.ts',
      'tests/challenger-m3-2-surveys-linter.test.ts',
      'tests/challenger-m3-it2-remediation-stress.test.ts',
      'tests/challenger-ui-m1-2.test.ts',
      'tests/regression-m1-auth-security.test.ts',
      'tests/regression-m2-storage-concurrency.test.ts',
    ],
  },
  {
    name: 'Batch 4B: M1 Heavy Isolated Suites (Wrangler Dry-Run & Browser Headless)',
    files: [
      'tests/challenger-m1.test.ts',
      'tests/challenger-ui-m1-empirical.test.ts',
    ],
    // Run with singleFork to prevent concurrency contention between wrangler dry-run and puppeteer
    extraFlags: '--pool=forks --poolOptions.forks.singleFork',
  },
  {
    name: 'Batch 5: E2E Regressions, Workflows & Chaos Suites',
    files: [
      'tests/e2e-affine-edgeless.test.ts',
      'tests/e2e-algorithm-verification.test.ts',
      'tests/e2e-auth-roles-lifecycle.test.ts',
      'tests/e2e-chaos-resilience.test.ts',
      'tests/e2e-complete.test.ts',
      'tests/e2e-edge-cache-durability.test.ts',
      'tests/e2e-pentest-fuzzing.test.ts',
      'tests/e2e-regressions-m1-m5.test.ts',
      'tests/e2e-universal-flows.test.ts',
      'tests/e2e-user-flow-integrity.test.ts',
      'tests/e2e-whiteboard-interactions-delight.test.ts',
      'tests/e2e/cross-engine-e2e.test.ts',
      'tests/e2e/tier5-cross-engine-adversarial-1.test.ts',
      'tests/e2e/tier5-cross-engine-adversarial-2.test.ts',
    ],
  },
];

const appDir = path.resolve(__dirname, '..');

console.log('='.repeat(80));
console.log('PMTool Full Test Suite Execution Across All Batches');
console.log('='.repeat(80));

const results = [];
let grandTotalFiles = 0;
let grandTotalTests = 0;
let grandTotalFailedFiles = 0;
let grandTotalFailedTests = 0;
const overallStartTime = Date.now();

for (let i = 0; i < BATCHES.length; i++) {
  const batch = BATCHES[i];
  console.log(`\n[${i + 1}/${BATCHES.length}] Running: ${batch.name} (${batch.files.length} files)...`);

  const filesArg = batch.files.join(' ');
  const flags = batch.extraFlags ? ` ${batch.extraFlags}` : '';
  const cmd = `npx vitest run ${filesArg}${flags}`;

  const startTime = Date.now();
  let stdout = '';
  let exitCode = 0;

  try {
    stdout = execSync(cmd, {
      cwd: appDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 20 * 1024 * 1024,
      env: { ...process.env, CI: '1' },
    });
  } catch (err) {
    exitCode = err.status || 1;
    stdout = (err.stdout || '') + '\n' + (err.stderr || '');
  }

  const durationMs = Date.now() - startTime;

  // Strip ANSI color codes
  const cleanStdout = stdout.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '');

  // Parse vitest output
  // Test Files  9 passed (9)
  // Tests       134 passed (134)
  const testFilesMatch = cleanStdout.match(/Test Files\s+([0-9]+)\s+passed\s+\(([0-9]+)\)/i);
  const testsMatch = cleanStdout.match(/Tests\s+([0-9]+)\s+passed\s+\(([0-9]+)\)/i);
  const failedFilesMatch = cleanStdout.match(/Test Files\s+([0-9]+)\s+failed/i);
  const failedTestsMatch = cleanStdout.match(/Tests\s+([0-9]+)\s+failed/i);

  const filesPassed = testFilesMatch ? parseInt(testFilesMatch[1], 10) : 0;
  const filesTotal = testFilesMatch ? parseInt(testFilesMatch[2], 10) : batch.files.length;
  const testsPassed = testsMatch ? parseInt(testsMatch[1], 10) : 0;
  const testsTotal = testsMatch ? parseInt(testsMatch[2], 10) : 0;
  const filesFailed = failedFilesMatch ? parseInt(failedFilesMatch[1], 10) : 0;
  const testsFailed = failedTestsMatch ? parseInt(failedTestsMatch[1], 10) : 0;

  const pass = exitCode === 0 && filesFailed === 0 && testsFailed === 0 && filesPassed === batch.files.length;

  results.push({
    batch: batch.name,
    filesExpected: batch.files.length,
    filesPassed,
    filesFailed,
    testsPassed,
    testsFailed,
    durationMs,
    exitCode,
    pass,
  });

  grandTotalFiles += filesPassed;
  grandTotalTests += testsPassed;
  grandTotalFailedFiles += filesFailed;
  grandTotalFailedTests += testsFailed;

  if (pass) {
    console.log(`  PASSED: ${filesPassed}/${batch.files.length} files, ${testsPassed} assertions (${(durationMs / 1000).toFixed(2)}s)`);
  } else {
    console.error(`  FAILED: exitCode=${exitCode}, filesFailed=${filesFailed}, testsFailed=${testsFailed}`);
    console.error(stdout.slice(-1000));
  }
}

const grandDurationMs = Date.now() - overallStartTime;

console.log('\n' + '='.repeat(80));
console.log('SUMMARY TABLE');
console.log('='.repeat(80));
console.log('| Batch | Files Passed | Assertions Passed | Duration | Status |');
console.log('|---|---|---|---|---|');
for (const r of results) {
  console.log(`| ${r.batch} | ${r.filesPassed}/${r.filesExpected} | ${r.testsPassed} | ${(r.durationMs / 1000).toFixed(2)}s | ${r.pass ? 'PASS' : 'FAIL'} |`);
}
console.log('|---|---|---|---|---|');
console.log(`| **TOTAL** | **${grandTotalFiles}/58** | **${grandTotalTests}** | **${(grandDurationMs / 1000).toFixed(2)}s** | **${grandTotalFailedFiles === 0 && grandTotalFailedTests === 0 ? 'ALL PASS' : 'FAILURES DETECTED'}** |`);

if (grandTotalFailedFiles > 0 || grandTotalFailedTests > 0 || grandTotalFiles !== 58) {
  process.exit(1);
} else {
  console.log('\nAll test batches passed with 100% success!');
  process.exit(0);
}
