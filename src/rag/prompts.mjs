/**
 * Prompt Engineering Frameworks (CO-STAR + Chain-of-Thought + Citation Grounding)
 */

export const PROMPT_MODES = {
  feynman: {
    id: "feynman",
    name: "Feynman First-Principles",
    technique: "CO-STAR + Analogy Decomposition + Grounded CoT",
    instruction:
      "Explain from first principles: (1) Plain-English Intuition, (2) Formal Definition & Formula, (3) Step-by-Step Mechanism, and (4) Common Exam Pitfalls."
  },
  socratic: {
    id: "socratic",
    name: "Socratic Tutor",
    technique: "CO-STAR + Guided Scaffolding + Active Recall Prompts",
    instruction:
      "Guide the student's thinking: (1) Key Guiding Question, (2) Core Concept Clue from Notes, (3) Stepwise Synthesis, and (4) Self-Check Prompt."
  },
  exam: {
    id: "exam",
    name: "Exam & Viva Rapid-Revision",
    technique: "CO-STAR + Structured High-Yield Recall + Complexity Summary",
    instruction:
      "Optimize for quick revision: (1) Crisp Definition, (2) Key Comparison / Complexity / Formula, (3) High-Yield Viva Points, and (4) Likely Follow-Up Question."
  }
};

export function buildStructuredPrompt({
  query,
  mode = "feynman",
  packedChunks = [],
  toolResults = []
}) {
  const framework = PROMPT_MODES[mode] || PROMPT_MODES.feynman;

  const contextBlock = packedChunks
    .map(
      (c, i) =>
        `[Context ${i + 1} | id=${c.chunkId} | doc="${c.docTitle}" | section="${c.section}" | page=${c.page} | score=${c.score}]\n${c.text}`
    )
    .join("\n\n---\n\n");

  const toolBlock = toolResults.length
    ? "\n\nTool Execution Results:\n" +
      toolResults.map((t) => `- ${t.tool}(${JSON.stringify(t.args)}): ${t.summary}`).join("\n")
    : "";

  const systemPrompt = [
    `# CONTEXT & ROLE (CO-STAR Framework)`,
    `You are ScholarRAG, a rigorous university Computer Science & AI study copilot.`,
    ``,
    `# OBJECTIVE & STYLE (${framework.name})`,
    `Technique: ${framework.technique}`,
    `${framework.instruction}`,
    ``,
    `# STRICT GROUNDING & CITATION CONSTRAINTS`,
    `1. Answer ONLY using facts explicitly supported by the Context blocks below (and Tool Results if present).`,
    `2. Cite EVERY factual claim inline as [<chunkId>, p.<page>] (for example: [${packedChunks[0]?.chunkId || "doc#c1"}, p.1]).`,
    `3. First reason internally about which context blocks support each sub-question, then write a clean structured response.`,
    `4. If the retrieved context does not contain enough information, respond ONLY with "INSUFFICIENT_CONTEXT:" followed by what is missing—never invent external facts.`
  ].join("\n");

  const userPrompt = [
    `Student Question: ${query}`,
    ``,
    `Retrieved Study Context:`,
    contextBlock || "(No context chunks packed)",
    toolBlock
  ].join("\n");

  return {
    framework,
    systemPrompt,
    userPrompt,
    fewShotGuardrailExample:
      'Example refusal: "INSUFFICIENT_CONTEXT: The uploaded study notes cover CPU scheduling and TCP, not quantum key distribution."'
  };
}
