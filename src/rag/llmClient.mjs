import { tokenize } from "./contextEngine.mjs";
import { buildStructuredPrompt } from "./prompts.mjs";
import { TOOL_DEFINITIONS, detectRequestedTools, executeTool } from "./tools.mjs";

export function isInsufficientContext(query, packedChunks) {
  if (!packedChunks.length) return true;
  const top = packedChunks[0];
  const qToks = tokenize(query);
  const allCtxTokens = new Set(packedChunks.flatMap((c) => tokenize(`${c.subject} ${c.section} ${c.text}`)));
  const directHits = qToks.filter((t) => allCtxTokens.has(t)).length;
  if (top.score < 0.16) return true;
  if (qToks.length >= 2 && directHits === 0 && top.score < 0.30) return true;
  return false;
}

function buildLocalGroundedAnswer(query, mode, packedChunks, toolResults) {
  const qToks = new Set(tokenize(query));
  const candidates = [];
  const seen = new Set();

  for (const ch of packedChunks) {
    const lines = ch.text.split(/\n+|(?<=[.!?])\s+/);
    for (const raw of lines) {
      const s = raw.replace(/^[-*\d.)\s]+/, "").trim();
      if (s.length < 24) continue;
      const key = s.toLowerCase().replace(/\W+/g, "").slice(0, 75);
      if (seen.has(key)) continue;
      seen.add(key);
      const sToks = tokenize(s);
      const hitRatio = sToks.length ? sToks.filter((t) => qToks.has(t)).length / Math.max(1, qToks.size) : 0;
      candidates.push({
        score: ch.score * 0.65 + hitRatio * 0.9,
        text: s,
        cite: `[${ch.chunkId}, p.${ch.page}]`
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = candidates.slice(0, 6);

  const blocks = [];
  if (mode === "socratic") {
    blocks.push(
      `**Guided Socratic Check**\n- Think first: Why does ${packedChunks[0].section} matter before jumping to edge cases? [${packedChunks[0].chunkId}, p.${packedChunks[0].page}]`
    );
    blocks.push(
      `**Grounded Clues from Your Study Notes**\n` + picked.map((p) => `- ${p.text} ${p.cite}`).join("\n")
    );
    blocks.push(`**Active Recall Prompt**\n- Try deriving the rule or trade-off in your own words using ${picked[0]?.cite || "[notes]"}.`);
  } else if (mode === "exam") {
    blocks.push(
      `**High-Yield Exam & Viva Points (${packedChunks[0].subject})**\n` +
        picked.map((p) => `- ${p.text} ${p.cite}`).join("\n")
    );
  } else {
    blocks.push(
      `**Core Concept & First-Principles Explanation (${packedChunks[0].subject})**\n` +
        picked.slice(0, 3).map((p) => `- ${p.text} ${p.cite}`).join("\n")
    );
    if (picked.length > 3) {
      blocks.push(
        `**Key Mechanisms, Formulas & Edge Cases**\n` +
          picked.slice(3).map((p) => `- ${p.text} ${p.cite}`).join("\n")
      );
    }
  }

  for (const t of toolResults) {
    if (t.tool === "generate_quiz_mcqs" && t.output?.mcqs?.length) {
      blocks.push(
        `**Practice Quiz (${t.output.mcqs.length} MCQs)**\n` +
          t.output.mcqs
            .map((m, i) => `${m.question}\n  - Answer: ${m.options[m.correctIndex]} ${m.citation}`)
            .join("\n")
      );
    } else if (t.tool === "create_flashcards" && t.output?.flashcards?.length) {
      blocks.push(
        `**Active-Recall Flashcards**\n` +
          t.output.flashcards.map((f) => `- **Q:** ${f.front} → **A:** ${f.back}`).join("\n")
      );
    } else if (t.tool === "evaluate_math_complexity" && t.output?.result !== undefined) {
      blocks.push(`**Verified Calculation**\n- \`${t.output.expression}\` = **${t.output.result}**`);
    }
  }

  return blocks.join("\n\n");
}

async function callRemoteLLM({ provider, apiKey, model, promptObj, packedChunks, toolTrace }) {
  if (provider === "gemini") {
    const chosen = model || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${chosen}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: promptObj.systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: promptObj.userPrompt }] }],
        tools: [{ functionDeclarations: TOOL_DEFINITIONS.filter((t) => t.name !== "verify_grounding") }],
        generationConfig: { temperature: 0.1 }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    const fnCall = parts.find((p) => p.functionCall)?.functionCall;
    if (fnCall) {
      const exec = executeTool(fnCall.name, fnCall.args || {}, packedChunks);
      toolTrace.push(exec);
      const followRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: promptObj.systemPrompt }] },
          contents: [
            { role: "user", parts: [{ text: promptObj.userPrompt }] },
            { role: "model", parts: [{ functionCall: fnCall }] },
            { role: "user", parts: [{ functionResponse: { name: fnCall.name, response: exec.output } }] }
          ],
          generationConfig: { temperature: 0.1 }
        })
      });
      if (followRes.ok) {
        const followData = await followRes.json();
        const text = followData.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join("\n").trim();
        if (text) return { text, modelUsed: `Gemini (${chosen} + Tool Calling)` };
      }
    }
    const text = parts.map((p) => p.text).filter(Boolean).join("\n").trim();
    if (!text) throw new Error("Empty Gemini response");
    return { text, modelUsed: `Gemini (${chosen})` };
  }

  if (provider === "openai" || provider === "groq") {
    const endpoint =
      provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
    const chosen = model || (provider === "groq" ? "llama-3.3-70b-versatile" : "gpt-4o-mini");
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };
    const messages = [
      { role: "system", content: promptObj.systemPrompt },
      { role: "user", content: promptObj.userPrompt }
    ];
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: chosen,
        temperature: 0.1,
        messages,
        tools: TOOL_DEFINITIONS.filter((t) => t.name !== "verify_grounding").map((t) => ({
          type: "function",
          function: t
        }))
      })
    });
    if (!res.ok) throw new Error(`${provider.toUpperCase()} HTTP ${res.status}`);
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (msg?.tool_calls?.length) {
      const tc = msg.tool_calls[0];
      let args = {};
      try {
        args = JSON.parse(tc.function.arguments || "{}");
      } catch {}
      const exec = executeTool(tc.function.name, args, packedChunks);
      toolTrace.push(exec);
      const res2 = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: chosen,
          temperature: 0.1,
          messages: [
            ...messages,
            msg,
            { role: "tool", tool_call_id: tc.id, content: JSON.stringify(exec.output) }
          ]
        })
      });
      if (res2.ok) {
        const d2 = await res2.json();
        const txt2 = d2.choices?.[0]?.message?.content?.trim();
        if (txt2) return { text: txt2, modelUsed: `${provider.toUpperCase()} (${chosen} + Tool Calling)` };
      }
    }
    const text = msg?.content?.trim();
    if (!text) throw new Error(`Empty ${provider} response`);
    return { text, modelUsed: `${provider.toUpperCase()} (${chosen})` };
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

