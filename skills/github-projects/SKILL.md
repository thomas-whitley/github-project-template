---
name: github-projects
description: Standard Phases x Streams x Waves layout, 5-stage Status workflow, semantic palette, 3 views, and native dependency wiring when creating or organising GitHub Projects (ProjectV2).
---

# GitHub Projects Standard (Phases × Streams × Waves)

Use this standard whenever creating, migrating, or auditing a GitHub Project (ProjectV2) for a roadmap or multi-ticket delivery plan.

## 1. Start from the Template Project

Always clone `thomas-whitley` **`Project Template`** (Project `#1`) rather than building views from scratch:

```bash
gh project copy 1 \
  --source-owner thomas-whitley \
  --target-owner thomas-whitley \
  --title "<Project Title>"
```

Cloning copies all three views (`Roadmap`, `Wave Board`, `Timeline`), grouping, swimlanes, `has:wave` filters, 5-stage `Status` workflow, semantic colors, and built-in workflows in one shot with zero manual clicks.

## 2. Three-Axis Model

Never name tickets, streams, field options, or `Status`/`Waiting On` option descriptions after individuals.

- **Phase** — user/business release milestone (`Phase 1`, `Phase 2`, `Phase 3`, `Decisions & Notes`).
- **Stream** — role/domain parallel worker lane (rename `Stream A–D` to the project's domains, e.g., `Backend & DB`, `UX & Frontend`, `Infra & Ops`, `Verification`, plus `Spec & Decisions`).
- **Wave** — conflict-free parallel execution batch computed from dependencies + file overlap.
  - **Always use ONE unified `Wave` `ITERATION` field** (never duplicate `Wave` + `Wave Cadence`). It natively powers both `Wave Board` columns (`Column by: Wave`) and `Timeline` bars + vertical Wave markers + `wave:@current` filters.
  - Use provisional 1-week dates while pre-sign-off; shift once dates lock.
  - Only assign `Wave` to executable scheduled tickets; leave parent Phase epics and reference notes blank so they stay off `Wave Board` and `Timeline`.
  - Drop redundant fields like `Track` or `Model Tier`.

## 3. Standard 5-Stage `Status` Workflow

1. `Spec Review` (`YELLOW`) — waiting on spike, upstream decision, or spec review
2. `Ready` (`BLUE`) — unblocked (`ready-now` Wave 1 tickets start here)
3. `In Progress` (`PURPLE`) — actively being built
4. `In Dev` (`ORANGE`) — in PR review / staging verification
5. `Done` (`GREEN`) — verified and merged

## 4. Restrained Semantic Palette

Apply via GraphQL `updateProjectV2Field` (keep existing option IDs when updating a populated project):

- **Phase:** `Phase 1` `GREEN`, `Phase 2` `BLUE`, `Phase 3` `GRAY`, `Decisions & Notes` `YELLOW`
- **Stream:** distinct domain colors (`BLUE`, `GREEN`, `PURPLE`, `ORANGE`, `GRAY` for `Spec & Decisions`)
- **Waiting On** *(unblocking column)*: `None` / `Upstream PR` / `Reference` `GRAY` (quiet default), `Decision` `BLUE`, `Review` `PURPLE`, `External` `RED`
- **Risk** *(engineering complexity/blast radius — shown on `Wave Board`, hidden on `Roadmap`)*: `low` `GREEN`, `med` `YELLOW`, `high` `RED`
- **Health** *(standard `Roadmap` column)*: `On Track` `GREEN`, `At Risk` `YELLOW`, `Blocked` `RED` — populate **active-only** (active Phase 1 items + top-level phase epics; leave gated Phase 2/3 sub-issues and reference notes blank so every colored pill carries signal). Never add a free-text `Health Note` table column (GitHub truncates `TEXT` cells); put dated rationale in issue comments and Project Status Updates (`ⓘ` drawer).

## 5. Three Standard Views

One audience and one job per view:

1. **`Roadmap`** *(Table, `Group by: Phase`, universal 5-column scaffold)* — Exact column order **`Title` | `Status` | `Health` | `Waiting On` | `Target Date`** across every project (seed provisional Wave end dates while pre-sign-off; blank on gated Phase 2/3 & notes). Keep `Assignees`, `Linked pull requests`, and `Sub-issues progress` on `Timeline` (and `Assignees` + `Risk` on `Wave Board`) so `Title` stays wide and every project's `Roadmap` reads identically. Hide `Wave`, `Risk`, `Labels`, `Size`. Keep unfiltered so parent epics and future-phase sub-issue breakdowns (pulled in by `Auto-add sub-issues`) stay visible via native `>` expand chevrons — collapse gated `Phase 2`/`Phase 3` groups or sub-issue rows during active Phase 1 work.
2. **`Wave Board`** *(Board, `Column by: Wave`, `Swimlanes: Stream`, filter `is:open has:wave`)* — 2D Stream × Wave execution grid. Unblocked cards show green icons; downstream `W2+` cards show native red blocked badges. Add `-is:blocked` in the search bar anytime for ready cards. Show `Title`, `Status`, `Risk` (plus `Assignees` if multi-person; omit redundant `Stream` pill since swimlanes group by `Stream`).
3. **`Timeline`** *(Roadmap, `Group by: Stream`, `Date fields: Wave`, `Markers: Wave + Milestone`, filter `has:wave`)* — Visual waterfall backed by the single `Wave` iteration field and short repo Milestones per Phase; carries `Assignees`, `Linked pull requests`, and `Sub-issues progress`.

> **Verify saved view filters via GraphQL:** Set filters headlessly with `updateProjectV2View(input: { viewId, filter })` and verify `views.nodes[].filter` afterward — unsaved UI filters silently revert to `""` and leak `No Wave` items back onto `Wave Board` and `Timeline`.

## 6. Native Workflows, Dependencies & README

- Enable built-in **Workflows**: `Item closed → Done`, `Pull request merged → Done`, `Pull request linked to issue → In Progress`, and `Auto-add sub-issues`.
- Wire every dependency edge natively via GraphQL `addBlockedBy`, parent epics via `addSubIssue`, and open PRs via `addCloseIssueReferences` (or `Closes #<n>`). On org repos with Issue Types enabled, set `Feature` on epics and backfill `Task` via `updateIssueIssueType` after bulk sub-issue creation.
- Populate the ProjectV2 `readme` with a live-linked **Stream × Wave matrix** and a **Mermaid `flowchart LR` dependency graph** (`==>` for critical path).
- Use **Project Status Updates (`ⓘ`)** for narrative RAG updates and **Project `Insights`** charts.
- For new projects, keep issue titles **≤ 38 chars** (no `[Stream X]` brackets) so `Timeline` bars stay legible; preserve existing titles on active multi-person repos unless asked.
