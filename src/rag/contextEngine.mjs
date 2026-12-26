import { STUDY_CORPUS } from "./corpus.mjs";

const STOPWORDS = new Set([
  "the", "is", "are", "was", "were", "a", "an", "and", "or", "for", "of", "to",
  "in", "on", "at", "by", "with", "from", "about", "what", "why", "how", "when",
  "where", "which", "who", "whom", "can", "do", "does", "did", "please", "explain",
  "tell", "me", "give", "be", "been", "being", "have", "has", "had", "this", "that",
  "these", "those", "it", "its", "as", "into", "their", "they", "them", "you", "your"
]);

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9_+-]{2,}/g) || []).filter((t) => !STOPWORDS.has(t));
}

export function estimateTokens(text) {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Structure-aware hierarchical chunking with sliding overlap.
 * Preserves section headings so context stays semantically intact.
 */
export function chunkDocument(doc, { chunkSize = 460, overlap = 85 } = {}) {
  const sections = doc.content.split(/\n(?=# )/);
  const chunks = [];
  let chunkCounter = 0;

  for (const sec of sections) {
    const lines = sec.trim().split("\n");
    const headingMatch = lines[0]?.match(/^#+\s+(.+)$/);
    const sectionHeading = headingMatch ? headingMatch[1].trim() : "General Notes";
    const body = (headingMatch ? lines.slice(1).join("\n") : sec).trim();
    if (!body) continue;

    const paragraphs = body.split(/\n+/).map((p) => p.trim()).filter(Boolean);
    let buffer = "";

    const flush = (text) => {
      const clean = text.trim();
      if (clean.length < 25) return;
      chunkCounter += 1;
      chunks.push({
        chunkId: `${doc.docId}#c${chunkCounter}`,
        docId: doc.docId,
        docTitle: doc.docTitle,
        subject: doc.subject || "Uploaded Notes",
        section: sectionHeading,
        page: doc.page || 1,
        tokens: estimateTokens(clean),
        text: clean
      });
    };

    for (const para of paragraphs) {
      if ((buffer + "\n" + para).length <= chunkSize) {
        buffer = buffer ? `${buffer}\n${para}` : para;
      } else {
        if (buffer) {
          flush(buffer);
          const tail = buffer.slice(-overlap);
          const spaceIdx = tail.indexOf(" ");
          const cleanTail = spaceIdx > 0 ? tail.slice(spaceIdx + 1) : tail;
          buffer = `${cleanTail}\n${para}`.trim();
        } else {
          for (let i = 0; i < para.length; i += chunkSize - overlap) {
            flush(para.slice(i, i + chunkSize));
          }
          buffer = "";
        }
      }
    }
    if (buffer) flush(buffer);
  }
  return chunks;
}

function charTrigrams(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ");
  const counts = new Map();
  for (let i = 0; i <= clean.length - 3; i++) {
    const tri = clean.slice(i, i + 3);
    counts.set(tri, (counts.get(tri) || 0) + 1);
  }
  return counts;
}

function cosineMaps(mapA, mapB) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of mapA.values()) normA += v * v;
  for (const v of mapB.values()) normB += v * v;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  for (const [k, v] of mapA.entries()) {
    if (mapB.has(k)) dot += v * mapB.get(k);
  }
  return dot / denom;
}

export class StudyKnowledgeBase {
  constructor(initialDocs = STUDY_CORPUS) {
    this.documents = [];
    this.chunks = [];
    this.idf = new Map();
    for (const d of initialDocs) {
      this.addDocument(d, false);
    }
    this.rebuildStats();
  }

  addDocument(doc, rebuild = true) {
    this.documents = this.documents.filter((d) => d.docId !== doc.docId);
    this.chunks = this.chunks.filter((c) => c.docId !== doc.docId);
    const createdChunks = chunkDocument(doc);
    this.documents.push({
      docId: doc.docId,
      docTitle: doc.docTitle,
      subject: doc.subject || "Uploaded Notes",
      page: doc.page || 1,
      chunkCount: createdChunks.length
    });
    for (const ch of createdChunks) {
      const termList = tokenize(`${ch.subject} ${ch.section} ${ch.text}`);
      const tf = new Map();
      for (const t of termList) tf.set(t, (tf.get(t) || 0) + 1);
      this.chunks.push({
        ...ch,
        tf,
        len: termList.length || 1,
        trigrams: charTrigrams(`${ch.section} ${ch.text}`)
      });
    }
    if (rebuild) this.rebuildStats();
    return createdChunks.length;
  }

  rebuildStats() {
    const N = this.chunks.length || 1;
    const df = new Map();
    let totalLen = 0;
    for (const ch of this.chunks) {
      totalLen += ch.len;
      for (const term of ch.tf.keys()) {
        df.set(term, (df.get(term) || 0) + 1);
      }
    }
    this.avgLen = totalLen / N;
    this.idf = new Map();
    for (const [term, count] of df.entries()) {
      this.idf.set(term, Math.log(1 + (N - count + 0.5) / (count + 0.5)));
    }
  }

  getSubjects() {
    const counts = {};
    for (const ch of this.chunks) {
      counts[ch.subject] = (counts[ch.subject] || 0) + 1;
    }
    return counts;
  }

  /**
   * Hybrid BM25 + N-gram Semantic Cosine + Reciprocal Rank Fusion (RRF)
   * followed by Maximal Marginal Relevance (MMR) diversity reranking & Token-Budget Packing.
   */
  retrieveContext(query, { subject = "All", topK = 5, mmrLambda = 0.72, maxTokens = 1600 } = {}) {
    const qTerms = tokenize(query);
    const qTri = charTrigrams(query);
    const k1 = 1.5;
    const b = 0.75;

    const candidates = this.chunks.filter((ch) => subject === "All" || ch.subject === subject);
    if (!candidates.length) {
      return { packed: [], pruned: [], stats: { candidateCount: 0, packedTokens: 0, maxTokens, utilizationPct: 0 } };
    }

    const scored = candidates.map((ch) => {
      let bm25 = 0;
      let exactHits = 0;
      for (const term of qTerms) {
        const freq = ch.tf.get(term) || 0;
        if (freq > 0) {
          exactHits += 1;
          const idf = this.idf.get(term) || 0;
          bm25 += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (ch.len / (this.avgLen || 1)))));
        }
      }
      const semCos = cosineMaps(qTri, ch.trigrams);
      const overlap = qTerms.length ? exactHits / qTerms.length : 0;
      const sectionBoost = tokenize(ch.section).some((st) => qTerms.includes(st)) ? 0.12 : 0;
      return { ch, bm25, semCos, overlap, sectionBoost };
    });

    // Ranks for Reciprocal Rank Fusion (RRF, k = 30)
    const byBm25 = [...scored].sort((a, b) => b.bm25 - a.bm25);
    const bySem = [...scored].sort((a, b) => b.semCos - a.semCos);
    const bm25Rank = new Map(byBm25.map((x, i) => [x.ch.chunkId, i + 1]));
    const semRank = new Map(bySem.map((x, i) => [x.ch.chunkId, i + 1]));

    const maxBm25 = Math.max(1e-6, ...scored.map((s) => s.bm25));
    for (const item of scored) {
      const rrf = 1 / (30 + bm25Rank.get(item.ch.chunkId)) + 1 / (30 + semRank.get(item.ch.chunkId));
      const normBm25 = item.bm25 > 0 ? item.bm25 / maxBm25 : 0;
      item.baseScore = Number(
        (0.45 * normBm25 + 0.30 * item.semCos + 0.15 * item.overlap + 0.10 * (rrf * 15) + item.sectionBoost).toFixed(4)
      );
    }

    // Pool of top candidates for MMR diversity reranking
    const pool = [...scored].sort((a, b) => b.baseScore - a.baseScore).slice(0, Math.max(topK * 3, 10));
    const selected = [];
    const remaining = [...pool];

    while (selected.length < topK && remaining.length > 0) {
      let bestIdx = 0;
      let bestMmr = -Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        let maxSim = 0;
        for (const sel of selected) {
          const sim = cosineMaps(cand.ch.trigrams, sel.ch.trigrams);
          if (sim > maxSim) maxSim = sim;
        }
        const mmr = mmrLambda * cand.baseScore - (1 - mmrLambda) * maxSim;
        if (mmr > bestMmr) {
          bestMmr = mmr;
          bestIdx = i;
        }
      }
      const [picked] = remaining.splice(bestIdx, 1);
      selected.push({ ...picked, mmrScore: Number(bestMmr.toFixed(4)) });
    }

    // Token-Budget Context Packing
    const packed = [];
    const pruned = [];
    let packedTokens = 0;
    for (const item of selected) {
      if (packedTokens + item.ch.tokens <= maxTokens || packed.length === 0) {
        packed.push({
          chunkId: item.ch.chunkId,
          docId: item.ch.docId,
          docTitle: item.ch.docTitle,
          subject: item.ch.subject,
          section: item.ch.section,
          page: item.ch.page,
          tokens: item.ch.tokens,
          score: item.baseScore,
          mmrScore: item.mmrScore,
          bm25: Number(item.bm25.toFixed(3)),
          semanticCosine: Number(item.semCos.toFixed(3)),
          overlap: Number(item.overlap.toFixed(2)),
          text: item.ch.text
        });
        packedTokens += item.ch.tokens;
      } else {
        pruned.push({ chunkId: item.ch.chunkId, reason: "Token budget exceeded", tokens: item.ch.tokens });
      }
    }

    return {
      packed,
      pruned,
      stats: {
        candidateCount: candidates.length,
        packedCount: packed.length,
        packedTokens,
        maxTokens,
        utilizationPct: Math.min(100, Math.round((packedTokens / maxTokens) * 100))
      }
    };
  }
}
