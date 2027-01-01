import { apiRequest } from "../api/stocksClient.js";

export async function addSymbolToCatalog(deps, symbol) {
  const normalized = String(symbol || "").trim().toUpperCase();
  try {
    const stock = await apiRequest(deps.key().trim(), "/stocks", {
      method: "POST",
      signal: deps.signal,
      body: JSON.stringify({ symbol: normalized }),
    });
    deps.signal?.throwIfAborted();
    deps.setSymbols((current) => [...new Set([...current, stock.symbol])].sort());
    deps.rememberSymbol(stock.symbol);
    void deps.refreshCatalog();
    return { status: "added", stock };
  } catch (error) {
    deps.signal?.throwIfAborted();
    if (error?.status === 409) {
      deps.setSymbols((current) => [...new Set([...current, normalized])].sort());
      return { status: "exists", symbol: normalized };
    }
    throw error;
  }
}
