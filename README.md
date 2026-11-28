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
The API endpoint is fixed to `https://api.y2ksaas.com`.
The API key is kept only in memory and is not persisted.

GitHub Pages is HTTPS-only. The API URL must also use HTTPS; browser mixed
content requests from HTTP APIs are blocked.
