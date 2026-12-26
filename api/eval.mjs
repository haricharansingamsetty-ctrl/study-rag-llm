import { runEvaluationSuite } from "../src/rag/evaluator.mjs";
import { getSharedKB } from "../src/rag/store.mjs";

export default async function handler(req, res) {
  try {
    const report = await runEvaluationSuite(getSharedKB());
    res.status(200).json(report);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
