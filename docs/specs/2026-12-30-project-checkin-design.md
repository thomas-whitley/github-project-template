# Project Check-in Connector: Design Spec & Research Notes

**Date:** 2026-12-30  
**Status:** Paused for now (security-hardened v2 spec; ready for implementation planning when resumed)  
**Target Repo (when built):** Standalone personal repository (`project-checkin`)

---

## 1. Intent & Why

Updating personal GitHub Projects v2 currently means opening GitHub, switching projects, scrolling a table, opening an issue drawer, clicking single-select dropdowns, and typing a comment. That friction makes quick async check-ins rare on desktop and awkward on mobile.

**Project Check-in** is a single-screen personal web app (installable PWA) + minimal HTTP API that turns a GitHub Projects v2 check-in into a 15-second ritual: pick project, pick item (seeing your last comment for context), tap `Status`, `Health`, and `Waiting On`, optionally tweak `Target Date`, type a short note, and save, then jump straight to the next active item.

It uses a warm editorial paper visual language (`momentum` aesthetic) and is designed **security-first** around least privilege, zero browser-stored secrets, and zero microphone/audio attack surface.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **One-screen item check-ins:** Select any open personal GitHub ProjectV2, see the item's latest comment preview + age, and update `Status`, `Health`, `Waiting On`, optional `Target Date`, and an optional dated Issue comment in one submit.
- **Fast multi-item sweeps:** Move through 3–5 active items in one sitting with an `Active` / `All open` filter, session `"Checked in"` indicator, `"Next item"` action after save, and clear `Draft` badges before selection.
- **Schema-adaptive updater:** Dynamically discover ProjectV2 field IDs and single-select option IDs via GraphQL so the app continues working across both Portfolio and single-initiative projects as personal schemas evolve.
- **Security-first design:** Strict server-side GraphQL allowlist, zero secrets in `localStorage`, Cloudflare Access / `HttpOnly` signed session cookie auth, strict `'self'` CSP, and **voice input disabled until further notice** (text-only note entry, `microphone=()` in `Permissions-Policy`).
- **Mobile & chat-ready API:** Expose hardened JSON endpoints (`GET /api/projects`, `GET /api/projects/:number`, `POST /api/checkin`) on Cloudflare Workers so iOS Shortcuts or chat bots can post check-ins without duplicating logic.

### Non-Goals (v1)
- **Voice dictation / audio capture** — explicitly **disabled until further notice** (see §9 for prior research notes if ever reconsidered).
- Project-level `ⓘ` Status Updates (`createProjectV2StatusUpdate`) — deferred from v1.
- Creating/closing issues, editing `Phase`, `Stream`, `Wave`, or `Est. Hours`.
- Multi-user OAuth, team permissions, or org-owned project switching.
- Building an external chat bot client itself (only exposing the clean, hardened `POST /api/checkin` contract).

### Anti-Goals
- Storing auth tokens or secrets in `localStorage` or exposing `GITHUB_TOKEN` to the client bundle.
- Acting as an open GitHub GraphQL proxy.
- Silently dropping a user's note on a Draft Issue, or double-posting comments on partial-failure retry.

---

## 3. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| --- | --- | --- | --- |
| **A. Standalone Cloudflare Worker with Static Assets + `@cloudflare/vite-plugin`** | Dedicated Vite + React + TypeScript repo; Worker serves static assets and hardcoded GraphQL API endpoints behind Cloudflare Access or `HttpOnly` signed session cookies. | Gives desktop + mobile PWA access, 1-command `npm run dev` with real Workers runtime + HMR, and a `/api/checkin` hook for iOS Shortcuts / chat tools. Requires storing a Classic PAT in Cloudflare Worker secrets (mitigated by strict edge auth, allowlists, and headers). | **Selected** |
| **B. Localhost-only micro-app backed by `gh` CLI** | Same UI served locally by a tiny Node server invoking `gh api graphql` via existing local keyring auth. | Highest PAT isolation (zero cloud secrets), but laptop-only unless exposed over a private Tailscale tunnel. | **Fallback option** *(if keeping a Classic PAT out of any cloud secret is later preferred)* |
| **C. Embedded route/sheet inside an existing personal app** | Add a gated route inside an unrelated mobile/web app backed by its existing backend. | Reuses UI primitives directly, but mixes unrelated product domains and deployment pipelines. | Rejected (wrong domain boundary) |

