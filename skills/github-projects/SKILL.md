---
name: github-projects
description: Standard Phases × Streams × Waves layout, 5-stage Status workflow, Est. Hours sizing, semantic palette, 3 views, Insights charts, Portfolio pattern, and native dependency wiring when creating or organising GitHub Projects (ProjectV2).
---

# GitHub Projects Standard (Phases × Streams × Waves)

Use this standard whenever creating, migrating, or auditing a GitHub Project (ProjectV2) for a software roadmap or multi-stream delivery plan.

## 1. Start from the Template Project

Always clone `thomas-whitley` **`Project Template`** (Project `#1`) rather than building views from scratch:

```bash
gh project copy 1 \
  --source-owner @me \
  --target-owner @me \
  --title "<Project Title>"
```

*(When copying from another owner or into an org, pass explicit `--source-owner thomas-whitley --target-owner <owner>`. GitHub restricts the native `template` flag to organization-owned projects, so user-owned templates are cloned directly with `gh project copy`.)*

Cloning copies all three views (`Roadmap`, `Wave Board`, `Timeline`), grouping, swimlanes, `has:wave` filters, 5-stage `Status` workflow, `Est. Hours`, semantic colors, built-in workflows, and Insights charts in one shot.

## 2. Three-Axis Model & `Est. Hours`

Never name tickets, streams, field options, or `Status`/`Waiting On` option descriptions after individuals.

