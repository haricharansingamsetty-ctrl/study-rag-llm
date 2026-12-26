import { tokenize } from "./contextEngine.mjs";

export const TOOL_DEFINITIONS = [
  {
    name: "generate_quiz_mcqs",
    description: "Generate grounded multiple-choice practice questions with answer key from retrieved study context.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Study topic to quiz on" },
        count: { type: "integer", description: "Number of MCQs (1-5)" }
      },
      required: ["topic"]
    }
  },
  {
    name: "create_flashcards",
    description: "Create active-recall Q/A flashcards with spaced-repetition tags from retrieved chunks.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Topic for flashcards" },
        limit: { type: "integer", description: "Max number of flashcards" }
      },
      required: ["topic"]
    }
  },
  {
    name: "build_concept_map",
    description: "Extract key concepts, prerequisites, and relationships from the retrieved study context.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Focus topic" }
      },
      required: ["topic"]
    }
  },
  {
    name: "evaluate_math_complexity",
    description: "Safely evaluate numeric arithmetic expressions for memory access time (EAT) or complexity calculations.",
    parameters: {
      type: "object",
      properties: {
        expression: { type: "string", description: "Safe arithmetic expression like 0.9 * (20 + 100) + 0.1 * (20 + 200)" }
      },
      required: ["expression"]
    }
  },
  {
    name: "verify_grounding",
    description: "Verify answer claims against retrieved context chunks and compute groundedness & citation validity.",
    parameters: {
      type: "object",
      properties: {
        answer: { type: "string" }
      },
      required: ["answer"]
    }
  }
];

function extractFactSentences(packedChunks) {
  const facts = [];
  const seen = new Set();
  for (const ch of packedChunks) {
    const lines = ch.text
      .split(/\n+/)
      .map((l) => l.replace(/^[-*\d.)\s]+/, "").trim())
      .filter((l) => l.length > 28 && l.includes(":"));
    for (const line of lines) {
      const idx = line.indexOf(":");
      const term = line.slice(0, idx).trim();
      const desc = line.slice(idx + 1).trim();
      if (term.length >= 2 && term.length <= 65 && desc.length >= 18 && !seen.has(term.toLowerCase())) {
        seen.add(term.toLowerCase());
        facts.push({ term, desc, chunkId: ch.chunkId, page: ch.page, docTitle: ch.docTitle });
      }
    }
  }
  return facts;
}

