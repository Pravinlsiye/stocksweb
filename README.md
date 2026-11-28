# StocksWeb

Static web interface for the StocksAOI API.

The deployed site is available at
https://pravinlsiye.github.io/stocksweb/.

## Run locally

Serve this folder with any static server, for example:

```powershell
python -m http.server 8080
```

Open `http://localhost:8080`, then enter the API URL and API key in the
Connection panel. The API key is kept only in memory and is not persisted.

GitHub Pages is HTTPS-only. The API URL must also use HTTPS; browser mixed
content requests from HTTP APIs are blocked.