- **Phase** — user/business release milestone (`Phase 1`, `Phase 2`, `Phase 3`, optional `Decisions & Notes`).
- **Stream** — role/domain parallel worker lane (rename `Stream A–D` to the project's domains, e.g., `Backend & DB`, `UX & Frontend`, `Infra & Ops`, `Verification`, plus `Spec & Decisions`) with matching `stream:*` labels.
- **Wave** — conflict-free parallel execution batch computed from dependencies + honest `files` overlap.
  - **Always use ONE unified `Wave` `ITERATION` field** (never duplicate `Wave` + `Wave Cadence`). It natively powers both `Wave Board` columns (`Column by: Wave`) and `Timeline` bars + vertical Wave markers + `wave:@current` filters.
  - Use provisional 1-week dates while pre-sign-off; shift once dates lock.
  - Never add a fake `Later / Unscheduled` iteration (every iteration requires real dates and pollutes `Timeline`).
  - Only assign `Wave` to executable scheduled tickets; leave parent Phase epics, reference notes, and gated Phase 2/3 sub-issues blank so they stay off `Wave Board` and `Timeline`.
  - Drop redundant `Track`, `Model Tier`, and `Size` fields.
- **`Est. Hours`** (`NUMBER`) — total human effort to reach `Done` (steering agents + reviewing diffs + staging verification + fixing PR feedback):
  - Coarse buckets: **`1, 2, 4, 8, 12, 16`** (hard split cap `> 16h`).
  - **Frozen once a Wave locks:** mid-flight scope becomes a follow-up ticket; slipped tickets move to the next Wave with `Health: At Risk`.
  - Populate **only on scheduled leaf `Task` tickets (`has:wave`)** — keep parent epics, reference notes, and gated future-phase sub-issues blank so Phase and Wave sums never double-count.
  - Never add `Actual Hours` (status timestamps mix Touch Time with Cycle Time and multi-count parallel worktrees) or `AI Context` columns to the board.
  - Starting Wave capacity anchor: **`~18 Est. Hours/engineer/week`** and **`<= 18h` per single `Stream × Wave` cell**.

## 3. Standard 5-Stage `Status` Workflow

1. `Spec Review` (`YELLOW`) — waiting on spike, upstream wave, or sign-off
2. `Ready` (`BLUE`) — unblocked (`ready-now` Wave 1 tickets start here)
3. `In Progress` (`PURPLE`) — actively being built
4. `In Review` (`ORANGE`) — PR open, tests green; under peer review & verification
5. `Done` (`GREEN`) — verified and merged

## 4. Restrained Semantic Palette

Apply via GraphQL `updateProjectV2Field` (pass existing option `id`s when updating a populated project in place):

- **Phase:** `Phase 1` `GREEN`, `Phase 2` `BLUE`, `Phase 3` `GRAY`, `Decisions & Notes` `YELLOW`
- **Stream:** distinct domain colors (`BLUE`, `GREEN`, `PURPLE`, `ORANGE`, `GRAY` for `Spec & Decisions`)
- **Waiting On** *(self-explanatory unblocking column)*: `None` / `Upstream PR` / `Reference` `GRAY` (quiet default), `Design / Spec` `BLUE`, `Review / Sign-Off` `PURPLE`, `Approval` `ORANGE`, `External` `RED`
- **Risk** *(engineering complexity/blast radius — shown on `Wave Board`, hidden on `Roadmap`)*: `low` `GREEN`, `med` `YELLOW`, `high` `RED`
- **Health** *(standard `Roadmap` column)*: `On Track` `GREEN`, `At Risk` `YELLOW`, `Blocked` `RED` — populate **active-only** (active Phase 1 tasks + the active Phase 1 parent epic; leave gated Phase 2/3 epics, Phase 2/3 sub-issues, and reference notes blank so every colored pill carries signal). Never add a free-text `Health Note` table column (GitHub truncates `TEXT` cells); put dated rationale inside issue comments and Project Status Updates (`ⓘ` drawer).

## 5. Three Standard Views

One audience and one job per view:

1. **`Roadmap`** *(Executive Table — `TABLE_LAYOUT`, `Group by: Phase`, **`Show hierarchy: Off`**, universal 5-column scaffold)*:
   - Exact column order: **`Title` | `Status` | `Health` | `Waiting On` | `Target Date`** (seed provisional Wave end dates while pre-sign-off; blank on gated Phase 2/3 & notes; shift once dates lock).
   - Enable **Phase group-header `Count, Est. Hours`** — turning **`Show hierarchy: Off`** lets Phase headers roll up live scheduled leaf `Est. Hours` cleanly without double-counting parent epics.
   - Keep `Assignees`, `Linked pull requests`, and `Sub-issues progress` on `Timeline` (and `Assignees`, `Risk`, `Est. Hours` on `Wave Board`) so `Title` stays legible and every project's `Roadmap` reads identically.
   - Hide `Wave`, `Risk`, `Est. Hours`, `Labels`, `Size`. Keep unfiltered (`""`) so parent epics and future-phase breakdowns stay visible; collapse gated `Phase 2`/`Phase 3` groups during active Phase 1 work.
2. **`Wave Board`** *(2D Execution Grid — `BOARD_LAYOUT`, `Column by: Wave`, **`Swimlanes: Stream`**, filter **`is:open has:wave`**)*:
   - GitHub automatically omits the leftmost `No Wave` column when `has:wave` is saved, so `W1` sits leftmost with zero clutter.
   - Enable **column & swimlane `Sum: Est. Hours`** (and run `node scripts/calibrate-project.mjs` to check `<= 18h` per `Stream × Wave` cell).
   - Unblocked Wave 1 cards show green icons; downstream `W2+` cards show native red `⊖` blocked badges (add `-is:blocked` ad-hoc in the search bar anytime to isolate unblocked cards).
   - Show `Title`, `Status`, `Risk`, `Est. Hours` (plus `Assignees` if multi-person, or `Phase` if phases interleave; omit redundant `Stream` pill since swimlanes group by `Stream`).
3. **`Timeline`** *(Full Visual Waterfall — `ROADMAP_LAYOUT`, `Group by: Stream`, `Date fields: Wave`, `Markers: Wave + Milestone`, filter **`has:wave`**)*:
   - Saved filter strictly **`has:wave`** (never `has:wave OR has:milestone`, which leaks empty `+` parent-epic rows).
   - Backed by the single `Wave` `ITERATION` field (plus `Start Date`/`Target Date` only when individual tickets need sub-wave precision) and **initiative-prefixed GitHub Repo Milestones** per Phase (`<Initiative> · Phase 1 Live`) so multiple initiatives in one repo never collide.
   - Carries `Assignees`, `Linked pull requests`, and `Sub-issues progress`.

> **Save & verify view filters headlessly:** Use GraphQL `updateProjectV2View(input: { viewId, filter })` to save `has:wave` and `is:open has:wave`, then query `views.nodes[].filter` afterward — unsaved UI filters silently revert to `""` and leak `No Wave` items back onto `Wave Board` and `Timeline`.

## 6. Two-Tier `Insights` Standard

- **Single Initiative project (Delivery Health):** 2 core charts + GitHub's locked default `Burn up` (count control):
  1. **`Phase 1 flow & burn up (hours)`** — Stacked area, X=`Time`, Group=`Status`, Y=`Sum of Est. Hours`, filter **`is:issue phase:"Phase 1" has:wave`**.
  2. **`Wave capacity by stream (hours)`** — Stacked column, X=`Wave`, Group=`Stream`, Y=`Sum of Est. Hours`, filter **`is:open has:wave`**.
  - Skip `Risk profile by wave` (semantic collision with delivery risk) and `Blocked hours by waiting on` (hours invert blocker priority).
- **Executive Portfolio project (Count-based, zero `Est. Hours`):** 2 charts max:
  1. **`Portfolio status by initiative`** — Stacked bar, X=`Initiative`, Group=`Status`, Y=`Count`, filter `has:initiative -is:draft`.
  2. **`Portfolio health`** — Stacked bar, X=`Health`, Group=`Initiative`, Y=`Count`, filter `has:initiative -is:draft has:health`.

## 7. Optional Executive Portfolio ("Project of Projects")

Create a Tier-1 Portfolio project only once **2+ initiatives** exist:

- **Rows:** Top-level Phase epics grouped by `Initiative`; leave real repo issue titles engineering-owned. Do not add a raw-URL `Board` column — put a 1-line `> **Execution board:** [...]` callout banner at the top of the active Phase epic's body, link every initiative in the Portfolio `README`, and rely on GitHub's native `Projects` sidebar.
- **Fields:** 4-stage executive `Status` (`Scoping` `GRAY` → `Awaiting Sign-Off` `YELLOW` → `In Delivery` `PURPLE` → `Live` `GREEN`), human-only `Waiting On`, active-only `Health`, `Start Date` + `Target Date`, zero `Est. Hours`.
- **3 Views:**
  1. `Portfolio Roadmap` (6 cols: `Title | Status | Health | Waiting On | Target Date | Sub-issues progress`, `Group by: Initiative`, filter `has:initiative`)
  2. `Executive Timeline` (`Start Date → Target Date`, `Year` zoom, `Markers: Milestone`, `Slice by: Status`, filter `has:target-date`)
  3. `Needs Decision` (`Group by: Waiting On`, filter `is:open -is:draft -waiting-on:"None" has:waiting-on`)
- **Draft quarantine:** Prefix proposed skeletons with `[Proposed]`, leave `Health` blank, set `Waiting On: None`, and use sequential non-overlapping dates.
- **Portfolio Workflows:** `Auto-add sub-issues` **OFF** (GitHub enables it by default on new projects), `Item added → Scoping`, `Item closed → Live`, `Item reopened → In Delivery`.

## 8. Built-in Workflows, Dependencies, Status Updates & Calibration

- **Execution Board Workflows (all ON):** `Auto-add sub-issues`, `Auto-close issue`, `Item added → Spec Review`, `Item closed → Done`, `Item reopened → In Progress`, `Pull request linked to issue → In Progress`, `Pull request merged → Done`.
- **Native Issue Types & Dependencies:** Use built-in `Feature` (phase epics/deliverables), `Task` (build tickets), and `Bug` (defects) where available — backfilling `Task` via `updateIssueIssueType` after bulk sub-issue creation. Wire every DAG edge via GraphQL `addBlockedBy`, parent epics via `addSubIssue`, and PRs via `addCloseIssueReferences` (or `Closes #<n>`).
- **Project README & Status Updates (`ⓘ`):**
  - Keep a 4-line **Exec Charter** at the top of `readme`, include the "How to Read `Insights`" table, and fold the **Stream × Wave matrix** and **Mermaid `flowchart LR` dependency graph** (`==>` for critical path) inside `<details>`.
  - Publish weekly 5-line **Project Status Updates (`ⓘ`)**: (1) **Target Go-Live** with Baseline vs Forecast delta, (2) **Why this RAG** 1-sentence defensive justification, (3) **Shipped this week** outcomes, (4) **Next milestone** noting unknowns vs execution, and (5) **Decisions / Unblocks needed** with owner role + deadline.
- **Manual Flow & Calibration:** Run `node scripts/calibrate-project.mjs --owner <owner> --project <num> --engineers <n>` to audit `Stream × Wave` cell caps (`<= 18h`) and report empirical weekly throughput, split cycle/review/gate wait percentiles, reference-class ratios, and P50/P85 finish-Wave forecasts. Update numeric estimation anchors only once `>= 30` closed leaf tasks and `>= 6` Wave weeks exist.
- **Issue titles:** For new projects, keep issue titles **≤ 38 chars** (no `[Stream X]` brackets) so `Timeline` bars stay legible; preserve existing titles on active multi-person repos unless asked.
