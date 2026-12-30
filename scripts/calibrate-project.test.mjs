import test from 'node:test';
import assert from 'node:assert/strict';
import {
  businessDaysBetween,
  percentile,
  computeWaveLoad,
  computeFlowMetrics,
  formatReport,
  extractPrReadyAt,
  isoWeekKey,
  parseArgs,
  PROJECT_QUERY,
} from './calibrate-project.mjs';

test('businessDaysBetween counts Mon-Fri 09:00-17:00 in target timezone and skips weekends + reversed spans', () => {
  // Friday 15:00 AEDT (UTC+11) = 2027-01-08T04:00:00Z -> Monday 11:00 AEDT = 2027-01-11T00:00:00Z => 2h Fri + 2h Mon = 4h = 0.5 business days
  const days = businessDaysBetween('2027-01-08T04:00:00Z', '2027-01-11T00:00:00Z', 'Australia/Melbourne');
  assert.ok(Math.abs(days - 0.5) < 0.01, `expected ~0.5 business days, got ${days}`);

  // Full single business day in UTC: Mon 09:00 UTC -> Mon 17:00 UTC = 1.0
  const oneDay = businessDaysBetween('2027-01-04T09:00:00Z', '2027-01-04T17:00:00Z', 'UTC');
  assert.ok(Math.abs(oneDay - 1.0) < 0.01, `expected ~1.0 business day, got ${oneDay}`);

  // Reversed timestamps clamp to 0
  assert.equal(businessDaysBetween('2027-01-11T00:00:00Z', '2027-01-08T04:00:00Z', 'UTC'), 0);
});

test('percentile handles empty arrays and computes P50 / P85 accurately', () => {
  assert.equal(percentile([], 50), null);
  assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
  assert.ok(Math.abs(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 85) - 8.65) < 0.2);
});

test('computeWaveLoad ignores unscheduled epics/notes, flags missing Est. Hours, and flags Stream x Wave cells over cap', () => {
  const items = [
    { number: 1, title: 'Phase 1 Epic', wave: null, stream: 'Spec & Decisions', estHours: null, status: 'Spec Review' },
    { number: 10, title: 'T1', wave: 'W1 · Prep', stream: 'Backend & DB', estHours: 12, status: 'Ready' },
    { number: 11, title: 'T1b', wave: 'W1 · Prep', stream: 'Backend & DB', estHours: 8, status: 'Ready' },
    { number: 20, title: 'D1', wave: 'W1 · Prep', stream: 'UX & Frontend', estHours: null, status: 'Spec Review' },
  ];
  const load = computeWaveLoad(items, 18);
  assert.equal(load.byWave['W1 · Prep'], 20);
  assert.equal(load.byStreamWave['W1 · Prep']['Backend & DB'], 20);
  assert.equal(load.overCapCells.length, 1);
  assert.deepEqual(load.overCapCells[0], { wave: 'W1 · Prep', stream: 'Backend & DB', hours: 20, cap: 18 });
  assert.equal(load.missingEst.length, 1);
  assert.equal(load.missingEst[0].number, 20);
});

test('computeFlowMetrics handles 0 closed items without NaN or throw', () => {
  const items = [
    { number: 10, title: 'T1', wave: 'W1 · Prep', stream: 'Backend & DB', estHours: 12, status: 'In Progress', closedAt: null, statusEvents: [] },
    { number: 20, title: 'D1', wave: 'W1 · Prep', stream: 'UX & Frontend', estHours: 4, status: 'Spec Review', closedAt: null, statusEvents: [] },
  ];
  const metrics = computeFlowMetrics(items, { engineers: 2, plannedWaves: 5, seed: 42, tz: 'UTC' });
  assert.equal(metrics.closedCount, 0);
  assert.equal(metrics.throughput.medianHoursPerEngWeek, null);
  assert.equal(metrics.cycleDays.p50, null);
  assert.equal(metrics.forecast.p50Waves, null);
  assert.equal(metrics.forecast.remainingHours, 16);
  assert.equal(metrics.calibrationReady, false);

  const load = computeWaveLoad(items, 18);
  const report = formatReport(load, metrics, { owner: 'acme', project: 2, engineers: 2 });
  assert.match(report, /No closed scheduled tasks yet/i);
  assert.match(report, /Numeric calibration: LOCKED/);
  assert.ok(!report.includes('NaN') && !report.includes('Infinity'));
});

