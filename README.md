# GitHub Project Template (Phases × Streams × Waves)

A reusable GitHub Projects V2 structure for organising multi-stream software roadmaps with parallel execution batches, native dependency tracking, and three audience-isolated views.

Paired with your live personal template project: **`https://github.com/users/thomas-whitley/projects/1`** (`Project Template`).

## Quickstart

Create a new project from the template (copies all 3 views, filters, swimlanes, 5-stage `Status` workflow, semantic colors, and built-in workflows in one shot):

```bash
./scripts/new-project.sh "My New Roadmap" \
  --repo thomas-whitley/my-repo \
  --streams "Backend & DB,UX & Frontend,Infra & Ops,Verification"
```

Or run `gh` directly:

```bash
gh project copy 1 \
  --source-owner thomas-whitley \
  --target-owner thomas-whitley \
  --title "My New Roadmap"
```

Wire native issue dependencies (`Blocked by`) and parent/sub-issue rollups:

```bash
# Issue #12 is blocked by #10 and #11
./scripts/wire-deps.sh thomas-whitley/my-repo blocked-by 12 10 11

# Issues #10 and #11 are sub-issues of parent epic #5
./scripts/wire-deps.sh thomas-whitley/my-repo sub-issue 5 10 11
```

## Model Overview

### Three Axes

| Axis | Meaning | Rule |
| --- | --- | --- |
| **Phase** | Release milestone (`Phase 1`, `Phase 2`, `Phase 3`, `Decisions & Notes`) | Groups rows on `Roadmap` |
| **Stream** | Role/domain parallel worker lane (e.g., `Backend & DB`, `UX & Frontend`) | Never name lanes after individuals |
| **Wave** | Conflict-free parallel execution batch (`ITERATION` field) | **One** unified `Wave` field powers both `Wave Board` and `Timeline`; leave blank on parent epics and reference notes |

### 5-Stage `Status` Workflow

1. `Spec Review` (`YELLOW`) — waiting on spike, upstream decision, or spec review
2. `Ready` (`BLUE`) — unblocked and ready to start
3. `In Progress` (`PURPLE`) — actively being built
4. `In Dev` (`ORANGE`) — in PR review / staging verification
5. `Done` (`GREEN`) — verified and merged

### Three Views (One Audience / One Job Each)

1. **`Roadmap`** *(Table, `Group by: Phase`, universal 5-column scaffold)* — High-level overview & triage home for epics, reference notes, and unscheduled Phase 2/3 backlog (**`Title` | `Status` | `Health` | `Waiting On` | `Target Date`**). Populate `Health` active-only (Phase 1 items + top-level epics; blank on gated Phase 2/3 sub-issues and reference notes) and seed provisional Wave end dates while pre-sign-off. Collapse gated Phase 2/3 groups or native `>` sub-issue chevrons during active Phase 1 work.
2. **`Wave Board`** *(Board, `Column by: Wave`, `Swimlanes: Stream`, filter `is:open has:wave`)* — 2D execution grid starting at `W1`. Unscheduled epics and gated Phase 2/3 sub-issues stay off the board automatically; add `-is:blocked` in the search bar anytime to see only unblocked cards.
3. **`Timeline`** *(Roadmap, `Group by: Stream`, `Date fields: Wave`, filter `has:wave`)* — Visual waterfall of scheduled tickets with Wave & Milestone markers; carries engineering metadata (`Assignees`, `Linked pull requests`, and `Sub-issues progress`).

## Package Contents

- [`scripts/new-project.sh`](scripts/new-project.sh) — Clone `Project Template` (`thomas-whitley` Project #1), optionally link a repo, and rename `Stream` lanes.
- [`scripts/wire-deps.sh`](scripts/wire-deps.sh) — Wire native GitHub `addBlockedBy` dependencies and `addSubIssue` parent rollups via `gh api graphql`.
- [`skills/github-projects/SKILL.md`](skills/github-projects/SKILL.md) — Reusable agent skill (Antigravity, Cursor, Claude Code, Codex).
- [`rules/github-projects.md`](rules/github-projects.md) — Compact drop-in agent rule.
- [`templates/project-readme.md`](templates/project-readme.md) — Starter Project README with Column Key, Stream × Wave matrix, and Mermaid dependency graph.

## Installing the Agent Skill or Rule

- **Skill:** Copy `skills/github-projects/` into your agent's skills directory (e.g. `~/.agents/skills/github-projects/`, `~/.claude/skills/github-projects/`, or `<repo>/.agents/skills/github-projects/`).
- **Rule:** Copy `rules/github-projects.md` into your rules directory (e.g. `.cursor/rules/github-projects.md`).

## Requirements

- [GitHub CLI (`gh`)](https://cli.github.com/) authenticated with the `project` and `repo` scopes (`gh auth refresh -s project,repo`).
- `jq` (used by `scripts/new-project.sh` and `scripts/wire-deps.sh`).
