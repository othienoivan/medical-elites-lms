export const MEDI_AI_VERSION = "2.0";
export type MediTask = "student_explain" | "student_summarize" | "student_quiz" | "student_feedback"
  | "tutor_questions" | "tutor_lesson" | "tutor_marking_guide" | "tutor_performance" | "curriculum_import"
  | "documentation_assistant" | "essay_marking" | "seminar_marking" | "shared_exam_marking" | "examination_marking";
export type ModelId = "gpt-6-luna" | "gpt-5.6-luna" | "gpt-6.2-sol" | "gpt-6-sol" | "gpt-6.3-astra";
export type ModelRoute = { model: ModelId; fallback: ModelId; reasoning: "low" | "medium" | "high"; maxOutputTokens: number; tier: "efficient" | "academic" | "advanced" };
export const MODEL_PRICES: Record<ModelId, { input: number; output: number }> = {
  "gpt-6-luna": { input: 0.10, output: 0.50 },
  "gpt-5.6-luna": { input: 0.20, output: 1.20 },
  "gpt-6.2-sol": { input: 2, output: 10 },
  "gpt-6-sol": { input: 2, output: 10 },
  "gpt-6.3-astra": { input: 8, output: 40 },
};

export function routeMediTask(task: MediTask, inputLength: number, allowAdvanced = false): ModelRoute {
  if (task === "documentation_assistant" || (task === "student_summarize" && inputLength <= 16000)) {
    return { model: "gpt-6-luna", fallback: "gpt-5.6-luna", reasoning: "low", maxOutputTokens: task === "documentation_assistant" ? 3000 : 5000, tier: "efficient" };
  }
  const marking = ["essay_marking", "seminar_marking", "shared_exam_marking", "examination_marking", "tutor_marking_guide"].includes(task);
  const complex = marking || task === "curriculum_import" || task === "tutor_questions" || task === "tutor_performance";
  const tokens = task === "curriculum_import" ? 24000 : task === "shared_exam_marking" || task === "examination_marking" ? 16000 : task === "tutor_questions" || task === "tutor_lesson" ? 16000 : 10000;
  // Flagship costs more. It is an explicit server-only opt-in for challenging assessment/curriculum work,
  // not a user-supplied model ID and never the default route.
  if (allowAdvanced && complex && inputLength > 35000 && (marking || task === "curriculum_import")) {
    return { model: "gpt-6.3-astra", fallback: "gpt-6.2-sol", reasoning: "high", maxOutputTokens: tokens, tier: "advanced" };
  }
  return { model: "gpt-6.2-sol", fallback: "gpt-6-sol", reasoning: complex ? "high" : "medium", maxOutputTokens: tokens, tier: "academic" };
}

/** Count all prompt tokens at the uncached rate (a cost estimate, not provider billing). */
export function estimateUsageUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const modelKey = Object.keys(MODEL_PRICES).sort((a,b) => b.length-a.length).find(key => model === key || model.startsWith(key + "-"));
  const price = modelKey ? MODEL_PRICES[modelKey as ModelId] : undefined;
  if (!price || !Number.isFinite(inputTokens) || !Number.isFinite(outputTokens) || inputTokens < 0 || outputTokens < 0) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
export function isUnavailableModel(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const row = error as {status?: number; code?: string};
  return [400, 403, 404].includes(Number(row.status)) && ["model_not_found", "model_not_available", "unsupported_model"].includes(String(row.code));
}

export function boundedConversation(value: unknown): Array<{role: "user" | "assistant"; content: string}> {
  if (!Array.isArray(value)) return [];
  let remaining = 18000;
  const messages: Array<{role:"user" | "assistant"; content:string}> = [];
  for (const item of value.slice(-6).reverse()) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") continue;
    const content = item.content.trim().slice(0, Math.min(6000, remaining));
    if (content) { messages.unshift({role:item.role, content}); remaining -= content.length; }
    if (remaining <= 0) break;
  }
  return messages;
}

/** Require exactly one valid numeric mark per known question; never sum duplicate IDs. */
export function validateQuestionMarks(items: unknown, expectedIds: string[]): Map<string, Record<string, unknown>> {
  if (!Array.isArray(items)) throw new Error("AI did not return a complete marking list.");
  const expected = new Set(expectedIds);
  if (expected.size !== expectedIds.length) throw new Error("Source question identifiers are not unique.");
  const marks = new Map<string, Record<string, unknown>>();
  for (const item of items) {
    if (!item || typeof item !== "object" || typeof item.questionId !== "string" || !expected.has(item.questionId)
      || marks.has(item.questionId) || typeof item.marksAwarded !== "number" || !Number.isFinite(item.marksAwarded) || item.marksAwarded < 0) {
      throw new Error("AI returned duplicate, invalid or unknown question marks. Review manually.");
    }
    marks.set(item.questionId, item);
  }
  if (marks.size !== expected.size) throw new Error("AI did not mark every question. Review manually.");
  return marks;
}

export function aggregateMediUsage(rows: Array<Record<string, unknown>>) {
  const models = new Map<string, { model: string; requests: number; tokens: number; estimatedCostUsd: number; costedRequests: number }>();
  for (const row of rows) {
    if (typeof row.model !== "string" || !row.model) continue;
    const model = models.get(row.model) ?? { model: row.model, requests: 0, tokens: 0, estimatedCostUsd: 0, costedRequests: 0 };
    model.requests++;
    for (const n of [row.inputTokens, row.outputTokens]) if (typeof n === "number" && Number.isFinite(n) && n >= 0) model.tokens += n;
    if (typeof row.estimatedCostUsd === "number" && Number.isFinite(row.estimatedCostUsd) && row.estimatedCostUsd >= 0) {
      model.estimatedCostUsd += row.estimatedCostUsd; model.costedRequests++;
    }
    models.set(row.model, model);
  }
  const byModel = [...models.values()].sort((a,b) => b.requests-a.requests);
  return { byModel, tokens: byModel.reduce((sum,m)=>sum+m.tokens,0), estimatedCostUsd: byModel.reduce((sum,m)=>sum+m.estimatedCostUsd,0), costedRequests: byModel.reduce((sum,m)=>sum+m.costedRequests,0) };
}
