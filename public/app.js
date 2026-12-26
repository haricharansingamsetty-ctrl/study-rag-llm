const els = {
  corpusBadge: document.getElementById("corpusBadge"),
  subjectFilter: document.getElementById("subjectFilter"),
  notesInput: document.getElementById("notesInput"),
  uploadMsg: document.getElementById("uploadMsg"),
  promptModeSelect: document.getElementById("promptModeSelect"),
  toolSelect: document.getElementById("toolSelect"),
  topKRange: document.getElementById("topKRange"),
  topKVal: document.getElementById("topKVal"),
  mmrRange: document.getElementById("mmrRange"),
  mmrVal: document.getElementById("mmrVal"),
  budgetRange: document.getElementById("budgetRange"),
  budgetVal: document.getElementById("budgetVal"),
  providerSelect: document.getElementById("providerSelect"),
  apiKeyWrap: document.getElementById("apiKeyWrap"),
  apiKeyInput: document.getElementById("apiKeyInput"),
  tabChatBtn: document.getElementById("tabChatBtn"),
  tabEvalBtn: document.getElementById("tabEvalBtn"),
  chatView: document.getElementById("chatView"),
  evalView: document.getElementById("evalView"),
  chatFeed: document.getElementById("chatFeed"),
  welcomeCard: document.getElementById("welcomeCard"),
  chatForm: document.getElementById("chatForm"),
  queryInput: document.getElementById("queryInput"),
  sendBtn: document.getElementById("sendBtn"),
  runEvalBtn: document.getElementById("runEvalBtn"),
  evalSummary: document.getElementById("evalSummary"),
  evalTableWrap: document.getElementById("evalTableWrap")
};

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatAnswer(text) {
  return text
    .split("\n")
    .map((raw) => {
      const line = raw.trim();
      if (!line) return "";
      const safe = esc(line)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\[([a-z0-9-]+#c\d+(?:,\s*p\.\d+)?)\]/gi, '<span class="cite-inline">$1</span>');
      if (line.startsWith("- ")) return `<p style="padding-left:12px;">• ${safe.slice(2)}</p>`;
      return `<p>${safe}</p>`;
    })
    .join("");
}

async function loadCorpus() {
  const data = await fetch("/api/corpus").then((r) => r.json());
  els.corpusBadge.textContent = `${data.totalChunks} chunks`;
  const opts = ['<option value="All">All Subjects</option>'].concat(
    Object.entries(data.subjects).map(
      ([sub, cnt]) => `<option value="${esc(sub)}">${esc(sub)} (${cnt})</option>`
    )
  );
  els.subjectFilter.innerHTML = opts.join("");
}

els.notesInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  els.uploadMsg.textContent = `Ingesting ${file.name}...`;
  const reader = new FileReader();
  reader.onload = async () => {
    const base64Content = String(reader.result).split(",")[1] || "";
    const subject = els.subjectFilter.value === "All" ? "Uploaded Notes" : els.subjectFilter.value;
    const res = await fetch("/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, base64Content, subject })
    });
    const data = await res.json();
    els.uploadMsg.textContent = res.ok
      ? `Added ${data.chunksAdded} chunks from ${data.ingested}`
      : `Error: ${data.error}`;
    await loadCorpus();
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

function appendMsg(html) {
  els.welcomeCard?.classList.add("hidden");
  const div = document.createElement("div");
  div.className = "msg-wrap";
  div.innerHTML = html;
  els.chatFeed.appendChild(div);
  els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
}

async function ask(question) {
  const query = question.trim();
  if (!query) return;
  appendMsg(`<div class="msg-user">${esc(query)}</div>`);
  els.queryInput.value = "";
  els.sendBtn.disabled = true;
  els.sendBtn.textContent = "Thinking...";

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        subject: els.subjectFilter.value,
        promptMode: els.promptModeSelect.value,
        requestedTool: els.toolSelect.value,
        topK: Number(els.topKRange.value),
        mmrLambda: Number(els.mmrRange.value),
        maxTokens: Number(els.budgetRange.value),
        provider: els.providerSelect.value,
        apiKey: els.apiKeyInput.value
      })
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Request failed");

    const statusPill = d.grounded
      ? '<span class="pill ok">✓ Grounded in Study Corpus</span>'
      : '<span class="pill bad">! Refused (Insufficient Context)</span>';
    const faithPct = Math.round((d.verification?.faithfulness ?? 1) * 100);
    const citePct = Math.round((d.verification?.citationAccuracy ?? 0) * 100);

    const ctxCards = (d.citations || [])
      .map(
        (c) => `
      <div class="ctx-card">
        <strong>${esc(c.chunkId)} • ${esc(c.subject)} (p.${c.page})</strong>
        <div>Score ${c.score} | MMR ${c.mmrScore} | BM25 ${c.bm25} | Cos ${c.semanticCosine}</div>
        <div style="margin-top:4px;color:#475569;">${esc(c.text.slice(0, 180))}...</div>
      </div>`
      )
      .join("");

    const toolsHtml = (d.toolTrace || [])
      .map((t) => `<li><strong>${esc(t.tool)}</strong> (${t.latencyMs}ms): ${esc(t.summary)}</li>`)
      .join("");

    appendMsg(`
      <div class="msg-bot">
        <div class="meta-row">
          ${statusPill}
          <span class="pill">Prompt: ${esc(d.promptMode)}</span>
          <span class="pill">${esc(d.providerUsed)}</span>
          <span class="pill">Faithfulness: ${faithPct}%</span>
          <span class="pill">Citation Acc: ${citePct}%</span>
          <span class="pill">${d.latencyMs} ms</span>
        </div>
        ${d.fallbackNotice ? `<div class="notice">${esc(d.fallbackNotice)}</div>` : ""}
        <div class="bot-body">${formatAnswer(d.answer)}</div>
        ${
          ctxCards
            ? `<details class="inspector">
                <summary>Context Engineering Inspector (${d.contextStats.packedCount} chunks, ${d.contextStats.packedTokens}/${d.contextStats.maxTokens} tokens = ${d.contextStats.utilizationPct}%)</summary>
                <div class="ctx-grid">${ctxCards}</div>
              </details>`
            : ""
        }
        ${
          toolsHtml
            ? `<details class="inspector">
                <summary>Tool Integration &amp; Verification Trace (${d.toolTrace.length} calls)</summary>
                <ul style="margin:6px 0 0;padding-left:18px;">${toolsHtml}</ul>
              </details>`
            : ""
        }
        <details class="inspector">
          <summary>CO-STAR Prompt Inspector (${esc(d.promptPreview?.framework?.name || d.promptMode)})</summary>
          <pre class="prompt-pre">${esc(d.promptPreview?.systemPrompt || "")}</pre>
        </details>
      </div>`);
  } catch (err) {
    appendMsg(`<div class="msg-bot"><div class="notice">${esc(err.message)}</div></div>`);
  } finally {
    els.sendBtn.disabled = false;
    els.sendBtn.textContent = "Ask Copilot";
  }
}

