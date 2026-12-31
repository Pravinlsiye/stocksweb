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
Settings and select **Load available models**. Gemini keys are also kept only
in browser local storage and Gemini is not required to copy or edit the prompt.

The Agent prompt suffix can be edited in Settings. The concise three-point
format is the default, and custom text is saved in browser local storage.
Gemini model options include short API descriptions when descriptions are
available from Google.

## SolidJS structure

- `src/App.jsx`: application shell
- `src/state/createStocksState.js`: API, job, settings, and report state
- `src/components/AgentPromptPanel.jsx`: Gemini model selection, editable stock prompt, and AI response panel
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
- `npm run test:e2e`: Playwright end-to-end tests

GitHub Pages is HTTPS-only. The API URL must also use HTTPS; browser mixed
content requests from HTTP APIs are blocked.
