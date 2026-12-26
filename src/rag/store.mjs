import { StudyKnowledgeBase } from "./contextEngine.mjs";

let sharedKb = null;

export function getSharedKB() {
  if (!sharedKb) {
    sharedKb = new StudyKnowledgeBase();
  }
  return sharedKb;
}
