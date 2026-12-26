# ScholarRAG — Adaptive Study & Research AI Copilot

> **One-line summary:** A context-engineered Study RAG copilot that combines hybrid BM25 + semantic RRF retrieval, MMR diversity reranking, CO-STAR structured prompting, agentic tool calling (quizzes, flashcards, concept maps, math verification), and a 10-case automated faithfulness evaluation suite.

## Key LLM Engineering Highlights

1. **Context Engineering (`src/rag/contextEngine.mjs`)**
   - Structure-aware hierarchical Markdown/PDF chunking (`460` chars, `85` overlap) preserving subject & section headings.
   - Hybrid retrieval combining **BM25**, character trigram **Cosine Similarity**, and **Reciprocal Rank Fusion (RRF)**.
   - **Maximal Marginal Relevance (MMR, λ = 0.72)** diversity reranking + strict **Token-Budget Context Packing** with live utilization telemetry.

2. **Prompt Engineering Frameworks (`src/rag/prompts.mjs`)**
   - **CO-STAR + Chain-of-Thought + Citation-Constrained Prompting** across three pedagogical styles: **Feynman First-Principles**, **Socratic Tutor**, and **Exam & Viva Rapid-Revision**.
   - Strict `INSUFFICIENT_CONTEXT` refusal guardrail for out-of-domain queries.

3. **Tool Integration / Function Calling (`src/rag/tools.mjs`, `src/rag/llmClient.mjs`)**
   - Supports native function calling on **Google Gemini**, **OpenAI**, and **Groq**, plus a zero-key deterministic offline router:
     - `generate_quiz_mcqs`
     - `create_flashcards`
     - `build_concept_map`
     - `evaluate_math_complexity`
     - `verify_grounding`

4. **Automated RAG Evaluations (`src/rag/evaluator.mjs`, `tests/rag.test.mjs`)**
   - 10-case benchmark (8 Computer Science study queries + 2 adversarial out-of-scope traps) measuring **Context Precision**, **Context Recall**, **Faithfulness**, **Citation Validity**, and **Adversarial Refusal Accuracy**, wired into GitHub Actions CI.

## Run Locally

```bash
npm start
# Open http://127.0.0.1:3000
```

## Run Tests & Evaluations

```bash
npm test
npm run eval
```

### Verified Evaluation Benchmark (`npm run eval`)

| Metric | Score |
| :--- | :---: |
| Benchmark Cases Passed | **10 / 10** |
| Context Recall | **100%** (`1.000`) |
| Citation Validity | **100%** (`1.000`) |
| Adversarial Out-of-Scope Refusal | **100%** (`1.000`) |
| Faithfulness | **86%** (`0.860`) |
| Context Precision@4 | **68.8%** (`0.688`) |
