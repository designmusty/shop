# Swiss Marketplace

Swiss multi-store digital marketplace and delivery platform.

> Phase 1 — Foundation. See `PROJECT_STATE.md` for current status.

## Requirements

- Node.js >= 20
- npm >= 10
- Docker (for local PostgreSQL in later batches)

## Setup

```bash
npm install
```

## Verification Commands (Batch 1)

Run all of the following and report results before continuing to Batch 2:

```bash
# 1. Install dependencies — should complete with zero errors
npm install

# 2. Dev server — should start on http://localhost:3000 and render the placeholder page
npm run dev

# 3. Production build — should complete with zero errors, emit .next/standalone/
npm run build

# 4. Lint — should pass with zero errors
npm run lint

# 5. TypeScript check — should pass with zero errors
npm run typecheck
```

### Expected results for Batch 1

- `npm install` succeeds; `package-lock.json` is generated
- `npm run dev` shows the page at `http://localhost:3000` with title "Swiss Marketplace" and text "Phase 1 foundation in progress."
- `npm run build` produces `.next/` including `.next/standalone/` (proves portability)
- `npm run lint` outputs `✔ No ESLint warnings or errors`
- `npm run typecheck` exits 0 with no output

## What's NOT here yet

This is Batch 1. Database, auth, i18n, and PWA come in later batches.
See `PROJECT_STATE.md` for the full roadmap.
