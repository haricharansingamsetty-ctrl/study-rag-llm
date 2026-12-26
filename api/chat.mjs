import { runStudyCopilot } from "../src/rag/llmClient.mjs";
import { getSharedKB } from "../src/rag/store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const body = req.body || {};
    const query = String(body.query || "").trim();
    if (query.length < 2) {
      res.status(400).json({ error: "Query must be at least 2 characters." });
      return;
    }
    const kb = getSharedKB();
    const result = await runStudyCopilot(kb, {
      query,
      subject: body.subject || "All",
      promptMode: body.promptMode || "feynman",
      provider: body.provider || "local",
      apiKey: body.apiKey || "",
      model: body.model || "",
      topK: Number(body.topK || 5),
      mmrLambda: Number(body.mmrLambda ?? 0.72),
      maxTokens: Number(body.maxTokens || 1600),
      requestedTool: body.requestedTool || "auto"
    });
    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
