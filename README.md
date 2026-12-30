# GitHub Project Template (Phases × Streams × Waves)

A reusable GitHub Projects V2 standard for organising multi-stream software roadmaps with parallel execution batches, coarse `Est. Hours` capacity tracking, native dependency wiring, three audience-isolated views, hours-based Insights charts, and empirical flow calibration.

Paired with your live personal template project: **`https://github.com/users/thomas-whitley/projects/1`** (`Project Template`).

> **Note on user-owned template projects:** GitHub restricts the native `markProjectV2AsTemplate` flag to organization-owned projects. Clone personal Project `#1` directly with `gh project copy 1 --source-owner @me` (or `./scripts/new-project.sh`), which copies all fields, views, filters, swimlanes, colors, workflows, and Insights charts in one shot.

## Quickstart

Create a new project from personal Project `#1`:

```bash
./scripts/new-project.sh "My New Roadmap" \
  --repo thomas-whitley/my-repo \
  --streams "Backend & DB,UX & Frontend,Infra & Ops,Verification"
```

Or run `gh` directly:

```bash
gh project copy 1 \
  --source-owner @me \
  --target-owner @me \
  --title "My New Roadmap"
```

Wire native issue dependencies (`Blocked by`), parent/sub-issue rollups, and PR links:

```bash
# Issue #12 is blocked by #10 and #11
./scripts/wire-deps.sh thomas-whitley/my-repo blocked-by 12 10 11

# Issues #10 and #11 are sub-issues of parent epic #5
./scripts/wire-deps.sh thomas-whitley/my-repo sub-issue 5 10 11

# Link PR #42 to close issue #10
./scripts/wire-deps.sh thomas-whitley/my-repo link-pr 10 42
```

Audit `Stream × Wave` cell caps (`<= 18h`) and run empirical flow & estimation calibration (read-only, works on both personal and org projects):

```bash
node scripts/calibrate-project.mjs \
  --owner thomas-whitley \
  --project <project-number> \
  --engineers 1
```

## Model Overview

### Three Axes & `Est. Hours`

| Axis / Field | Meaning | Rule |
| :--- | :--- | :--- |
| **Phase** | Release milestone (`Phase 1`, `Phase 2`, `Phase 3`, `Decisions & Notes`) | Groups rows on `Roadmap` |
| **Stream** | Role/domain parallel worker lane (e.g., `Backend & DB`, `UX & Frontend`) | Never name lanes after individuals |
| **Wave** | Conflict-free parallel execution batch (`ITERATION` field) | **One** unified `Wave` field powers both `Wave Board` and `Timeline`; leave blank on parent epics, notes, and gated future phases |
| **`Est. Hours`** | Total human effort to reach `Done` (`NUMBER` field) | Coarse buckets **`1, 2, 4, 8, 12, 16`** (split `> 16h`), frozen at Wave lock, populated **only on scheduled leaf `Task` tickets (`has:wave`)**; cap **`<= 18h` per `Stream × Wave` cell** (`~18h/engineer/week`). Never add `Actual Hours` or `AI Context` columns |

### 5-Stage `Status` Workflow

1. `Spec Review` (`YELLOW`) — waiting on spike, upstream wave, or sign-off
2. `Ready` (`BLUE`) — unblocked and ready for a worker
3. `In Progress` (`PURPLE`) — actively being built
4. `In Review` (`ORANGE`) — PR open, tests green; under peer review & verification
5. `Done` (`GREEN`) — verified and merged

### Three Views (One Audience / One Job Each)

