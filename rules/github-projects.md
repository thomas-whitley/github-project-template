---
trigger: model_decision
description: Standard Phases x Streams x Waves layout, 5-stage Status workflow, palette, and views when creating or organising GitHub Projects
---

When creating or organising a GitHub Project (ProjectV2):

- **Start from the Template Project when creating a new project:** Clone `thomas-whitley` **`Project Template`** (Project `#1`) via `gh project copy 1 --source-owner thomas-whitley --target-owner thomas-whitley --title "<Title>"` so views, grouping, field colors, and built-in workflows copy in one shot.
- **Three-axis model (never name tickets, streams, field options, or `Status`/`Waiting On` option descriptions after individuals):**
  - **Phase** = release milestone (`Phase 1`, `Phase 2`, `Phase 3`, `Decisions & Notes`).
  - **Stream** = role/domain parallel worker lane (rename `Stream A–D` per project; keep `Spec & Decisions` for epics/notes).
  - **Wave** = conflict-free parallel execution batch computed from dependencies + file overlap. **Always use ONE unified `Wave` `ITERATION` field** powering both `Wave Board` columns and `Timeline` bars/markers (provisional 1-week dates while pre-sign-off, shift once locked). Only assign `Wave` to executable scheduled tickets (leave epics/notes blank). Drop redundant `Track` / `Model Tier` fields.
- **Standard 5-stage `Status` workflow:**
  1. `Spec Review` (`YELLOW`) — waiting on spike, upstream decision, or spec review
  2. `Ready` (`BLUE`) — unblocked
  3. `In Progress` (`PURPLE`)
  4. `In Dev` (`ORANGE`) — in PR review / staging verification
  5. `Done` (`GREEN`)
- **Restrained semantic palette:**
  - `Phase`: `Phase 1` `GREEN`, `Phase 2` `BLUE`, `Phase 3` `GRAY`, `Decisions & Notes` `YELLOW`
  - `Stream`: distinct domain colors (`BLUE`, `GREEN`, `PURPLE`, `ORANGE`, `GRAY` for `Spec & Decisions`)
  - `Waiting On`: `None` / `Upstream PR` / `Reference` `GRAY`, `Decision` `BLUE`, `Review` `PURPLE`, `External` `RED`
  - `Risk`: `low` `GREEN`, `med` `YELLOW`, `high` `RED`
  - `Health` *(standard `Roadmap` column)*: `On Track` `GREEN`, `At Risk` `YELLOW`, `Blocked` `RED` — populate **active-only** (active Phase 1 items + top-level phase epics; leave gated Phase 2/3 sub-issues and reference notes blank so every colored pill carries signal). Never add a free-text `Health Note` table column; use issue comments and Project Status Updates (`ⓘ`).
- **Standard 3 Views:**
  1. **`Roadmap`** *(Table, `Group by: Phase`, universal 5-column scaffold)*: Exact column order **`Title` | `Status` | `Health` | `Waiting On` | `Target Date`** (seed provisional Wave end dates while pre-sign-off, blank on gated Phase 2/3 & notes). Keep `Assignees`, `Linked pull requests`, and `Sub-issues progress` on `Timeline` (and `Assignees` + `Risk` on `Wave Board`) so `Title` stays wide and every project's `Roadmap` reads identically. Hide `Wave`, `Risk`, `Labels`. Keep unfiltered so parent epics and future-phase sub-issue breakdowns (pulled in by `Auto-add sub-issues`) stay visible under native `>` expand chevrons — collapse gated `Phase 2`/`Phase 3` groups or sub-issue rows during active Phase 1 work.
  2. **`Wave Board`** *(Board, `Column by: Wave`, `Swimlanes: Stream`, filter `is:open has:wave`)*: 2D Stream × Wave execution grid; show `Title`, `Status`, `Risk` (plus `Assignees` if multi-person).
  3. **`Timeline`** *(Roadmap, `Group by: Stream`, `Date fields: Wave`, filter `has:wave`)*: Visual waterfall backed by the unified `Wave` field + repo Milestones per Phase; carries `Assignees`, `Linked pull requests`, and `Sub-issues progress`.
  - **Save & verify view filters headlessly:** Use GraphQL `updateProjectV2View(input: { viewId, filter })` to save `has:wave` / `is:open has:wave` and always verify `views.nodes[].filter` via GraphQL afterward (unsaved UI filters silently revert to `""`).
- **Native wiring & README:**
  - Enable built-in Workflows (`Item closed → Done`, `PR merged → Done`, `PR linked → In Progress`, `Auto-add sub-issues`).
  - Wire DAG dependencies natively with GraphQL `addBlockedBy`, parent epics with `addSubIssue`, and PRs with `addCloseIssueReferences`; on org repos with Issue Types enabled, backfill `Task` via `updateIssueIssueType` after bulk sub-issue creation.
  - Populate ProjectV2 `readme` with a live-linked **Stream × Wave matrix** and a **Mermaid `flowchart LR` dependency graph** (`==>` for critical path).
  - For new projects, keep issue titles **≤ 38 chars** (no `[Stream X]` brackets) so `Timeline` bars stay legible; preserve existing titles on active multi-person repos unless asked.
