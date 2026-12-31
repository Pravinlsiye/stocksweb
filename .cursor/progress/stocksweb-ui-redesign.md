# StocksWeb UI redesign

## Confirmed scope

- Preserve all current StocksWeb capabilities.
- Redesign for an individual NSE trader using the app throughout the day.
- Prioritize precise, calm, high-trust presentation, responsive layouts, keyboard use, and reduced motion.
- Add dedicated E2E journeys across every current feature area.
- Open a PR with a few screenshots in its description. Do not merge.
- Keep the SolidJS/Vite stack. The user approved one local font dependency: `@fontsource-variable/geist`.

## Completed

- Created `feat/modernize-stocksweb-ui` from current `origin/main`.
- Added `PRODUCT.md` from the confirmed product brief.
- Added the user-provided Singularity UI skill text without its plugin hooks, scripts, references, or assets.
- Added the approved self-hosted Geist variable font package.
- Added the Geist OFL license to `public/licenses/`.
- Updated `README.md`: corrected the configurable API endpoint and linked product/UI guidance and test commands.
- Ran `npx ui-skills start`, `categories`, `list --category motion`, and `get baseline-ui`.
- Read the Singularity intake, taste, direction, Swiss Minimal, and checklist references as read-only.
- Baseline: `npm test` 24 passed, Playwright 47 passed, `npm run build` passed.

## Decisions

- Singularity skill package install was skipped after its CLI reported three critical Snyk findings and a hook warning. Use the user-provided text copy only; do not run its scripts.
- Use existing app tokens and primitives where they support the confirmed usability goals.
- Use Geist with a local fallback; no runtime Google Fonts request.
- Feature parity is independent of which E2E journeys are added: all existing capabilities remain.
- Do not run external Singularity scripts because their package install was audit-blocked.

## Contract note revision

- The approved full-width decision-first references supersede the rail layout. Keep Watchlist in a sheet and move theme/version to Settings.
- Verified backend report order, price bases, tracked-position semantics, cancellation status and saved-view clearing against read-only API source.
- Verified the existing XState 5.33.5 npm install, lock and exported actor/test APIs. Shared polling now owns request parameters, active invocation, retry delay, pauses, snapshots and errors for each live mode.
- Finished the contract-note layout and keyboard controls, shared price ladders, compact Movers filters and results, position editor, chart, report ordering, Activity and review context.
- Validated locally: 31 unit tests and 106 Chromium journeys without retries, production and Pages builds, editor diagnostics and whitespace checks. Browser tests use intercepted requests, not live trading or Gemini services.
- Inspected light and dark screenshots at 1440, 1280, 1024, 960, 768, 390 and 320px. The Intraday plan ended at 440px on desktop and 672px on phone. Screenshots remain outside the repository for the PR description.
