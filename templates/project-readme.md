# <Project Name> — Phases × Streams × Waves

> **Gate / Scope Note:** <Optional release gate, freeze date, or decision link (owner/repo#N).>

## Column Key (`Roadmap` View — Universal 5-Column Scaffold)

- **Status:** Workflow stage (`Spec Review` → `Ready` → `In Progress` → `In Dev` → `Done`)
- **Health:** RAG risk signal (`On Track` / `At Risk` / `Blocked`) — populated active-only (active Phase 1 items and top-level epics; blank on gated Phase 2/3 sub-issues and reference notes)
- **Waiting On:** What is needed to unblock work (`None` = start now · `Upstream PR` · `Decision` · `Review` · `External` · `Reference`)
- **Target Date:** Locked delivery date or provisional Wave end date (blank on gated future phases & notes; `Sub-issues progress` stays on `Timeline`)
- **Daily tip:** Collapse gated `Phase 2`/`Phase 3` groups or native `>` sub-issue chevrons in `Roadmap` during active Phase 1 work; `Wave Board` (`is:open has:wave`) and `Timeline` (`has:wave`) automatically show only scheduled tickets.

## Phase 1 Stream × Wave Matrix (Executable Tickets)

| Stream (Lane) | Wave 1 *(Prep)* | Wave 2 *(Build)* | Wave 3 *(Gates)* | Wave 4 *(Close)* |
| --- | --- | --- | --- | --- |
| **Backend & DB** | `#10` *(T1)* | `#11` *(T2)* | `#12` *(T3)* | — |
| **UX & Frontend** | `#20` *(U1)* | — | `#21` *(U2)* | — |
| **Verification** | `#30` *(V1)* | — | — | `#31` *(Close Gate)* |
| **Spec & Decisions** | `#2` *(Decisions)* | — | — | — |

*Parent epic: `owner/repo#1` · Reference notes: `#3` · Phase 2: `#4` · Phase 3: `#5`*

## Phase 1 Dependency Graph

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