test('computeFlowMetrics falls back to PR commit and ready timestamps when Status transitions were skipped', () => {
  const items = [
    {
      number: 10,
      title: 'T1',
      wave: 'W1 · Prep',
      stream: 'Backend & DB',
      estHours: 8,
      status: 'Done',
      createdAt: '2027-01-04T09:00:00Z', // Mon Jan 4 09:00 UTC
      closedAt: '2027-01-06T17:00:00Z',  // Wed Jan 6 17:00 UTC
      statusEvents: [], // skipped In Progress & In Review drags
      firstCommitAt: '2027-01-04T09:00:00Z', // Mon 09:00 UTC
      prReadyAt: '2027-01-05T17:00:00Z',     // Tue 17:00 UTC
    },
  ];
  const metrics = computeFlowMetrics(items, { engineers: 1, plannedWaves: 1, seed: 7, tz: 'UTC' });
  assert.equal(metrics.closedCount, 1);
  // Active cycle: Mon 09:00 -> Wed 17:00 = 3.0 business days
  assert.ok(Math.abs(metrics.cycleDays.p50 - 3.0) < 0.05, `expected ~3.0 cycle days, got ${metrics.cycleDays.p50}`);
  // Review wait: Tue 17:00 -> Wed 17:00 = 1.0 business day
  assert.ok(Math.abs(metrics.reviewWaitDays.p50 - 1.0) < 0.05, `expected ~1.0 review wait days, got ${metrics.reviewWaitDays.p50}`);
});

test('computeFlowMetrics locks numeric calibration below 30 tasks or 6 Wave weeks, and unlocks + runs P50/P85 forecast once met', () => {
  const makeClosed = (count, weeks) =>
    Array.from({ length: count }, (_, i) => {
      const w = i % weeks;
      const day = 4 + w * 7;
      const start = new Date(Date.UTC(2027, 0, day, 9, 0, 0));
      const end = new Date(start.getTime() + 2 * 24 * 3600 * 1000);
      return {
        number: 100 + i,
        title: `Task ${i}`,
        wave: `W${w + 1}`,
        stream: 'Backend & DB',
        estHours: 4,
        status: 'Done',
        createdAt: start.toISOString(),
        closedAt: end.toISOString(),
        statusEvents: [
          { status: 'Spec Review', createdAt: start.toISOString() },
          { status: 'Ready', createdAt: new Date(start.getTime() + 12 * 3600 * 1000).toISOString() },
          { status: 'In Progress', createdAt: new Date(start.getTime() + 12 * 3600 * 1000).toISOString() },
          { status: 'In Review', createdAt: new Date(start.getTime() + 36 * 3600 * 1000).toISOString() },
          { status: 'Done', createdAt: end.toISOString() },
        ],
      };
    });

  // Dataset A: 15 closed tasks across 5 weeks -> locked, but forecast works (>= 4 weeks)
  const smallItems = [
    ...makeClosed(15, 5),
    { number: 999, title: 'Remaining', wave: 'W6', stream: 'Backend & DB', estHours: 24, status: 'Ready', closedAt: null, statusEvents: [] },
  ];
  const mSmall = computeFlowMetrics(smallItems, { engineers: 2, lockedEstHours: 70, plannedWaves: 5, seed: 42, tz: 'UTC' });
  assert.equal(mSmall.calibrationReady, false);
  assert.ok(mSmall.forecast.p50Waves !== null && mSmall.forecast.p85Waves !== null);
  assert.ok(mSmall.forecast.p50Waves <= mSmall.forecast.p85Waves);
  assert.match(formatReport(computeWaveLoad(smallItems, 18), mSmall, { owner: 'acme', project: 1, engineers: 2 }), /Numeric calibration: LOCKED/);

  // Dataset B: 30 closed tasks across 6 weeks + 36h remaining -> unlocked!
  const bigItems = [
    ...makeClosed(30, 6),
    { number: 1000, title: 'Rem1', wave: 'W7', stream: 'Backend & DB', estHours: 16, status: 'Ready', closedAt: null, statusEvents: [] },
    { number: 1001, title: 'Rem2', wave: 'W7', stream: 'UX & Frontend', estHours: 12, status: 'Ready', closedAt: null, statusEvents: [] },
    { number: 1002, title: 'Rem3', wave: 'W8', stream: 'UX & Frontend', estHours: 8, status: 'Ready', closedAt: null, statusEvents: [] },
  ];
  const mBig = computeFlowMetrics(bigItems, { engineers: 2, lockedEstHours: 120, plannedWaves: 6, seed: 42, tz: 'UTC' });
  assert.equal(mBig.calibrationReady, true);
  assert.equal(mBig.closedCount, 30);
  assert.equal(mBig.waveWeeks, 6);
  // Total Est. Hours = 30*4 + 36 = 156; locked = 120 => scopeCreepFactor = 1.3
  assert.ok(Math.abs(mBig.referenceClass.scopeCreepFactor - 1.3) < 0.01);
  assert.ok(mBig.forecast.p50Waves !== null && mBig.forecast.p50Waves <= mBig.forecast.p85Waves);
  assert.match(formatReport(computeWaveLoad(bigItems, 18), mBig, { owner: 'acme', project: 1, engineers: 2 }), /Numeric calibration: READY/);
});

