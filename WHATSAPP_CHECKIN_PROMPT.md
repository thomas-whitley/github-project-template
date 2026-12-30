# Personal WhatsApp Project Check-in Prompt

I want to investigate and build a personal **WhatsApp check-in assistant** (chat, voice notes, and optionally voice calls) wired to my **personal GitHub Projects v2** (`thomas-whitley`, Phases × Streams × Waves layout).

## Read first
- **Template repo:** https://github.com/thomas-whitley/github-project-template (`README.md`, `rules/github-projects.md`, `skills/github-projects/SKILL.md`)
- **Existing check-in API spec (reuse this contract):** `docs/specs/2026-12-30-project-checkin-design.md` (Cloudflare Workers `GET /api/projects`, `GET /api/projects/:number`, `POST /api/checkin`, schema-adaptive discovery, Classic PAT least-privilege constraint for user-owned Projects v2)
- **Live template project:** https://github.com/users/thomas-whitley/projects/1 (`Project Template`)

## The Goal
Instead of opening GitHub to update a project board, I can send a quick **WhatsApp text message, 15-second WhatsApp voice note, or (optionally) a quick call** to my personal assistant:
- I talk or text naturally (e.g., *"Finished the auth spike, still waiting on domain DNS, probably pushing to next Friday"*).
- The assistant resolves the right project/item and extracts the structured GitHub Project v2 update:
  - `Status` (optional, only if explicitly changed)
  - `Health`: `On Track` | `At Risk` | `Blocked`
  - `Waiting On`: allowlisted single-select option from the live project schema
  - `Target Date`: optional `YYYY-MM-DD` (if omitted/blank, **never** overwrite the existing board date)
  - `Note`: concise 1-line progress / unblock summary
- It **sends back the exact structured update for explicit confirmation** (WhatsApp interactive **Confirm / Edit / Cancel** buttons or reply `"yes"`) before mutating GitHub.
- On confirmation, it updates the GitHub Project v2 item fields via the hardened `POST /api/checkin` contract (or shared GraphQL updater) and appends a dated comment on the backing issue — discarding any raw audio in memory immediately (**zero voice audio retained**).

## What to Investigate First (Before Designing or Building)
1. **WhatsApp Integration Reality for a Solo Developer:**
   - **Option A — Official Meta WhatsApp Cloud API:** free tier / developer test number vs. dedicated SIM/number, native `.ogg`/Opus voice-note media webhooks, interactive Confirm/Edit/Cancel buttons, 24-hour customer-service window rules, and webhook signature verification (`X-Hub-Signature-256`).
   - **Option B — Twilio Sandbox / Twilio WhatsApp:** setup speed, ongoing cost, media/voice-note handling.
   - **Option C — WhatsApp Business Calling API (live voice calls) vs. 1-shot WhatsApp voice notes:** verify current Meta eligibility/availability for solo accounts, latency, and whether async WhatsApp voice notes + unary Gemini Flash native audio extraction already give ~90% of the value with 10x less complexity than full-duplex live calls.
2. **Existing Prior Art:**
   - Check whether lightweight open-source WhatsApp Cloud API + Cloudflare Workers / Gemini voice-note templates already exist that we can adapt instead of writing boilerplate from scratch.
3. **Architecture & Guardrails:**
   - **Reuse the existing spec:** Evaluate plugging WhatsApp straight into the Cloudflare Worker `POST /api/checkin` contract in `docs/specs/2026-12-30-project-checkin-design.md` (keeping Classic PAT least privilege, strict GraphQL allowlist, and `ALLOWED_PROJECT_NUMBERS` intact).
   - **Extraction:** Prefer **unary Gemini Flash (`generateContent` with native audio input + strict JSON schema)** for voice notes and messy text, validated against the single canonical live project schema (fail closed on mismatch).
   - **Security:** Verify webhook HMAC signatures, strictly allowlist only my WhatsApp phone number (`wa_id`), keep updates idempotent (dedupe WhatsApp webhook retries by message ID), and never commit secrets or PATs.
   - **Inbound-first UX:** Pure pull (I message or voice-note when I want; no nagging bot loops and never auto-flip `Health` to `At Risk`).

## Next Step
Start by reading `docs/specs/2026-12-30-project-checkin-design.md` and listing my current personal GitHub Projects (`gh project list --owner @me`), run targeted web research on **Meta WhatsApp Cloud API voice notes vs. WhatsApp Business Calling API** for a personal project, and present a concise comparison + smallest Phase 1 spike before we design or build anything.
