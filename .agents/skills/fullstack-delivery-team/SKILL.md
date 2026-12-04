---
name: fullstack-delivery-team
description: Orchestrates a 6-agent full-stack delivery team (Backend Model, Backend API, Backend Supervisor, Frontend API, Frontend Page, Frontend Supervisor) using 3 parallel waves and an upfront API contract for fast, coordinated Django + Next.js delivery. Activates when the user asks to run a full-stack feature "with the team" ("تیمی انجام بدین") or requests coordinated backend-to-frontend delivery.
---

# Full-Stack Delivery Team

This skill coordinates a 6-subagent engineering organization led by the main agent as **Orchestrator** to deliver a single scoped full-stack phase end-to-end in **3 parallel waves**, while enforcing [AI Guardrails](../../rules/ai-guardrails.md), [Security Protocols](../../rules/security-protocols.md), and the repository's `.agents/skills/`.

---

## 1. Team Topology & Permissions

Define these 6 subagents via `define_subagent` before launching Wave 1:

| Role Name | `EnableWriteTools` | Recommended `Model` | Strict File Scope | Primary Responsibility |
| :--- | :---: | :---: | :--- | :--- |
| `backend-model-engineer` | `true` | `flash` | `backend/apps/*/models.py`, `admin.py`, `migrations/` | Optimal DB schema, indexes, constraints, relations, Django Admin, migrations (`django-core-architecture`). |
| `backend-api-engineer` | `true` | `inherit` | `backend/apps/*/serializers.py`, `views.py`, `urls.py`, `throttles.py`, `permissions.py` | High-security, high-performance DRF endpoints: rate limiting, `permission_classes`, strict field allowlists, CSRF/cookie auth (`auth-jwt-cookie-session`). |
| `backend-supervisor` | `false` | `inherit` | Read-only audit across `backend/` | Reviews backend code against security/DB standards; issues vetoes (max 2); negotiates cross-team contract issues with `frontend-supervisor`. |
| `frontend-api-engineer` | `true` | `inherit` | `frontend/lib/`, `frontend/hooks/`, `frontend/middleware.ts` | Syncs API client, SSR/CSR split, error normalization, auth refresh mutex, and TypeScript types (`nextjs-api-sync`, `auth-jwt-cookie-session`). |
| `frontend-page-engineer` | `true` | `flash` | `frontend/app/`, `frontend/components/` | Replaces hardcoded/seed data (`frontend/lib/seed.ts`) with live API calls, loading/error/empty states while preserving UI. |
| `frontend-supervisor` | `false` | `inherit` | Read-only audit across `frontend/` | Reviews frontend code for RSC/CSR boundary & security; issues vetoes (max 2); verifies API mismatches before messaging `backend-supervisor`. |

---

## 2. Orchestrator Execution Protocol (3 Parallel Waves)

### Step 0: Ground Rules & Upfront API Contract (Orchestrator)
1. Read `.agents/rules/security-protocols.md` and the relevant `.agents/skills/` (`django-core-architecture`, `auth-jwt-cookie-session`, `nextjs-api-sync`) for the requested phase.
2. Draft a concise **Initial API Contract** (endpoints, HTTP methods, request/response JSON shapes, auth/cookie requirements, error codes) for **this phase only**.
3. **Context Pre-loading**: Include the Initial API Contract and a concise summary of the relevant skill constraints directly in each subagent's `Prompt` so subagents do not waste turns re-reading the same documentation.
4. **Human Review Gate**: Stop and ask the user before deleting existing files, adding new dependencies, or running destructive database resets.

### Wave 1: Parallel Foundation (Launch all 3 in ONE turn)
Invoke these 3 subagents **simultaneously** in a single turn (their file scopes do not overlap):
- `backend-model-engineer`: Build `models.py`, `admin.py`, and migrations.
- `frontend-api-engineer`: Build/sync `frontend/lib/` (API client, SSR/CSR helpers, refresh mutex, error normalizer, TypeScript types) against the Initial API Contract.
- `frontend-page-engineer`: Refactor target `frontend/components/` and `frontend/app/` to decouple from `frontend/lib/seed.ts` and add loading/error/empty states ready for live API hooks.

### Wave 2: Backend API Implementation & Contract Delta Sync
1. Once `backend-model-engineer` completes, invoke `backend-api-engineer` to implement serializers, views, permissions, throttles, and URLs using the real models and Initial API Contract.
2. If `backend-api-engineer` introduces any contract changes vs. the Initial API Contract, send the delta via `send_message` to `frontend-api-engineer` (and `frontend-page-engineer` if component props changed) to sync in parallel.

### Wave 3: Parallel Supervisor Audits (Launch both in ONE turn)
Invoke `backend-supervisor` and `frontend-supervisor` **simultaneously** in a single turn:
- Pass `backend-supervisor` the `conversationId`s of `backend-model-engineer`, `backend-api-engineer`, and `frontend-supervisor`.
- Pass `frontend-supervisor` the `conversationId`s of `frontend-api-engineer`, `frontend-page-engineer`, and `backend-supervisor`.
- Both supervisors audit their respective stacks in parallel and coordinate any cross-team mismatches directly via `send_message`.

### Step 4: Final Verification Gate (Orchestrator)
After both Supervisors sign off, run final verification commands (`python manage.py check`, global `python manage.py makemigrations --check --dry-run` across all apps, `python manage.py test <app>` against PostgreSQL when the DB container is available, and `npx tsc --noEmit` / `npm run build` in `frontend/`) and report verified results to the user.

---

## 3. Veto & Cross-Supervisor Conflict Protocol

### Intra-Team Veto (Max 2 Cycles)
- A Supervisor may reject a worker's output with a **Veto** citing exact file paths, line numbers, and the violated rule/skill, and wake the worker via `send_message` to fix only the cited issues.
- **Limit**: Maximum **2 veto/revision cycles** per worker per phase. If unresolved after 2 cycles, escalate to the Orchestrator.

### Cross-Team Negotiation (`frontend-supervisor` <-> `backend-supervisor`)
1. **Report**: `frontend-api-engineer` flags a suspected backend contract/endpoint issue to `frontend-supervisor`.
2. **Local Verification**: `frontend-supervisor` MUST inspect the actual backend and frontend files first to confirm the issue is real.
3. **Peer Message**: `frontend-supervisor` sends a structured message via `send_message` to `backend-supervisor` (endpoint, expected vs. actual behavior, file/line evidence).
4. **Backend Evaluation**: `backend-supervisor` inspects the backend implementation:
   - If the backend behavior is intentional and standard (e.g., security, normalization, or cookie design), `backend-supervisor` explains the rationale to `frontend-supervisor` so the frontend adapts.
   - If it is a genuine bug or missing contract requirement, `backend-supervisor` instructs `backend-model-engineer` / `backend-api-engineer` via `send_message` to fix it and notifies `frontend-supervisor` when ready.
5. **Deadlock Limit**: Maximum **2 back-and-forth rounds** between Supervisors. If unresolved, escalate to the **Orchestrator** with both sides' evidence. The Orchestrator arbitrates using `.agents/rules/` precedence (security-strictest option wins) or asks the user if it is a product/business decision.