test('extractPrReadyAt ignores draft PR createdAt and uses ReadyForReviewEvent', () => {
  // Draft PR still draft -> null (not createdAt)
  assert.equal(extractPrReadyAt([{ isDraft: true, createdAt: '2026-12-21T00:00:00Z', readyAt: null }]), null);
  // Draft PR later marked ready -> uses readyAt, not Dec 21 createdAt
  assert.equal(
    extractPrReadyAt([{ isDraft: false, createdAt: '2026-12-21T00:00:00Z', readyAt: '2027-01-06T01:00:00Z' }]),
    '2027-01-06T01:00:00Z',
  );
  // Non-draft PR opened directly -> uses createdAt
  assert.equal(
    extractPrReadyAt([{ isDraft: false, createdAt: '2027-01-05T02:00:00Z', readyAt: null }]),
    '2027-01-05T02:00:00Z',
  );
});

test('isoWeekKey buckets local Monday morning closures into the same ISO week across UTC midnight boundary', () => {
  // Mon 2027-01-04 09:00 AEDT = 2027-01-03T22:00:00Z (Sunday UTC) vs Mon 2027-01-04 16:00 AEDT = 2027-01-04T05:00:00Z
  assert.equal(isoWeekKey('2027-01-03T22:00:00Z', 'Australia/Melbourne'), '2027-W01');
  assert.equal(isoWeekKey('2027-01-04T05:00:00Z', 'Australia/Melbourne'), '2027-W01');
});

test('computeFlowMetrics counts elapsed calendar weeks across stall gaps and excludes unestimated closed tasks from hours throughput', () => {
  const items = [
    { number: 1, title: 'T1', wave: 'W1', stream: 'Backend & DB', estHours: 8, status: 'Done', closedAt: '2027-01-05T12:00:00Z', statusEvents: [{ status: 'Done', createdAt: '2027-01-05T12:00:00Z' }] },
    // 8-week stall gap, then closes in early March (week 10)
    { number: 2, title: 'T2', wave: 'W2', stream: 'Backend & DB', estHours: 8, status: 'Done', closedAt: '2027-03-09T12:00:00Z', statusEvents: [{ status: 'Done', createdAt: '2027-03-09T12:00:00Z' }] },
  ];
  const m = computeFlowMetrics(items, { engineers: 1, plannedWaves: 2, seed: 1, tz: 'UTC' });
  // Jan 5 (2027-W01) -> Mar 9 (2027-W10) = 10 elapsed calendar weeks => waveScheduleFactor = 5.0
  assert.equal(m.waveWeeks, 10);
  assert.equal(m.referenceClass.waveScheduleFactor, 5.0);

  // Closed task with missing estHours should not inject a fake 0h week into hoursPerEngWeek
  const unest = [
    { number: 3, title: 'NoEst', wave: 'W1', stream: 'Backend & DB', estHours: null, status: 'Done', closedAt: '2027-01-05T12:00:00Z', statusEvents: [{ status: 'Done', createdAt: '2027-01-05T12:00:00Z' }] },
  ];
  const mUnest = computeFlowMetrics(unest, { engineers: 1, plannedWaves: 1, seed: 1, tz: 'UTC' });
  assert.equal(mUnest.throughput.medianHoursPerEngWeek, null);
  assert.equal(mUnest.throughput.medianTasksPerEngWeek, 1);
});