export async function runStudyCopilot(
  kb,
  {
    query,
    subject = "All",
    promptMode = "feynman",
    provider = "local",
    apiKey = "",
    model = "",
    topK = 5,
    mmrLambda = 0.72,
    maxTokens = 1600,
    requestedTool = "auto"
  }
) {
  const tStart = performance.now();
  const retrieval = kb.retrieveContext(query, { subject, topK, mmrLambda, maxTokens });
  const packed = retrieval.packed;

  if (isInsufficientContext(query, packed)) {
    return {
      query,
      grounded: false,
      promptMode,
      providerUsed: "Strict Grounding Guardrail",
      fallbackNotice: null,
      answer:
        "INSUFFICIENT_CONTEXT: The current study corpus does not contain verified material covering this question. Upload relevant notes (.md, .txt, or .pdf) or switch subject filters.",
      citations: [],
      contextStats: retrieval.stats,
      prunedChunks: retrieval.pruned,
      toolTrace: [],
      promptPreview: buildStructuredPrompt({ query, mode: promptMode, packedChunks: [], toolResults: [] }),
      verification: { faithfulness: 1, citationAccuracy: 1, totalCitations: 0, validCitations: 0 },
      latencyMs: Number((performance.now() - tStart).toFixed(2))
    };
  }

  const toolTrace = [];
  const plannedTools = detectRequestedTools(query, requestedTool);
  for (const plan of plannedTools) {
    toolTrace.push(executeTool(plan.name, plan.args, packed));
  }

  const promptObj = buildStructuredPrompt({
    query,
    mode: promptMode,
    packedChunks: packed,
    toolResults: toolTrace
  });

  const resolvedKey =
    (apiKey || "").trim() ||
    (provider === "gemini"
      ? process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ""
      : provider === "openai"
      ? process.env.OPENAI_API_KEY || ""
      : provider === "groq"
      ? process.env.GROQ_API_KEY || ""
      : "");

  let answer = "";
  let providerUsed = "Local Grounded Synthesizer (Zero-Key Mode)";
  let fallbackNotice = null;

  if (provider !== "local" && resolvedKey) {
    try {
      const remote = await callRemoteLLM({
        provider,
        apiKey: resolvedKey,
        model,
        promptObj,
        packedChunks: packed,
        toolTrace
      });
      answer = remote.text;
      providerUsed = remote.modelUsed;
    } catch (err) {
      answer = buildLocalGroundedAnswer(query, promptMode, packed, toolTrace);
      fallbackNotice = `Remote ${provider} call fell back to Local Grounded Mode (${err.message}).`;
    }
  } else {
    answer = buildLocalGroundedAnswer(query, promptMode, packed, toolTrace);
    if (provider !== "local" && !resolvedKey) {
      fallbackNotice = `No API key supplied for ${provider}; ran Local Grounded Mode cleanly.`;
    }
  }

  const verifyStep = executeTool("verify_grounding", { answer }, packed);
  toolTrace.push(verifyStep);

  return {
    query,
    grounded: !answer.startsWith("INSUFFICIENT_CONTEXT"),
    promptMode,
    providerUsed,
    fallbackNotice,
    answer,
    citations: packed,
    contextStats: retrieval.stats,
    prunedChunks: retrieval.pruned,
    toolTrace,
    promptPreview: {
      framework: promptObj.framework,
      systemPrompt: promptObj.systemPrompt,
      userPromptPreview: promptObj.userPrompt.slice(0, 700)
    },
    verification: verifyStep.output,
    latencyMs: Number((performance.now() - tStart).toFixed(2))
  };
}
