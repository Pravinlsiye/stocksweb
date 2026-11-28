import { createMemo, createSignal, Show } from "solid-js";

function jsonForPrompt(value) {
  return JSON.stringify(value, null, 2).slice(0, 16000);
}

export default function AgentPromptPanel(props) {
  const state = props.state;
  const [copyStatus, setCopyStatus] = createSignal("");

  const prompt = createMemo(() => [
    "Act as an educational market-analysis agent.",
    "Use only the supplied stock-analysis response and verify any latest news from recent, reputable sources.",
    "Do not invent data, prices, filings, catalysts, or certainty.",
    "",
    "Please provide:",
    "1. A short key interpretation.",
    "2. Latest relevant news and its possible market impact.",
    "3. Bullish evidence.",
    "4. Bearish evidence.",
    "5. Main risks and invalidation levels.",
    "6. A clear watch-plan for confirmation or avoidance.",
    "7. Source links for every recent-news claim.",
    "8. A short disclaimer that this is not personalized financial advice.",
    "",
    "Stock-analysis response:",
    jsonForPrompt({
      symbol: state.symbol(),
      analysis_type: state.analysisType(),
      results: state.jobResults(),
    }),
  ].join("\n"));

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt());
      setCopyStatus("Copied");
      window.setTimeout(() => setCopyStatus(""), 1800);
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  return (
    <section class="ai-panel agent-prompt-panel" aria-labelledby="agentPromptTitle">
      <div class="section-heading compact">
        <div>
          <p class="section-kicker">Agent chat</p>
          <h2 id="agentPromptTitle">Latest stock response prompt</h2>
        </div>
        <button class="button secondary-button copy-button" type="button" onClick={copyPrompt}>
          {copyStatus() || "Copy prompt"}
        </button>
      </div>
      <label class="agent-prompt-label" for="agentPrompt">Prompt to paste into an agent chat</label>
      <textarea id="agentPrompt" class="agent-prompt" rows="12" readonly value={prompt()} />
      <p class="key-note">
        Includes the selected stock, analysis type, and full latest job response. Paste into an agent that can search recent market news.
      </p>
    </section>
  );
}