test('computeFlowMetrics omits reviewWaitDays when neither In Review/In Dev nor PR ready timestamp exists', () => {
  const items = [
    { number: 30, title: 'Sign-off checklist', wave: 'W1', stream: 'Spec & Decisions', estHours: 4, status: 'Done', closedAt: '2027-01-06T12:00:00Z', statusEvents: [] },
  ];
  const m = computeFlowMetrics(items, { engineers: 1, plannedWaves: 1, tz: 'UTC' });
  assert.equal(m.reviewWaitDays.p50, null);
  assert.equal(m.reviewWaitDays.p85, null);
});

test('computeFlowMetrics uses latest Done timestamp on re-opened tasks and excludes NOT_PLANNED closures', () => {
  const items = [
    {
      number: 10,
      title: 'Reopened task',
      wave: 'W1',
      stream: 'Backend & DB',
      estHours: 4,
      status: 'Done',
      stateReason: 'COMPLETED',
      closedAt: '2027-01-19T12:00:00Z',
      statusEvents: [
        { status: 'In Progress', createdAt: '2027-01-04T09:00:00Z' },
        { status: 'Done', createdAt: '2027-01-05T17:00:00Z' },       // premature Done (W01)
        { status: 'In Progress', createdAt: '2027-01-12T09:00:00Z' }, // reopened
        { status: 'Done', createdAt: '2027-01-19T12:00:00Z' },       // real final Done (W03)
      ],
    },
    {
      number: 11,
      title: 'Cancelled task',
      wave: 'W1',
      stream: 'Backend & DB',
      estHours: 8,
      status: 'Spec Review',
      stateReason: 'NOT_PLANNED',
      closedAt: '2027-01-06T12:00:00Z',
      statusEvents: [],
    },
  ];
  const m = computeFlowMetrics(items, { engineers: 1, plannedWaves: 1, tz: 'UTC' });
  assert.equal(m.closedCount, 1);
  // Real cycle time spans Jan 4 -> Jan 19 (~11+ business days), not Jan 4 -> Jan 5 (~2d)
  assert.ok(m.cycleDays.p50 > 5, `expected reopened cycle > 5d, got ${m.cycleDays.p50}`);
});

test('PROJECT_QUERY supports both User and Organization owners and requests required flow fields', () => {
  assert.match(PROJECT_QUERY, /repositoryOwner\(login:\s*\$owner\)/);
  assert.match(PROJECT_QUERY, /\.\.\.\s*on Organization/);
  assert.match(PROJECT_QUERY, /\.\.\.\s*on User/);
  assert.match(PROJECT_QUERY, /fieldValues\(first:\s*50\)/);
  assert.match(PROJECT_QUERY, /stateReason/);
  assert.match(PROJECT_QUERY, /isDraft/);
  assert.match(PROJECT_QUERY, /READY_FOR_REVIEW_EVENT/);
});

test('computeFlowMetrics recognizes both In Review and legacy In Dev status events for reviewWaitDays', () => {
  const mk = (statusName) => ({
    number: 50,
    title: 'Review stage',
    wave: 'W1',
    stream: 'Backend & DB',
    estHours: 4,
    status: 'Done',
    closedAt: '2027-01-06T17:00:00Z', // Wed 17:00 UTC
    statusEvents: [
      { status: 'In Progress', createdAt: '2027-01-05T09:00:00Z' }, // Tue 09:00 UTC
      { status: statusName, createdAt: '2027-01-05T17:00:00Z' },    // Tue 17:00 UTC
      { status: 'Done', createdAt: '2027-01-06T17:00:00Z' },        // Wed 17:00 UTC = 1.0 business day wait
    ],
  });
  for (const name of ['In Review', 'In Dev']) {
    const m = computeFlowMetrics([mk(name)], { engineers: 1, plannedWaves: 1, tz: 'UTC' });
    assert.ok(Math.abs(m.reviewWaitDays.p50 - 1.0) < 0.05, `${name}: expected ~1.0d, got ${m.reviewWaitDays.p50}`);
  }
});

test('parseArgs parses owner, project, engineers, stream-cap, and tz flags cleanly', () => {
  const opts = parseArgs([
    '--owner', 'thomas-whitley',
    '--project', '1',
    '--engineers', '2',
    '--locked-hours', '80',
    '--planned-waves', '4',
    '--stream-cap', '16',
    '--tz', 'UTC',
  ]);
  assert.deepEqual(opts, {
    owner: 'thomas-whitley',
    project: 1,
    engineers: 2,
    lockedEstHours: 80,
    plannedWaves: 4,
    streamCap: 16,
    tz: 'UTC',
  });
});
