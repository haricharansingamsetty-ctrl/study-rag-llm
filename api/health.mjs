import { getSharedKB } from "../src/rag/store.mjs";

export default async function handler(req, res) {
  const kb = getSharedKB();
  res.status(200).json({
    status: "ok",
    app: "ScholarRAG Study Copilot",
    documents: kb.documents.length,
    chunks: kb.chunks.length
  });
}
