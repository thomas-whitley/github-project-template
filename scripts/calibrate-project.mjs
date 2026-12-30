#!/usr/bin/env node
// Standalone local `gh` flow & estimation calibration script for GitHub Projects v2.
// Read-only: zero extra PAT secrets, works on both user-owned and org-owned projects,
// and stays accurate under parallel git worktrees (WIP > 1).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WORK_START_MIN = 9 * 60;  // 09:00 local
const WORK_END_MIN = 17 * 60;   // 17:00 local
const WORK_DAY_MIN = WORK_END_MIN - WORK_START_MIN; // 480 min = 8h = 1.0 business day

export const DEFAULT_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function localParts(ms, tz) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const hour = Number(map.hour) % 24;
  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    weekday: map.weekday,
    minuteOfDay: hour * 60 + Number(map.minute),
  };
}

/**
 * Business days (Mon–Fri 09:00–17:00, 8h = 1.0d) between two ISO timestamps in `tz`.
 * Clamps reversed or invalid ranges to 0.
 */
export function businessDaysBetween(startIso, endIso, tz = DEFAULT_TZ) {
  if (!startIso || !endIso) return 0;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;

  // Step in 15-minute slices (fast for any realistic ticket span, DST-safe via Intl)
  const STEP_MIN = 15;
  const STEP_MS = STEP_MIN * 60 * 1000;
  let totalMin = 0;
  for (let t = startMs; t < endMs; t += STEP_MS) {
    const sliceEnd = Math.min(t + STEP_MS, endMs);
    const sliceMin = (sliceEnd - t) / 60000;
    const mid = t + (sliceEnd - t) / 2;
    const p = localParts(mid, tz);
    if (p.weekday === 'Sat' || p.weekday === 'Sun') continue;
    if (p.minuteOfDay >= WORK_START_MIN && p.minuteOfDay < WORK_END_MIN) {
      totalMin += sliceMin;
    }
  }
  return totalMin / WORK_DAY_MIN;
}

export function percentile(values, p) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  if (nums.length === 1) return nums[0];
  const idx = (p / 100) * (nums.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return nums[lo];
  return nums[lo] + (nums[hi] - nums[lo]) * (idx - lo);
}

/**
 * Computes Wave and Stream x Wave Est. Hours load across scheduled leaf tasks (has:wave).
 * Ignores items without a Wave (parent epics, notes, gated future phases) to prevent double-counting.
 */
export function computeWaveLoad(items, streamCap = 18) {
  const byWave = {};
  const byStreamWave = {};
  const missingEst = [];

  for (const item of items) {
    if (!item.wave) continue;
    const wave = item.wave;
    const stream = item.stream || 'Unassigned';
    if (!byWave[wave]) byWave[wave] = 0;
    if (!byStreamWave[wave]) byStreamWave[wave] = {};
    if (!byStreamWave[wave][stream]) byStreamWave[wave][stream] = 0;

    if (typeof item.estHours === 'number' && Number.isFinite(item.estHours) && item.estHours > 0) {
      byWave[wave] += item.estHours;
      byStreamWave[wave][stream] += item.estHours;
    } else {
      missingEst.push({ number: item.number, title: item.title, wave });
    }
  }

  const overCapCells = [];
  for (const [wave, streams] of Object.entries(byStreamWave)) {
    for (const [stream, hours] of Object.entries(streams)) {
      if (hours > streamCap) overCapCells.push({ wave, stream, hours, cap: streamCap });
    }
  }

  return { byWave, byStreamWave, overCapCells, missingEst };
}

