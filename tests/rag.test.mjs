import assert from "node:assert/strict";
import test from "node:test";

import { StudyKnowledgeBase } from "../src/rag/contextEngine.mjs";
import { runStudyCopilot } from "../src/rag/llmClient.mjs";
import { runEvaluationSuite } from "../src/rag/evaluator.mjs";
import { executeTool } from "../src/rag/tools.mjs";

test("Context engineering packs diverse MMR chunks within token budget", () => {
  const kb = new StudyKnowledgeBase();
  const res = kb.retrieveContext("Coffman deadlock conditions and Banker's algorithm", {
    topK: 4,
    mmrLambda: 0.72,
    maxTokens: 900
  });
  assert.ok(res.packed.length >= 1);
  assert.ok(res.stats.packedTokens <= 900);
  assert.equal(res.packed[0].subject, "Operating Systems");
});

test("Prompt frameworks and tool integration generate quiz MCQs, flashcards, and verified math", async () => {
  const kb = new StudyKnowledgeBase();
  const res = await runStudyCopilot(kb, {
    query: "Compute 0.9 * (20 + 100) + 0.1 * (20 + 200) and generate a quiz on Virtual Memory TLB",
    promptMode: "socratic",
    provider: "local"
  });
  assert.equal(res.grounded, true);
  assert.ok(res.answer.includes("Guided Socratic Check"));
  assert.ok(res.toolTrace.some((t) => t.tool === "generate_quiz_mcqs"));
  assert.ok(res.toolTrace.some((t) => t.tool === "evaluate_math_complexity" && t.output.result === 130));
  assert.ok(res.verification.citationAccuracy >= 0.8);
});

test("Adversarial out-of-scope query triggers INSUFFICIENT_CONTEXT refusal", async () => {
  const kb = new StudyKnowledgeBase();
  const res = await runStudyCopilot(kb, {
    query: "What is the exact price of Nvidia RTX 6090 GPU in India?",
    provider: "local"
  });
  assert.equal(res.grounded, false);
  assert.equal(res.citations.length, 0);
  assert.ok(res.answer.startsWith("INSUFFICIENT_CONTEXT"));
});

test("Automated 10-case RAG evaluation suite passes quality thresholds", async () => {
  const report = await runEvaluationSuite();
  assert.equal(report.summary.totalCases, 10);
  assert.ok(report.summary.passedCases >= 9, `Expected >=9 passed cases, got ${report.summary.passedCases}`);
  assert.equal(report.summary.adversarialRefusalAccuracy, 1);
  assert.ok(report.summary.avgFaithfulness >= 0.8);
});

test("Safe math tool rejects non-arithmetic code injection", () => {
  const res = executeTool("evaluate_math_complexity", { expression: "process.exit(1)" }, []);
  assert.ok(res.output.error);
});