---

## 4. Architecture & Tech Stack

- **Runtime & Bundler:** Cloudflare **Workers with Static Assets** (`wrangler.jsonc`) + **`@cloudflare/vite-plugin`** + Vite + React 19 + TypeScript.
  - Cloudflare officially recommends Workers with Static Assets + `@cloudflare/vite-plugin` over legacy Pages Functions for new projects.
  - `npm run dev` runs `vite` with React HMR and the real Workers runtime in one process (zero custom dev proxy drift).
- **Styling & Fonts:** Plain CSS custom properties (no Tailwind). **Self-hosted fonts** via `@fontsource/newsreader` and `@fontsource/instrument-sans` so zero third-party font CDN requests are needed, offline PWA rendering is instant, and CSP stays strictly `100% 'self'`.
- **Worker API (`worker/index.ts` + pure modules under `shared/`):**
  - `POST /api/auth/login` — verifies personal passcode in constant time and sets an `HttpOnly; Secure; SameSite=Strict` HMAC-SHA256 signed session cookie (for browsers when Cloudflare Access is not active).
  - `POST /api/auth/logout` — clears session cookie.
  - `GET /api/auth/session` — returns `{ authenticated, authMode }` without leaking secrets.
  - `GET /api/projects` — lists open personal GitHub Projects v2 for `GITHUB_OWNER` (filtered by `ALLOWED_PROJECT_NUMBERS` if set).
  - `GET /api/projects/:number` — returns one project's discovered field schema (`Status`, `Health`, `Waiting On`, `Target Date`, plus read-only `Phase`) and its non-archived open items (with current field values, `canComment`, and latest comment preview + timestamp).
  - `POST /api/checkin` — O(1) pre-flight validates item ownership & fields against live GitHub schema, runs idempotent field mutations sequentially, and appends the dated comment last.
- **Local Dev Secrets:** `.dev.vars` (gitignored; `.dev.vars.example` committed) with `GITHUB_TOKEN`, `CHECKIN_SECRET`, `GITHUB_OWNER`, optional `ALLOWED_PROJECT_NUMBERS`, optional `WEBHOOK_SECRET`, optional `CF_ACCESS_TEAM_DOMAIN` + `CF_ACCESS_AUD`.
- **Testing:** Vitest covering auth & security boundaries (constant-time compare, HMAC cookie signing/expiry/tampering, CSRF `Origin` enforcement, Cloudflare Access JWT verification, fail-closed missing env vars, project allowlist rejection), schema discovery, O(1) pre-flight validation, sequential mutation execution, HTTP 200 GraphQL error handling, and delta-aware retry.

---

## 5. Security Architecture (Defense in Depth)

### 5.1 GitHub Token Constraint & Least Privilege
- **Classic PAT required (verified):** GitHub Fine-Grained PATs and GitHub Apps still do **not** support user-owned Projects v2 (`users/<login>/projects/*`); Fine-Grained PATs only cover org-owned projects. A **Classic PAT** is required.
- **Minimize PAT scope:** Use `project` + `public_repo` if only checking in on public repo issues; escalate to `project` + `repo` only if private repos are linked. Set an expiry (e.g., 90 days) and store strictly as a Cloudflare Worker secret (`wrangler secret put GITHUB_TOKEN`). Never log or expose it.
- **Strict GraphQL allowlist:** The Worker only executes 5 hardcoded GraphQL documents (list projects, get project + items, O(1) item/field pre-flight, update/clear item field value, `addComment`). It **never** accepts raw GraphQL queries or arbitrary node mutations from clients.
- **Owner & project allowlist:** Hard-bound to `GITHUB_OWNER`. Optional `ALLOWED_PROJECT_NUMBERS` (comma-separated, e.g. `2,3`) restricts reads and writes to explicitly approved project numbers only (`403` for any other project).

### 5.2 Zero Secrets in `localStorage` — Dual Edge Auth
Every `/api/*` endpoint (except `POST /api/auth/login` and `GET /api/auth/session`) fails closed (`503` if required secrets are unset; `401` if unauthenticated).