els.topKRange.addEventListener("input", () => (els.topKVal.textContent = els.topKRange.value));
els.mmrRange.addEventListener("input", () => (els.mmrVal.textContent = els.mmrRange.value));
els.budgetRange.addEventListener("input", () => (els.budgetVal.textContent = els.budgetRange.value));
els.providerSelect.addEventListener("change", () =>
  els.apiKeyWrap.classList.toggle("hidden", els.providerSelect.value === "local")
);

document.querySelectorAll(".starter").forEach((b) =>
  b.addEventListener("click", () => ask(b.getAttribute("data-q")))
);

els.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  ask(els.queryInput.value);
});

els.queryInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    ask(els.queryInput.value);
  }
});

els.tabChatBtn.addEventListener("click", () => {
  els.tabChatBtn.classList.add("active");
  els.tabEvalBtn.classList.remove("active");
  els.chatView.classList.remove("hidden");
  els.evalView.classList.add("hidden");
});

els.tabEvalBtn.addEventListener("click", () => {
  els.tabEvalBtn.classList.add("active");
  els.tabChatBtn.classList.remove("active");
  els.evalView.classList.remove("hidden");
  els.chatView.classList.add("hidden");
});

els.runEvalBtn.addEventListener("click", async () => {
  els.runEvalBtn.disabled = true;
  els.runEvalBtn.textContent = "Running Benchmark...";
  try {
    const data = await fetch("/api/eval").then((r) => r.json());
    const s = data.summary;
    els.evalSummary.innerHTML = `
      <div class="eval-stat"><strong>${s.passedCases} / ${s.totalCases}</strong><span>Cases Passed</span></div>
      <div class="eval-stat"><strong>${Math.round(s.avgContextPrecision * 100)}%</strong><span>Avg Context Precision</span></div>
      <div class="eval-stat"><strong>${Math.round(s.avgContextRecall * 100)}%</strong><span>Avg Context Recall</span></div>
      <div class="eval-stat"><strong>${Math.round(s.avgFaithfulness * 100)}%</strong><span>Avg Faithfulness</span></div>
      <div class="eval-stat"><strong>${Math.round(s.avgCitationAccuracy * 100)}%</strong><span>Citation Validity</span></div>
      <div class="eval-stat"><strong>${Math.round(s.adversarialRefusalAccuracy * 100)}%</strong><span>Adversarial Refusal</span></div>
    `;
    els.evalTableWrap.innerHTML = `
      <table>
        <thead>
          <tr><th>ID</th><th>Type</th><th>Query</th><th>Recall</th><th>Faithfulness</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${data.cases
            .map(
              (c) => `
            <tr>
              <td><code>${esc(c.id)}</code></td>
              <td>${esc(c.type)}</td>
              <td>${esc(c.query)}</td>
              <td>${Math.round((c.contextRecall ?? 1) * 100)}%</td>
              <td>${Math.round((c.faithfulness ?? 1) * 100)}%</td>
              <td><span class="pill ${c.passed ? "ok" : "bad"}">${c.passed ? "PASS" : "FAIL"}</span></td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>`;
  } finally {
    els.runEvalBtn.disabled = false;
    els.runEvalBtn.textContent = "Run 10-Case Evaluation";
  }
});

loadCorpus();
