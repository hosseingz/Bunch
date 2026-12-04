---
name: docker-dev-troubleshooting
description: Quick debugging and workflow checklist for Bunch Dockerized Django + Next.js development (migrations with RUN_BOOTSTRAP=0, lockfile sync for npm ci, container rebuilds after dependency changes, and offline build checks).
---

# Docker & Dev Troubleshooting Checklist (Bunch)

Use this checklist whenever modifying dependencies, Django models, or Next.js packages in the Dockerized Bunch stack.

## 1. Rebuild Containers After Dependency Changes
- **Trigger**: Any addition or update in `backend/requirements.txt` or `frontend/package.json`.
- **Symptom**: `ModuleNotFoundError` (e.g., `No module named 'jwt'`) or missing JS package at runtime/build.
- **Action**: Always rebuild affected images before starting the stack:
  ```bash
  docker compose build backend frontend
  ```

## 2. Generating Django Migrations Without Entrypoint Bootstrap (`RUN_BOOTSTRAP=0`)
- **Trigger**: Any change to `models.py` or adding a new Django app inside `backend/apps/`.
- **Why**: Host Python may lack container dependencies (`django-environ`), while `backend/entrypoint.sh` runs `collectstatic` and `migrate` by default (`RUN_BOOTSTRAP=1`), which fails if a new app has no `0001_initial.py` yet (`ValueError: Dependency on app with no migrations`).
- **Action**: Always remind the user to generate migrations with bootstrap disabled, then start the stack:
  ```bash
  docker compose run --rm -e RUN_BOOTSTRAP=0 backend python manage.py makemigrations <app_name>
  docker compose up -d
  ```

## 3. Syncing `frontend/package-lock.json` for `npm ci` in Docker
- **Trigger**: Installing or updating npm packages in `frontend/` (especially when migrating from `bun.lock` or an existing `node_modules`).
- **Symptom**: `frontend/Dockerfile` fails during `npm ci` with `npm error code EUSAGE` (`package.json` and `package-lock.json` out of sync, e.g., `ajv` / `json-schema-traverse`).
- **Action**: Regenerate and verify the lockfile before building Docker:
  ```bash
  cd frontend
  npm install --package-lock-only
  npm ci --dry-run
  ```

## 4. Handling `InconsistentMigrationHistory` on `AUTH_USER_MODEL`
- **Symptom**: `django.db.migrations.exceptions.InconsistentMigrationHistory: Migration admin.0001_initial is applied before its dependency users.0001_initial`.
- **Local Dev**: With user approval, reset the local database volume so migrations apply in dependency order:
  ```bash
  docker compose down -v
  docker compose up -d
  ```
- **Production**: Never drop volumes. Back up with `pg_dump`, migrate user data and foreign keys safely, and align `django_migrations`.

## 5. Offline / Sandbox Frontend Verification (`next/font`)
- **Symptom**: `npm run build` fails in offline/sandboxed environments when `next/font/google` tries to fetch `Space Grotesk`, `Inter`, or `JetBrains Mono`.
- **Action**: Run `npx tsc --noEmit` in `frontend/` for fast offline type verification, and verify full `npm run build` in a network-enabled or Docker build environment.