1. **Primary (Recommended for production): Cloudflare Access (Zero Trust)**
   - Put Cloudflare Access (free tier for 1 user, GitHub/email OTP/passkey MFA) in front of the Worker URL.
   - When `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` are configured, the Worker cryptographically verifies the `Cf-Access-Jwt-Assertion` JWT signature (RS256 against team JWKS via Web Crypto `crypto.subtle`), `aud`, `iss`, and `exp` on every request. Zero login sheet needed in the app.
2. **Built-in fallback (Zero-config / local dev): `HttpOnly` HMAC-Signed Session Cookie**
   - When Cloudflare Access env vars are not set, the app opens a bottom `Sheet` asking for `CHECKIN_SECRET` and submits to `POST /api/auth/login`.
   - Server validates via constant-time compare over SHA-256 digests (so even secret length cannot leak via timing) and issues a signed cookie (`__Host-checkin_session` over HTTPS / `checkin_session` on localhost) with `HttpOnly; SameSite=Strict; Path=/api; Max-Age=1209600` (`Secure` on HTTPS).
   - **No secret is ever stored in `localStorage` or `sessionStorage`.**
   - **CSRF defense:** Every cookie-authenticated `POST` must carry an `Origin` header matching the request URL's origin (`403` otherwise).
   - **Brute-force hygiene:** Minimum constant delay (`250ms`) on failed login attempts, plus a Cloudflare WAF rate-limit rule (`5 req / min` on `/api/auth/login`).
3. **Headless / Shortcut / Chat Callers:**
   - Accepted ONLY via `Authorization: Bearer <WEBHOOK_SECRET>` when `WEBHOOK_SECRET` is explicitly configured (separate from browser passcode, fail-closed if unset). When Cloudflare Access is enabled on the domain, pair with a Cloudflare Access Service Token (`CF-Access-Client-Id` / `CF-Access-Client-Secret`).

