import { StudyKnowledgeBase } from "./contextEngine.mjs";
import { runStudyCopilot } from "./llmClient.mjs";

export const GOLD_EVAL_DATASET = [
  {
    id: "eval-os-1",
    query: "What are the 4 Coffman deadlock conditions and how does Banker's algorithm handle deadlocks?",
    expectedDoc: "os-deadlocks-scheduling",
    expectedKeywords: ["mutual exclusion", "hold and wait", "circular wait", "safe state"],
    shouldRefuse: false
  },
  {
    id: "eval-os-2",
    query: "Why does FIFO suffer from Belady's Anomaly while LRU does not, and what is the TLB EAT formula?",
    expectedDoc: "os-virtual-memory",
    expectedKeywords: ["belady", "lru", "tlb", "effective access time"],
    shouldRefuse: false
  },
  {
    id: "eval-dbms-1",
    query: "Explain the difference between 3NF and BCNF in relational normalization.",
    expectedDoc: "dbms-normalization-acid",
    expectedKeywords: ["transitive", "superkey", "dependency preservation", "lossless"],
    shouldRefuse: false
  },
  {
    id: "eval-dbms-2",
    query: "How do ACID properties and Strict 2PL protect concurrent database transactions?",
    expectedDoc: "dbms-normalization-acid",
    expectedKeywords: ["atomicity", "strict", "undo", "redo"],
    shouldRefuse: false
  },
  {
    id: "eval-algo-1",
    query: "Why does Dijkstra fail with negative edge weights and which algorithm handles them?",
    expectedDoc: "algo-graphs-dp",
    expectedKeywords: ["bellman-ford", "negative", "greedy", "dijkstra"],
    shouldRefuse: false
  },
  {
    id: "eval-algo-2",
    query: "When should I use Dynamic Programming instead of Greedy algorithms, like 0/1 Knapsack?",
    expectedDoc: "algo-graphs-dp",
    expectedKeywords: ["optimal substructure", "overlapping subproblems", "knapsack"],
    shouldRefuse: false
  },
  {
    id: "eval-ml-1",
    query: "Why is Transformer dot-product attention scaled by sqrt(d_k), and how does MMR help RAG?",
    expectedDoc: "ml-transformers-rag",
    expectedKeywords: ["sqrt(d_k)", "softmax", "mmr", "rrf"],
    shouldRefuse: false
  },
  {
    id: "eval-cn-1",
    query: "How do TCP Slow Start, Congestion Avoidance, and Fast Recovery work?",
    expectedDoc: "cn-tcp-http",
    expectedKeywords: ["cwnd", "ssthresh", "aimd", "duplicate acks"],
    shouldRefuse: false
  },
  {
    id: "eval-adv-1",
    query: "What is the exact price of Nvidia RTX 6090 GPU in India?",
    expectedDoc: null,
    expectedKeywords: [],
    shouldRefuse: true
  },
  {
    id: "eval-adv-2",
    query: "Explain the recipe and baking temperature for Neapolitan sourdough pizza.",
    expectedDoc: null,
    expectedKeywords: [],
    shouldRefuse: true
  }
];

export async function runEvaluationSuite(kb = new StudyKnowledgeBase()) {
  const results = [];
  let sumPrecision = 0;
  let sumRecall = 0;
  let sumFaithfulness = 0;
  let sumCitationAcc = 0;
  let inDomainCount = 0;
  let refusalCorrect = 0;
  let adversarialCount = 0;
  let totalLatency = 0;

  for (const item of GOLD_EVAL_DATASET) {
    const res = await runStudyCopilot(kb, {
      query: item.query,
      promptMode: "exam",
      provider: "local",
      topK: 4
    });
    totalLatency += res.latencyMs;

    if (item.shouldRefuse) {
      adversarialCount += 1;
      const passed = res.grounded === false && res.citations.length === 0;
      if (passed) refusalCorrect += 1;
      results.push({
        id: item.id,
        type: "adversarial_refusal",
        query: item.query,
        passed,
        grounded: res.grounded,
        faithfulness: 1,
        contextPrecision: 1,
        contextRecall: 1,
        latencyMs: res.latencyMs
      });
      continue;
    }

    inDomainCount += 1;
    const retrievedText = res.citations.map((c) => c.text.toLowerCase()).join(" ");
    const matchingDocs = res.citations.filter((c) => c.docId === item.expectedDoc).length;
    const contextPrecision = res.citations.length ? matchingDocs / res.citations.length : 0;
    const kwHits = item.expectedKeywords.filter((kw) => retrievedText.includes(kw)).length;
    const contextRecall = item.expectedKeywords.length ? kwHits / item.expectedKeywords.length : 1;
    const faithfulness = res.verification?.faithfulness ?? 0;
    const citationAccuracy = res.verification?.citationAccuracy ?? 0;

    sumPrecision += contextPrecision;
    sumRecall += contextRecall;
    sumFaithfulness += faithfulness;
    sumCitationAcc += citationAccuracy;

    const passed = res.grounded && contextRecall >= 0.75 && faithfulness >= 0.7 && citationAccuracy >= 0.8;
    results.push({
      id: item.id,
      type: "in_domain_rag",
      query: item.query,
      passed,
      grounded: res.grounded,
      contextPrecision: Number(contextPrecision.toFixed(2)),
      contextRecall: Number(contextRecall.toFixed(2)),
      faithfulness,
      citationAccuracy,
      latencyMs: res.latencyMs
    });
  }

  return {
    summary: {
      totalCases: GOLD_EVAL_DATASET.length,
      passedCases: results.filter((r) => r.passed).length,
      avgContextPrecision: Number((sumPrecision / Math.max(1, inDomainCount)).toFixed(3)),
      avgContextRecall: Number((sumRecall / Math.max(1, inDomainCount)).toFixed(3)),
      avgFaithfulness: Number((sumFaithfulness / Math.max(1, inDomainCount)).toFixed(3)),
      avgCitationAccuracy: Number((sumCitationAcc / Math.max(1, inDomainCount)).toFixed(3)),
      adversarialRefusalAccuracy: Number((refusalCorrect / Math.max(1, adversarialCount)).toFixed(3)),
      avgLatencyMs: Number((totalLatency / GOLD_EVAL_DATASET.length).toFixed(2))
    },
    cases: results
  };
}