1. **`Roadmap`** *(Table, `Group by: Phase`, **`Show hierarchy: Off`**, universal 5-column scaffold)* — High-level overview & triage home for epics, reference notes, and unscheduled Phase 2/3 backlog (**`Title` | `Status` | `Health` | `Waiting On` | `Target Date`**) with **Phase header `Count, Est. Hours`**. Populate `Health` active-only (active Phase 1 tasks + active Phase 1 parent epic; blank on gated Phase 2/3 epics, sub-issues, and notes) and seed provisional Wave end dates while pre-sign-off. Collapse gated Phase 2/3 groups during active Phase 1 work.
2. **`Wave Board`** *(Board, `Column by: Wave`, `Swimlanes: Stream`, filter `is:open has:wave`)* — 2D execution grid starting at `W1` with **column & swimlane `Sum: Est. Hours`** and cards showing `Title`, `Status`, `Risk`, `Est. Hours`. Unscheduled epics and gated Phase 2/3 sub-issues stay off automatically; add `-is:blocked` in the search bar anytime to see only unblocked cards.
3. **`Timeline`** *(Roadmap, `Group by: Stream`, `Date fields: Wave`, `Markers: Wave + Milestone`, filter `has:wave`)* — Visual waterfall of scheduled tickets with initiative-prefixed repo Milestones (`<Initiative> · Phase 1 Live`); carries engineering metadata (`Assignees`, `Linked pull requests`, and `Sub-issues progress`).

### Two-Tier `Insights` & Optional Portfolio Pattern

- **Single Initiative (Delivery Health — hours-based):**
  - **`Phase 1 flow & burn up (hours)`** — Stacked area, X=`Time`, Group=`Status`, Y=`Sum of Est. Hours`, filter `is:issue phase:"Phase 1" has:wave`.
  - **`Wave capacity by stream (hours)`** — Stacked column, X=`Wave`, Group=`Stream`, Y=`Sum of Est. Hours`, filter `is:open has:wave`.
  - Plus GitHub's locked default `Burn up` (item count control).
- **Executive Portfolio ("Project of Projects" — optional once 2+ initiatives exist, count-based):**
  - Holds top-level Phase epics grouped by `Initiative`, 4-stage executive `Status` (`Scoping` → `Awaiting Sign-Off` → `In Delivery` → `Live`), `Auto-add sub-issues` **OFF**, zero `Est. Hours`, `[Proposed]` draft quarantine, 3 views (`Portfolio Roadmap`, `Executive Timeline`, `Needs Decision`), and 2 count-based Insights charts (`Portfolio status by initiative`, `Portfolio health`). See [`skills/github-projects/SKILL.md`](skills/github-projects/SKILL.md) for the full spec.

## Package Contents

- [`scripts/new-project.sh`](scripts/new-project.sh) — Clone `Project Template` (`thomas-whitley` Project `#1`), optionally link a repo, and rename `Stream` lanes.
- [`scripts/wire-deps.sh`](scripts/wire-deps.sh) — Wire native GitHub `addBlockedBy` dependencies, `addSubIssue` parent rollups, and `addCloseIssueReferences` PR links via `gh api graphql`.
- [`scripts/calibrate-project.mjs`](scripts/calibrate-project.mjs) — Read-only flow & estimation calibration CLI (checks `<= 18h` `Stream × Wave` caps, weekly throughput, split cycle/review/gate wait percentiles, reference-class ratios, and P50/P85 finish-Wave forecasts).
- [`scripts/calibrate-project.test.mjs`](scripts/calibrate-project.test.mjs) — Unit test suite (`node --test scripts/calibrate-project.test.mjs`).
- [`skills/github-projects/SKILL.md`](skills/github-projects/SKILL.md) — Reusable agent skill (Antigravity, Cursor, Claude Code, Codex).
- [`rules/github-projects.md`](rules/github-projects.md) — Compact drop-in agent rule.
- [`templates/project-readme.md`](templates/project-readme.md) — Starter Project README with 4-line Exec Charter, Column Key, "How to Read `Insights`" table, and `<details>`-folded Stream × Wave matrix + Mermaid DAG.

## Installing the Agent Skill or Rule

- **Skill:** Copy `skills/github-projects/` into your agent's skills directory (e.g. `~/.agents/skills/github-projects/`, `~/.claude/skills/github-projects/`, or `<repo>/.agents/skills/github-projects/`).
- **Rule:** Copy `rules/github-projects.md` into your rules directory (e.g. `.cursor/rules/github-projects.md`).

## Requirements

- [GitHub CLI (`gh`)](https://cli.github.com/) authenticated with the `project` and `repo` scopes (`gh auth refresh -s project,repo`).
- `jq` (used by `scripts/new-project.sh` and `scripts/wire-deps.sh`).
- Node.js 18+ (used by `scripts/calibrate-project.mjs` and its `node --test` suite; zero npm dependencies).