### 5.3 Hardened HTTP Headers (Every Response)
- All `/api/*` responses: `Cache-Control: no-store`, `Pragma: no-cache`, **no CORS headers** (same-origin enforced by browsers).
- All responses:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), geolocation=(), microphone=()` *(microphone fully disabled while voice is off)*
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (over HTTPS)

---

## 6. Data Contract & GitHub Projects v2 Semantics

### Field & Item Discovery (`GET /api/projects/:number`)
Query `user(login: $owner).projectV2(number: $number)`:
- **Fields (paginated `first: 50`):** Matched by `name.trim().toLowerCase()`:
  - `status` (`ProjectV2SingleSelectField`) -> `{ id, name, options: [{ id, name, color }] }`
  - `health` (`ProjectV2SingleSelectField`) -> `{ id, name, options: [{ id, name, color }] }`
  - `waiting on` (`ProjectV2SingleSelectField`) -> `{ id, name, options: [{ id, name, color }] }`
  - `target date` (`ProjectV2Field`, `dataType === "DATE"`) -> `{ id, name }`
  - Read-only grouping context if present: `phase` (`SINGLE_SELECT`).
- **Items (paginated `first: 50`, up to 4 pages / 200 items, `archivedStates: [NOT_ARCHIVED]`):**
  - Filter out closed Issues/PRs server-side by default (include open Issues, open PRs, and `DRAFT_ISSUE` items; optional `?includeClosed=true`).
  - Per item return: `id`, `type` (`ISSUE` | `DRAFT_ISSUE` | `PULL_REQUEST`), `title`, `contentId`, `issueNumber`, `repoNameWithOwner`, `url`, `canComment`, current field values (`statusOptionId`, `healthOptionId`, `waitingOnOptionId`, `targetDate`, `phaseName`), `updatedAt`, and `lastComment` (`{ bodyPreview, createdAt, authorLogin } | null` from `comments(last: 1)` on Issues/PRs, truncated cleanly to ~160 chars plain text).
  - Sort items with active work (`In Progress` / `In Delivery` / `At Risk` / `Blocked`) first, then most recently updated.

### Check-in Payload (`POST /api/checkin`)
```json
{
  "projectNumber": 2,
  "itemId": "PVTI_...",
  "statusOptionId": "opt_...",
  "healthOptionId": "opt_...",
  "waitingOnOptionId": "opt_...",
  "targetDate": "2026-01-15",
  "note": "Shipped the GraphQL schema adapter; waiting on domain DNS.",
  "clientDate": "2026-12-30"
}
```
Also accepts optional human-readable aliases (`statusName`, `healthName`, `waitingOnName`, matched case-insensitively with `trim().toLowerCase()`) for iOS Shortcuts or chat bots. Reject with `400` if both `*OptionId` and `*Name` are supplied for the same field.

### Tri-state Semantics, O(1) Pre-Flight & Safe Partial Retries
- `undefined` (omitted) = **leave untouched**; `null` = **clear field**; `string` = **set field**.
- At least one field mutation or non-empty trimmed `note` is required (`400` otherwise).
- **O(1) Pre-flight query (before any mutation):** Fetch `user(login: $owner).projectV2(number: $number) { id fields(first: 50) ... }` and `node(id: $itemId) { ... on ProjectV2Item { id isArchived type project { id number } content { ... } } }` in a single GraphQL request:
  1. Assert `project` exists and passes `ALLOWED_PROJECT_NUMBERS` (if configured).
  2. Assert `item` exists, `!item.isArchived`, and `item.project.id === project.id` (`404`/`422` otherwise).
  3. If `note` is non-empty and `!item.canComment` (DraftIssue), return `422` so user notes are never silently dropped.
  4. Verify every requested field exists on the project and every non-null option ID/name resolves cleanly (`422` otherwise).
  5. Verify `targetDate` (if non-null) and `clientDate` (if provided) match strict `YYYY-MM-DD` and round-trip as valid calendar dates via `Date.UTC` (`422` otherwise). Default `clientDate` to UTC `YYYY-MM-DD` when omitted.
  6. Cap `note` length (`<= 4000` chars).
- **Sequential execution & GraphQL error checking:**
  - Execute idempotent field mutations first (`Status`, `Health`, `Waiting On`, `Target Date`), and non-idempotent `addComment` **last**.
  - Inspect **both** HTTP status and `json.errors` on every GitHub GraphQL response (GitHub returns HTTP 200 on partial/mutation errors).
  - Comment format (native JSON variables, zero em dashes):
    ```markdown
    **Check-in · 2026-12-30**

    <trimmed note>
    ```
  - On full success: `200` with `{ ok: true, applied: { status, health, waitingOn, targetDate, commentUrl } }`.
  - On mid-flight failure: `502` with `{ ok: false, error, applied }` so the client automatically omits already-applied fields/comments on retry and never double-posts a comment.

---

## 7. Visual Design & Interaction Spec (Warm Editorial Paper System)

### Exact Design Tokens (`src/styles/tokens.css`)
Auto light/dark via `prefers-color-scheme: dark`:
- `--paper`: `#EDE9E2` / `#121110`
- `--paper-raised`: `#F7F4ED` / `#1C1B19`
- `--paper-soft`: `#F4F1EA` / `#181715`
- `--glass`: `rgba(247, 244, 237, 0.72)` / `rgba(28, 27, 25, 0.72)` (`backdrop-filter: blur(18px) saturate(1.5)`)
- `--hairline`: `#E2DDD3` / `#2A2825`
- `--hairline-strong`: `#CFCAC1` / `#3B3834`
- `--ink`: `#000000` / `#F4F1EA`
- `--ink-soft`: `#171717` / `#ECE8E0`
- `--text-2`: `#4C4B4B` / `#B3AEA5`
- `--muted`: `#63605B` / `#948F87`
- `--faint`: `#BFBCB6` / `#615D57`
- `--btn-bg`: `#000000` / `#F5E3B9`
- `--btn-fg`: `#F5E3B9` / `#121110`
- `--champagne`: `#F5E3B9`
- `--signal`: `#E03F00` / `#FF5A14`
- `--signal-text`: `#B03E0E` / `#FF5A14`
- `--rise`: `#2B6642` / `#7BB894` (`On Track`, saved confirmation)
- `--caution`: `#9A6314` / `#E5B567` (calibrated editorial ochre for `At Risk`)
- `--danger`: `#B91C1C` / `#F87171` (`Blocked`, errors)
- `--danger-bg`: `rgba(185, 28, 28, 0.08)` / `rgba(248, 113, 113, 0.14)`
- `--shadow-card`: `0 12px 34px rgba(0, 0, 0, 0.10), 0 0 0 1px var(--hairline)` / `0 12px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--hairline)`

