import type OpenAI from "openai";
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import { HttpsError } from "firebase-functions/v2/https";
import { routeMediTask, estimateUsageUsd, isUnavailableModel, MEDI_AI_VERSION, type MediTask } from "./modelPolicy";

type Request = Omit<ChatCompletionCreateParamsNonStreaming, "model" | "max_completion_tokens" | "reasoning_effort" | "store"> & { max_completion_tokens?: number };
export async function completeMediRequest(client: OpenAI, task: MediTask, request: Request): Promise<ChatCompletion> {
  const size = JSON.stringify(request.messages).length;
  if (size > 240_000) throw new HttpsError("invalid-argument", "The supplied content is too long. Split it into smaller sections and try again.");
  const route = routeMediTask(task, size, process.env.MEDI_ENABLE_ASTRA === "true");
  const maximum = Math.min(route.maxOutputTokens, request.max_completion_tokens ?? route.maxOutputTokens);
  const params = { ...request, store: false, model: route.model, reasoning_effort: route.reasoning, max_completion_tokens: maximum } as ChatCompletionCreateParamsNonStreaming;
  let result: ChatCompletion;
  try {
    result = await client.chat.completions.create(params, { timeout: 180_000, maxRetries: 0 });
  } catch (error) {
    // Retry only explicit model unavailability. Never retry quota, timeouts, refusal or unknown server errors.
    if (!isUnavailableModel(error)) throw safeAiError(error);
    try {
      result = await client.chat.completions.create({ ...params, model: route.fallback }, { timeout: 180_000, maxRetries: 0 });
    } catch (fallbackError) { throw safeAiError(fallbackError); }
  }
  const choice = result.choices?.[0];
  if (!choice || choice.message?.refusal || choice.finish_reason === "content_filter") throw new HttpsError("failed-precondition", "The AI could not provide this response. Revise the request or review it manually.");
  if (choice.finish_reason !== "stop" || !choice.message?.content?.trim()) throw new HttpsError("failed-precondition", "The AI response was incomplete. Use a smaller input or review the work manually.");
  return result;
}

function safeAiError(error: unknown): HttpsError {
  const status = Number((error as {status?: unknown} | null)?.status);
  if (status === 401 || status === 403 || isUnavailableModel(error)) return new HttpsError("failed-precondition", "The configured AI provider or model is unavailable. Contact the platform administrator.");
  if (status === 429) return new HttpsError("resource-exhausted", "The AI service has reached its usage limit. Try again later.");
  return new HttpsError("unavailable", "The AI provider could not complete this request. Try again shortly.");
}

export function mediUsage(result: ChatCompletion) {
  const inputTokens = result.usage?.prompt_tokens ?? 0;
  const outputTokens = result.usage?.completion_tokens ?? 0;
  return {
    aiVersion: MEDI_AI_VERSION,
    inputTokens, outputTokens,
    reasoningTokens: result.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
    estimatedCostUsd: result.usage ? estimateUsageUsd(result.model, inputTokens, outputTokens) : null,
  };
}