export function executeTool(name, args = {}, packedChunks = []) {
  const t0 = performance.now();
  let output;
  let summary = "";

  if (name === "generate_quiz_mcqs") {
    const count = Math.min(5, Math.max(1, Number(args.count || 3)));
    const facts = extractFactSentences(packedChunks);
    const mcqs = facts.slice(0, count).map((f, i) => {
      const distractors = facts
        .filter((o) => o.term !== f.term)
        .slice(0, 3)
        .map((o) => o.desc.slice(0, 95));
      while (distractors.length < 3) {
        distractors.push("Applies only to stateless physical-layer framing without queues or caching.");
      }
      return {
        question: `Q${i + 1}. Which statement accurately describes "${f.term}"?`,
        options: [f.desc.slice(0, 110), ...distractors],
        correctIndex: 0,
        citation: `[${f.chunkId}, p.${f.page}]`
      };
    });
    output = { mcqs };
    summary = `Generated ${mcqs.length} grounded MCQ(s) with citations.`;
  } else if (name === "create_flashcards") {
    const limit = Math.min(6, Math.max(1, Number(args.limit || 4)));
    const facts = extractFactSentences(packedChunks);
    const cards = facts.slice(0, limit).map((f) => ({
      front: `Define / Explain: ${f.term}`,
      back: `${f.desc} [${f.chunkId}, p.${f.page}]`,
      intervalDays: 1,
      easeFactor: 2.5
    }));
    output = { flashcards: cards };
    summary = `Created ${cards.length} spaced-repetition flashcards.`;
  } else if (name === "build_concept_map") {
    const facts = extractFactSentences(packedChunks);
    const nodes = facts.slice(0, 6).map((f, idx) => ({
      id: f.term,
      source: `${f.chunkId} (p.${f.page})`,
      order: idx + 1
    }));
    const edges = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({ from: nodes[i].id, to: nodes[i + 1].id, relation: "related_in_module" });
    }
    output = { nodes, edges };
    summary = `Mapped ${nodes.length} study concepts and ${edges.length} edges.`;
  } else if (name === "evaluate_math_complexity") {
    const expr = String(args.expression || "").trim();
    if (!/^[0-9+\-*/().\s^]+$/.test(expr) || !expr) {
      output = { error: "Only numeric arithmetic expressions (+ - * / ^) are permitted." };
      summary = "Rejected unsafe expression.";
    } else {
      const normalized = expr.replace(/\^/g, "**");
      const val = Function(`"use strict"; return (${normalized});`)();
      output = { expression: expr, result: Number(Number(val).toFixed(4)) };
      summary = `Evaluated ${expr} = ${output.result}`;
    }
  } else if (name === "verify_grounding") {
    const answer = String(args.answer || "");
    const citations = [...answer.matchAll(/\[([a-z0-9-]+#c\d+)(?:,\s*p\.\d+)?\]/gi)].map((m) => m[1]);
    const validIds = new Set(packedChunks.map((c) => c.chunkId));
    const validCitations = citations.filter((id) => validIds.has(id));
    const contextTokens = new Set(
      packedChunks.flatMap((c) => tokenize(`${c.subject} ${c.section} ${c.docTitle} ${c.text}`))
    );
    const cleanedBody = answer.replace(/\[[a-z0-9-]+#c\d+(?:,\s*p\.\d+)?\]/gi, "");
    const answerSentences = cleanedBody
      .split(/\n+/)
      .map((s) => s.replace(/^[-*\d.)\s]+/, "").trim())
      .filter((s) => s.length > 25 && !s.startsWith("**"));
    let supported = 0;
    for (const s of answerSentences) {
      const sToks = tokenize(s);
      const hits = sToks.filter((t) => contextTokens.has(t)).length;
      if (sToks.length === 0 || hits / sToks.length >= 0.45) supported += 1;
    }
    const faithfulness = answerSentences.length ? Number((supported / answerSentences.length).toFixed(2)) : 1;
    const citationAccuracy = citations.length ? Number((validCitations.length / citations.length).toFixed(2)) : 0;
    output = { faithfulness, citationAccuracy, totalCitations: citations.length, validCitations: validCitations.length };
    summary = `Faithfulness ${(faithfulness * 100).toFixed(0)}% | Citation validity ${(citationAccuracy * 100).toFixed(0)}%`;
  } else {
    output = { error: `Unknown tool: ${name}` };
    summary = output.error;
  }

  return {
    tool: name,
    args,
    latencyMs: Number((performance.now() - t0).toFixed(2)),
    summary,
    output
  };
}

export function detectRequestedTools(query, explicitTool = "auto") {
  if (explicitTool && explicitTool !== "auto" && explicitTool !== "none") {
    return [{ name: explicitTool, args: { topic: query } }];
  }
  const q = query.toLowerCase();
  const planned = [];
  if (/\b(quiz|mcq|mcqs|test me|practice question)\b/.test(q)) {
    planned.push({ name: "generate_quiz_mcqs", args: { topic: query, count: 3 } });
  }
  if (/\b(flashcard|flashcards|anki|memorize)\b/.test(q)) {
    planned.push({ name: "create_flashcards", args: { topic: query, limit: 4 } });
  }
  if (/\b(concept map|prerequisite|roadmap|graph)\b/.test(q)) {
    planned.push({ name: "build_concept_map", args: { topic: query } });
  }
  const mathMatch = query.match(/([0-9]+(?:\.[0-9]+)?\s*[+\-*/^]\s*[0-9().+\-*/^\s]+)/);
  if (mathMatch && /\b(calculate|compute|eat|evaluate|solve)\b/.test(q)) {
    planned.push({ name: "evaluate_math_complexity", args: { expression: mathMatch[1].trim() } });
  }
  return planned;
}
