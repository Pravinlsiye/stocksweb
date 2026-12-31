# StocksWeb

SolidJS web interface for the StocksAOI API.

The deployed site is available at
https://pravinlsiye.github.io/stocksweb/.

## Run locally

Install dependencies and run the Vite development server:

```powershell
npm install
npm run dev
```

Open `http://localhost:8080`, then open Settings and enter the API key.
The API endpoint defaults to `https://api.y2ksaas.com` and can be changed in Settings.
The Stocks API key and optional Gemini API key are stored in browser local
storage so they can be reused on the next visit.

To use the live Gemini agent panel, enter a Google AI Studio API key in
Settings and select **Verify Gemini models**. Gemini keys are kept in browser
local storage. A key is not required to copy a report prompt or edit its instructions.

## Workspace

- Use **Watchlist** to find, add or sync symbols. The behind-only filter compares
  each symbol's last saved bar with the latest in the catalog. Press `/` to edit
  the command row; typing alone does not redirect a running monitor.
- Choose **Intraday**, **Next session** or **Next bar beta** to run a report.
  Arrow keys, Home and End move between tabs; Enter or Space activates one.
  Each mode keeps its report. Companion weekday results expand below the primary call.
- **Movers** scans automatically. Expand **Filters** to edit thresholds and
  defaults. Sort or page through results and use **Monitor 1m** even for a
  symbol not yet in the watchlist. Movers compares prices with the previous
  close; Intraday and Monitor show movement from the session open.
- **Monitor** shows the latest signal or tracked position. Editing an existing
  position preserves its tracking start. **Stop tracking** only removes the
  local record; StocksWeb never places an order.
- Both live modes allow a manual refresh. Automatic requests wait for the prior
  request to finish, pause in background tabs or on market close, and retry at
  the selected interval after errors. The last good snapshot stays marked as
  stale until recovery. Select **Paused** to use manual refresh only.
- Open **Activity** for jobs and **Settings** for theme, version and saved
  review instructions. **Gemini review** starts collapsed. The review uses
  the displayed report rather than the input draft. Chat and news have
  independent visibility preferences.

## SolidJS structure

- `src/App.jsx`: application shell
- `src/state/createStocksState.js`: API, job, settings, and report state
- `src/state/livePolling.js`: shared XState v5 logic with a separate actor for Movers and Monitor
- `src/state/monitorSlice.js`, `src/state/scannerSlice.js`: request payloads, positions, alerts and filters
- `src/components/AgentPromptPanel.jsx`: Gemini model selection, report prompt and chat
- `src/components/`: independent UI panels and dialogs
- `src/components/JobReports.jsx`: stock report rendering
- `src/api/stocksClient.js`: Stocks API request handling
- `src/api/geminiClient.js`: Gemini REST client

## Product and UI guidance

- `PRODUCT.md` records the app's audience, purpose, and design principles.
- `DESIGN.md` documents the current workspace layout, typography, palette, and interaction rules.
- `.cursor/skills/singularity-ui/SKILL.md` contains the user-provided UI guidance as text only. Its external references, assets, scripts, and plugin hooks are not bundled.

## Checks

- `npm test`: unit and state tests
- `npm run build`: production build
- `npm run build:site`: Pages build (CI sets `VITE_BASE=/stocksweb/`)
- `npm run test:e2e`: Chromium end-to-end tests using intercepted API fixtures and the list reporter

GitHub Pages is HTTPS-only. The API URL must also use HTTPS; browser mixed
content requests from HTTP APIs are blocked.
