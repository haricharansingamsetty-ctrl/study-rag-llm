import { extractTextFromUpload } from "../src/rag/corpus.mjs";
import { getSharedKB } from "../src/rag/store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const { filename, base64Content, subject = "Uploaded Notes" } = req.body || {};
    if (!filename || !base64Content) {
      res.status(400).json({ error: "filename and base64Content are required." });
      return;
    }
    const pages = extractTextFromUpload(filename, base64Content);
    const kb = getSharedKB();
    const docId = `upload-${filename.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    let totalAdded = 0;
    for (const p of pages) {
      totalAdded += kb.addDocument({
        docId: `${docId}-p${p.page}`,
        docTitle: filename,
        subject,
        page: p.page,
        content: p.text
      });
    }
    res.status(200).json({
      ingested: filename,
      subject,
      chunksAdded: totalAdded,
      totalDocuments: kb.documents.length,
      totalChunks: kb.chunks.length
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}