function isoWeekFromYmd(year, month, day) {
  const utc = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function isoWeekKey(iso, tz = DEFAULT_TZ) {
  const ms = Date.parse(iso);
  const p = localParts(ms, tz);
  const [y, m, d] = p.dateKey.split('-').map(Number);
  return isoWeekFromYmd(y, m, d);
}

function enumerateIsoWeeks(minMs, maxMs, tz = DEFAULT_TZ) {
  const keys = [];
  const seen = new Set();
  const DAY_MS = 24 * 3600 * 1000;
  for (let t = minMs; t <= maxMs + DAY_MS; t += DAY_MS) {
    const k = isoWeekKey(new Date(Math.min(t, maxMs)).toISOString(), tz);
    if (!seen.has(k)) {
      seen.add(k);
      keys.push(k);
    }
    if (t >= maxMs) break;
  }
  return keys;
}

export function extractPrReadyAt(prs = []) {
  const candidates = [];
  for (const p of prs) {
    if (!p) continue;
    if (p.readyAt) candidates.push(p.readyAt);
    else if (!p.isDraft && p.createdAt) candidates.push(p.createdAt);
  }
  return earliestIso(...candidates);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function earliestIso(...candidates) {
  const valid = candidates.filter((c) => c && Number.isFinite(Date.parse(c)));
  if (!valid.length) return null;
  return valid.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
}

function latestIso(...candidates) {
  const valid = candidates.filter((c) => c && Number.isFinite(Date.parse(c)));
  if (!valid.length) return null;
  return valid.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
}

function firstStatusTime(events, statusName) {
  const matches = (events || []).filter((e) => e.status === statusName && e.createdAt);
  if (!matches.length) return null;
  return earliestIso(...matches.map((m) => m.createdAt));
}

function latestStatusTime(events, statusName) {
  const matches = (events || []).filter((e) => e.status === statusName && e.createdAt);
  if (!matches.length) return null;
  return latestIso(...matches.map((m) => m.createdAt));
}

/**
 * Computes flow throughput, split cycle/review/gate wait percentiles,
 * macro reference-class ratios, P50/P85 finish-Wave bootstrap forecast, and calibration floor.
 */
export function computeFlowMetrics(items, opts = {}) {
  const engineers = Math.max(1, Number(opts.engineers) || 1);
  const tz = opts.tz || DEFAULT_TZ;
  const scheduled = items.filter((i) => Boolean(i.wave) && !(i.stateReason === 'NOT_PLANNED' && i.status !== 'Done'));
  const doneTimestamp = (i) => latestStatusTime(i.statusEvents, 'Done') || i.closedAt || null;
  const closed = scheduled.filter((i) => (i.status === 'Done' || Boolean(i.closedAt)) && Boolean(doneTimestamp(i)));
  const open = scheduled.filter((i) => !(i.status === 'Done' || Boolean(i.closedAt)));

  const remainingHours = open.reduce((s, i) => s + (typeof i.estHours === 'number' ? i.estHours : 0), 0);
  const totalScheduledHours = scheduled.reduce((s, i) => s + (typeof i.estHours === 'number' ? i.estHours : 0), 0);

  const weekBuckets = new Map();
  const cycleVals = [];
  const reviewVals = [];
  const gateVals = [];
  let minDoneMs = Infinity;
  let maxDoneMs = -Infinity;

  for (const item of closed) {
    const doneAt = doneTimestamp(item);
    const doneMs = Date.parse(doneAt);
    if (doneMs < minDoneMs) minDoneMs = doneMs;
    if (doneMs > maxDoneMs) maxDoneMs = doneMs;

    const wk = isoWeekKey(doneAt, tz);
    const cur = weekBuckets.get(wk) || { hours: 0, estimatedTasks: 0, tasks: 0 };
    if (typeof item.estHours === 'number' && Number.isFinite(item.estHours) && item.estHours > 0) {
      cur.hours += item.estHours;
      cur.estimatedTasks += 1;
    }
    cur.tasks += 1;
    weekBuckets.set(wk, cur);

    const inProgAt = firstStatusTime(item.statusEvents, 'In Progress');
    const inReviewAt = earliestIso(
      firstStatusTime(item.statusEvents, 'In Review'),
      firstStatusTime(item.statusEvents, 'In Dev'),
    );
    const readyAt = firstStatusTime(item.statusEvents, 'Ready');
    const specAt = firstStatusTime(item.statusEvents, 'Spec Review') || item.createdAt;

    const activeStart = earliestIso(inProgAt, item.firstCommitAt);
    const reviewStart = earliestIso(inReviewAt, item.prReadyAt);

    if (activeStart && doneAt) {
      cycleVals.push(businessDaysBetween(activeStart, doneAt, tz));
    }
    if (reviewStart && doneAt) {
      reviewVals.push(businessDaysBetween(reviewStart, doneAt, tz));
    }
    if (specAt && readyAt && Date.parse(readyAt) > Date.parse(specAt)) {
      gateVals.push((Date.parse(readyAt) - Date.parse(specAt)) / (24 * 3600 * 1000));
    }
  }

  // Fill contiguous elapsed calendar ISO weeks so stall/gap weeks are counted honestly
  const allWeekKeys = closed.length > 0 ? enumerateIsoWeeks(minDoneMs, maxDoneMs, tz) : [];
  const waveWeeks = allWeekKeys.length;
  const weeks = allWeekKeys.map((k) => weekBuckets.get(k) || { hours: 0, estimatedTasks: 0, tasks: 0 });
  const tasksPerEngWeek = weeks.map((w) => w.tasks / engineers);
  // Exclude weeks where tasks closed without Est. Hours from hours-throughput (keep genuine 0-closure stall weeks as 0h)
  const validHourWeeks = weeks.filter((w) => w.tasks === 0 || w.estimatedTasks > 0);
  const hoursPerEngWeek = validHourWeeks.map((w) => w.hours / engineers);
  const teamHoursPerWeek = validHourWeeks.map((w) => w.hours);

  const scopeCreepFactor =
    opts.lockedEstHours && opts.lockedEstHours > 0 && totalScheduledHours > 0
      ? totalScheduledHours / opts.lockedEstHours
      : null;

  const waveScheduleFactor =
    opts.plannedWaves && opts.plannedWaves > 0 && waveWeeks > 0 && open.length === 0
      ? waveWeeks / opts.plannedWaves
      : null;

  // Bootstrap P50 / P85 finish-Wave forecast once >= 4 Wave weeks exist and remaining work > 0
  let p50Waves = null;
  let p85Waves = null;
  const positiveWeeks = teamHoursPerWeek.filter((h) => h > 0);
  if (waveWeeks >= 4 && positiveWeeks.length > 0 && remainingHours > 0) {
    const rng = opts.seed !== undefined ? mulberry32(opts.seed) : Math.random;
    const targetHours = remainingHours * (scopeCreepFactor && scopeCreepFactor > 1 ? scopeCreepFactor : 1);
    const trials = 1000;
    const results = [];
    for (let t = 0; t < trials; t++) {
      let acc = 0;
      let w = 0;
      while (acc < targetHours && w < 200) {
        acc += teamHoursPerWeek[Math.floor(rng() * teamHoursPerWeek.length)];
        w++;
      }
      results.push(w);
    }
    p50Waves = Math.ceil(percentile(results, 50));
    p85Waves = Math.ceil(percentile(results, 85));
  }

  const calibrationReady = closed.length >= 30 && waveWeeks >= 6;

  return {
    closedCount: closed.length,
    waveWeeks,
    throughput: {
      hoursPerEngWeek,
      tasksPerEngWeek,
      medianHoursPerEngWeek: percentile(hoursPerEngWeek, 50),
      medianTasksPerEngWeek: percentile(tasksPerEngWeek, 50),
    },
    cycleDays: { p50: percentile(cycleVals, 50), p85: percentile(cycleVals, 85) },
    reviewWaitDays: { p50: percentile(reviewVals, 50), p85: percentile(reviewVals, 85) },
    gateWaitDays: { p50: percentile(gateVals, 50), p85: percentile(gateVals, 85) },
    referenceClass: { scopeCreepFactor, waveScheduleFactor },
    forecast: { remainingHours, p50Waves, p85Waves },
    calibrationReady,
  };
}

const r1 = (n) => (n === null || n === undefined ? '—' : `${Number(n).toFixed(1)}`);

export function formatReport(load, metrics, meta = {}) {
  const lines = [];
  lines.push(`# Flow & Calibration Report — ${meta.owner || '?'} Project #${meta.project || '?'} (engineers: ${meta.engineers || 1})`);
  lines.push('');
  lines.push('## 1. Stream × Wave Load (scheduled leaf tasks only)');
  const waves = Object.keys(load.byWave).sort();
  if (!waves.length) {
    lines.push('_No scheduled (has:wave) items found._');
  } else {
    for (const w of waves) {
      const cells = Object.entries(load.byStreamWave[w] || {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([s, h]) => `${s}: ${h}h`)
        .join(' | ');
      lines.push(`- **${w}** — Total **${load.byWave[w]}h** (${cells})`);
    }
  }
  if (load.overCapCells.length) {
    lines.push('');
    lines.push('**Over-cap Stream × Wave cells:**');
    for (const c of load.overCapCells) {
      lines.push(`- WARNING: ${c.wave} / ${c.stream} = ${c.hours}h (cap ${c.cap}h)`);
    }
  }
  if (load.missingEst.length) {
    lines.push('');
    lines.push('**Scheduled tasks missing Est. Hours:**');
    for (const m of load.missingEst) {
      lines.push(`- #${m.number} (${m.wave}): ${m.title}`);
    }
  }

  lines.push('');
  lines.push('## 2. Empirical Flow & Calibration');
  if (metrics.closedCount === 0) {
    lines.push('No closed scheduled tasks yet. Remaining scheduled load: ' + `${metrics.forecast.remainingHours}h.`);
  } else {
    lines.push(`- Closed scheduled tasks: **${metrics.closedCount}** across **${metrics.waveWeeks}** Wave week(s)`);
    lines.push(`- Weekly throughput (median): **${r1(metrics.throughput.medianHoursPerEngWeek)} Est. Hours/eng/wk** · **${r1(metrics.throughput.medianTasksPerEngWeek)} Tasks/eng/wk**`);
    lines.push(`- Active Cycle Time (business days): P50 **${r1(metrics.cycleDays.p50)}d** · P85 **${r1(metrics.cycleDays.p85)}d**${metrics.cycleDays.p85 > 4 ? ' (WARNING: P85 > 4d risks slipping 1-week Waves)' : ''}`);
    lines.push(`- Review & Verification Wait (business days): P50 **${r1(metrics.reviewWaitDays.p50)}d** · P85 **${r1(metrics.reviewWaitDays.p85)}d**`);
    lines.push(`- Pre-Build Gate Wait (calendar days): P50 **${r1(metrics.gateWaitDays.p50)}d** · P85 **${r1(metrics.gateWaitDays.p85)}d**`);
    if (metrics.referenceClass.scopeCreepFactor !== null) {
      lines.push(`- Scope Creep Factor: **${metrics.referenceClass.scopeCreepFactor.toFixed(2)}×**`);
    }
    if (metrics.referenceClass.waveScheduleFactor !== null) {
      lines.push(`- Wave Schedule Factor: **${metrics.referenceClass.waveScheduleFactor.toFixed(2)}×**`);
    }
    if (metrics.forecast.p50Waves !== null) {
      lines.push(`- Finish-Wave Forecast (${metrics.forecast.remainingHours}h remaining): P50 **+${metrics.forecast.p50Waves} Waves** · P85 **+${metrics.forecast.p85Waves} Waves**`);
    } else {
      lines.push(`- Finish-Wave Forecast: needs >= 4 closed Wave weeks (${metrics.forecast.remainingHours}h remaining)`);
    }
  }

  lines.push('');
  if (metrics.calibrationReady) {
    lines.push('**Numeric calibration: READY** (>= 30 closed tasks & >= 6 Wave weeks). Safe to update estimation anchors and weekly Wave capacity caps.');
  } else {
    lines.push(`**Numeric calibration: LOCKED** (have ${metrics.closedCount}/30 closed tasks and ${metrics.waveWeeks}/6 Wave weeks; record qualitative workflow lessons only — do not edit numeric estimation anchors yet).`);
  }
  return lines.join('\n');
}

export const PROJECT_QUERY = `
fragment ProjectItems on ProjectV2 {
  id
  title
  items(first: 50, after: $cursor) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id
      fieldValues(first: 50) {
        nodes {
          __typename
          ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2SingleSelectField { name } } }
          ... on ProjectV2ItemFieldIterationValue { title startDate duration field { ... on ProjectV2IterationField { name } } }
          ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2Field { name } } }
        }
      }
      content {
        __typename
        ... on Issue {
          number
          title
          stateReason
          createdAt
          closedAt
          timelineItems(first: 40, itemTypes: [PROJECT_V2_ITEM_STATUS_CHANGED_EVENT]) {
            nodes {
              ... on ProjectV2ItemStatusChangedEvent {
                createdAt
                status
                previousStatus
                project { id }
              }
            }
          }
          closedByPullRequestsReferences(first: 5) {
            nodes {
              isDraft
              createdAt
              mergedAt
              timelineItems(first: 10, itemTypes: [READY_FOR_REVIEW_EVENT]) {
                nodes {
                  ... on ReadyForReviewEvent { createdAt }
                }
              }
              commits(first: 1) {
                nodes { commit { committedDate } }
              }
            }
          }
        }
      }
    }
  }
}

query($owner: String!, $number: Int!, $cursor: String) {
  repositoryOwner(login: $owner) {
    ... on Organization { projectV2(number: $number) { ...ProjectItems } }
    ... on User { projectV2(number: $number) { ...ProjectItems } }
  }
}`;

export function fetchProjectItems(owner, projectNumber) {
  const all = [];
  let cursor = null;
  let projectId = null;

  for (;;) {
    const args = ['api', 'graphql', '-f', `query=${PROJECT_QUERY}`, '-f', `owner=${owner}`, '-F', `number=${projectNumber}`];
    if (cursor) args.push('-f', `cursor=${cursor}`);
    const raw = execFileSync('gh', args, { encoding: 'utf8' });
    const data = JSON.parse(raw);
    const proj = data?.data?.repositoryOwner?.projectV2;
    if (!proj) throw new Error(`Project #${projectNumber} not found under owner ${owner}`);
    projectId = proj.id;

    for (const node of proj.items.nodes) {
      const c = node.content;
      if (!c || c.__typename !== 'Issue') continue;
      const fields = {};
      for (const fv of node.fieldValues.nodes) {
        const fname = fv.field?.name;
        if (!fname) continue;
        if (fv.__typename === 'ProjectV2ItemFieldSingleSelectValue') fields[fname] = fv.name;
        else if (fv.__typename === 'ProjectV2ItemFieldIterationValue') fields[fname] = fv.title;
        else if (fv.__typename === 'ProjectV2ItemFieldNumberValue') fields[fname] = fv.number;
      }
      const events = (c.timelineItems?.nodes || [])
        .filter((e) => e && (!e.project?.id || e.project.id === projectId))
        .map((e) => ({ status: e.status, previousStatus: e.previousStatus, createdAt: e.createdAt }));
      const prs = (c.closedByPullRequestsReferences?.nodes || []).map((p) => ({
        isDraft: Boolean(p.isDraft),
        createdAt: p.createdAt,
        mergedAt: p.mergedAt,
        readyAt: earliestIso(...(p.timelineItems?.nodes || []).map((n) => n?.createdAt)),
        firstCommitAt: p.commits?.nodes?.[0]?.commit?.committedDate || null,
      }));
      const firstCommitAt = earliestIso(...prs.map((p) => p.firstCommitAt));
      const prReadyAt = extractPrReadyAt(prs);

      all.push({
        number: c.number,
        title: c.title,
        stateReason: c.stateReason || null,
        createdAt: c.createdAt,
        closedAt: c.closedAt,
        status: fields['Status'] || null,
        wave: fields['Wave'] || null,
        stream: fields['Stream'] || null,
        risk: fields['Risk'] || null,
        waitingOn: fields['Waiting On'] || null,
        estHours: fields['Est. Hours'] ?? null,
        statusEvents: events,
        firstCommitAt,
        prReadyAt,
      });
    }

    if (!proj.items.pageInfo.hasNextPage) break;
    cursor = proj.items.pageInfo.endCursor;
  }
  return all;
}

export function parseArgs(argv) {
  const opts = { engineers: 1, streamCap: 18, tz: DEFAULT_TZ };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--owner') opts.owner = argv[++i];
    else if (k === '--project') opts.project = Number(argv[++i]);
    else if (k === '--engineers') opts.engineers = Number(argv[++i]);
    else if (k === '--locked-hours') opts.lockedEstHours = Number(argv[++i]);
    else if (k === '--planned-waves') opts.plannedWaves = Number(argv[++i]);
    else if (k === '--stream-cap') opts.streamCap = Number(argv[++i]);
    else if (k === '--tz') opts.tz = argv[++i];
  }
  return opts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.owner || !opts.project) {
    console.error('usage: calibrate-project.mjs --owner <user-or-org> --project <num> [--engineers 1] [--locked-hours <n>] [--planned-waves <n>] [--stream-cap 18] [--tz <IANA>]');
    process.exit(2);
  }
  try {
    const items = fetchProjectItems(opts.owner, opts.project);
    const load = computeWaveLoad(items, opts.streamCap);
    const metrics = computeFlowMetrics(items, opts);
    console.log(formatReport(load, metrics, opts));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
