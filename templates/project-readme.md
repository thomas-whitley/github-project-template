# <Project Name> — Phases × Streams × Waves

> **Exec Charter**
> - **Outcome:** <1-sentence user/business outcome delivered by Phase 1.>
> - **Target Go-Live:** <YYYY-MM-DD (Baseline) · Provisional / Locked>
> - **Primary Gate:** <Release gate, approval owner role, or decision issue (`owner/repo#N`).>
> - **Weekly Cadence:** Narrative RAG updates live in **Project Status Updates (`ⓘ`)**; open blockers live in `Roadmap` (`Waiting On`).

## Column Key (`Roadmap` View — Universal 5-Column Scaffold)

- **Status:** Workflow stage (`Spec Review` → `Ready` → `In Progress` → `In Review` → `Done`)
- **Health:** RAG risk signal (`On Track` / `At Risk` / `Blocked`) — populated active-only (active Phase 1 tasks + active Phase 1 parent epic; blank on gated Phase 2/3 epics, Phase 2/3 sub-issues, and reference notes)
- **Waiting On:** What is needed to unblock work (`None` = start now · `Upstream PR` · `Design / Spec` · `Review / Sign-Off` · `Approval` · `External` · `Reference`)
- **Target Date:** Locked delivery date or provisional Wave end date (blank on gated future phases & notes; `Sub-issues progress` stays on `Timeline`)
- **Rollups:** `Roadmap` runs with `Show hierarchy: Off` and Phase group-header `Count, Est. Hours` (parent epics keep `Est. Hours` blank so sums never double-count). Collapse gated `Phase 2`/`Phase 3` groups during active Phase 1 work.

## How to Read `Insights`

| Chart | What it measures | How to read it |
| :--- | :--- | :--- |
| **`Phase 1 flow & burn up (hours)`** | Scheduled Phase 1 `Est. Hours` (`is:issue phase:"Phase 1" has:wave`) over time | Watch completed hours climb steadily toward the ceiling. A rising ceiling means scope grew mid-phase; a flat completed line means work is stalling in build or review. |
| **`Wave capacity by stream (hours)`** | Open `Est. Hours` per `Wave`, stacked by `Stream` (`is:open has:wave`) | Before locking a Wave, check that no single `Stream × Wave` cell exceeds `18h` (~1 engineer's weekly focus budget). During delivery, earlier Waves should drain to `0`. |
| **`Burn up`** *(GitHub default)* | Raw item count across the whole project | Locked default chart. Useful as a control line to compare ticket-count completion against `Est. Hours` completion. |

*`Est. Hours` tracks total human effort to reach `Done` (steering agents, diff review, staging checks, fixing PR feedback) in coarse `1 / 2 / 4 / 8 / 12 / 16h` buckets, populated only on scheduled leaf `Task` tickets (`has:wave`) and frozen once a Wave locks.*

<details>
<summary><strong>Engineering Delivery Map — Phase 1 Stream × Wave Matrix &amp; Dependency Graph</strong></summary>

### Phase 1 Stream × Wave Matrix (Executable Tickets)

| Stream (Lane) | Wave 1 *(Prep)* | Wave 2 *(Build)* | Wave 3 *(Gates)* | Wave 4 *(Close)* |
| :--- | :--- | :--- | :--- | :--- |
| **Backend & DB** | `#10` *(T1 · 8h)* | `#11` *(T2 · 8h)* | `#12` *(T3 · 4h)* | — |
| **UX & Frontend** | `#20` *(U1 · 4h)* | — | `#21` *(U2 · 8h)* | — |
| **Verification** | `#30` *(V1 · 4h)* | — | — | `#31` *(Close Gate · 4h)* |
| **Spec & Decisions** | `#2` *(Decisions)* | — | — | — |

*Parent epic: `owner/repo#1` · Reference notes: `#3` · Phase 2: `#4` · Phase 3: `#5`*

### Phase 1 Dependency Graph

```mermaid
flowchart LR
  subgraph BE["Backend & DB"]
    T1["T1 (#10) Core Schema"]
    T2["T2 (#11) API Contract"]
    T3["T3 (#12) Query Layer"]
  end

  subgraph UX["UX & Frontend"]
    U1["U1 (#20) Screens & Copy"]
    U2["U2 (#21) Interactive UI"]
  end

  subgraph VA["Verification"]
    V1["V1 (#30) Baseline Suite"]
    V2["V2 (#31) Close Gate"]
  end

  T1 ==> T2
  T2 ==> T3
  T2 --> U2
  U1 --> U2
  T3 ==> V2
  U2 --> V2
  V1 --> V2
```

*Thick arrows (`==>`) mark the critical path (`#10 → #11 → #12 → #31`).*

</details>
