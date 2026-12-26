import { getSharedKB } from "../src/rag/store.mjs";
import { PROMPT_MODES } from "../src/rag/prompts.mjs";
import { TOOL_DEFINITIONS } from "../src/rag/tools.mjs";

export default async function handler(req, res) {
  const kb = getSharedKB();
  res.status(200).json({
    documents: kb.documents,
    totalChunks: kb.chunks.length,
    subjects: kb.getSubjects(),
    promptModes: Object.values(PROMPT_MODES),
    tools: TOOL_DEFINITIONS.map((t) => ({ name: t.name, description: t.description }))
  });
}