### Typography, Layout & Primitives
- **Typography:** Self-hosted `Newsreader` (300/400/400i, tight `-0.015em` tracking, `1.06` line-height) + `Instrument Sans` (400/500/600, `15px` body), `11px` uppercase tracked micro-labels (`letter-spacing: 0.12em`), `lining-nums tabular-nums` for dates/counts. No monospace.
- **Radii & Spacing:** `journalWidth: 560px`, `maxContentWidth: 740px`, `22px` horizontal gutter, radii `6px` sharp / `16px` card / `22px` sheet / `999px` pills, `1.5px` stroke minimalist SVG icons, subtle `scale(0.97)` press feedback.
- **Copy rule:** Zero em dashes anywhere in UI copy or helper text.
- **Screen Flow:**
  - **Header:** Eyebrow `PROJECT CHECK-IN`, `Newsreader` display `Check in.`, quiet icon buttons (Refresh, Session/Lock `Sheet`).
  - **Context `Quiet` bar:** Project switcher + Item picker trigger (remembers last selected project number in `localStorage` — non-sensitive UI preference only).
    - **Item Picker `Sheet`:** Live search, `Active` / `All open` filter pills, current `Health` dot, `Phase` / `Status` micro-labels, clear `Draft` badge on Draft Issues, and a subtle `Checked in` mark for items updated this session.
  - **Check-in `Card` (`radius: 16px`, elevated):**
    - **Item header:** `Newsreader` card title + external GitHub `#number` link + quiet 1–2 line **last comment preview** with relative age (`"Last note 6d ago: ..."`).
    - **Status** (if present on project): pill `Pick` selector.
    - **Health** (if present on project): pill `Pick` selector tinted subtly with `--rise` / `--caution` / `--danger` when active; tap active pill again to clear.
    - **Waiting On** (if present on project): wrapping pill `Pick` selector populated dynamically from live options.
    - **Target Date** (if present on project): hairline date input + `Clear` text button.
    - **Update Note:** Clean editable textarea (text-only while voice is disabled; native OS dictation such as macOS `Fn Fn` or the iOS keyboard mic still works inside any standard `<textarea>` with zero app permissions). For **Draft items**, replace the comment box with a calm `Quiet` notice explaining that GitHub does not support comments on drafts yet.
    - **Primary CTA:** Full-width pill `Button` (`--btn-bg` / `--btn-fg`, `scale(0.97)` on press), `Cmd/Ctrl + Enter` shortcut supported.
  - **Saved feedback & sweep:** Bottom `Toast` (`"Check-in saved"` + GitHub link + quiet `"Next item"` action), refreshes item state in place, clears note box.

---

## 8. Prior-Art Research Notes

- **GitHub Mobile & Raycast GitHub Extension:** Both center on Issues, PRs, and notifications; neither provides fast inline editing of Projects v2 custom single-select/date fields (`Health`, `Waiting On`, `Target Date`). Custom micro-app is justified.
- **Headless fastpath pattern:** Pairing a thin `POST /api/checkin` Worker (accepting human-readable `*Name` aliases) with an iOS Shortcut or lightweight chat command covers mobile/chat capture without extra UI complexity.

---

## 9. Deferred / Future Notes (Voice Dictation — Disabled Until Further Notice)

Voice dictation is intentionally **disabled** in this spec for security simplicity and zero audio/mic surface. Notes preserved from prior research if ever revisited:
- **Browser `SpeechRecognition` caveats:**
  - **iOS Standalone PWA (`display: standalone`):** `webkitSpeechRecognition` reports present (`true`) and then `.start()` fails silently.
  - **Brave desktop:** Exposes `webkitSpeechRecognition` and immediately fires `onerror: "network"` because Brave blocks Google's cloud speech endpoint by default.
  - **Android Chrome:** `continuous: true` triggers a duplicate-word repeating transcript bug.
- **Zero-permission alternative that already works today:** Native on-device OS dictation (Apple Silicon macOS `Fn Fn` and iOS keyboard mic) works inside any plain `<textarea>` without microphone permissions, browser APIs, or cloud audio uploads.
