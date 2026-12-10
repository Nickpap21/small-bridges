import { GENERATION_SCHEMA, generationPrompt, type GeneratorAnswer, type GeneratorFailure, type LessonGenerator } from '@small-bridges/domain';
import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError, Output, RetryError, generateText, jsonSchema, type LanguageModel } from 'ai';

/** The port as the server uses it: whoever asked says they stopped waiting with an `AbortSignal`. */
export type Generator = LessonGenerator<AbortSignal>;

/** What a provider needs beyond the prompt, in the AI SDK's own form. */
export type ProviderOptions = NonNullable<Parameters<typeof generateText>[0]['providerOptions']>;

export interface ModelChoice {
  model: LanguageModel;
  providerOptions?: ProviderOptions;
}

/** How long one picture may take before the guardian is told to try again. */
export const GENERATION_TIMEOUT_MS = 90_000;
/** Room for the picture and its words, and for a model that thinks before it writes. */
const MOST_OUTPUT_TOKENS = 16_000;

const schema = jsonSchema(GENERATION_SCHEMA);

function failure(error: unknown): GeneratorFailure {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (NoObjectGeneratedError.isInstance(cause)) return cause.finishReason === 'content-filter' ? 'refused' : 'unreadable';
  if (NoOutputGeneratedError.isInstance(cause)) return 'unreadable';
  if (APICallError.isInstance(cause)) {
    if (cause.statusCode === 401 || cause.statusCode === 403) return 'key';
    if (cause.statusCode === 429) return 'busy';
  }
  return 'unavailable';
}

/**
 * The one adapter behind the port (ADR 0016): any model the AI SDK can
 * reach. It sends the domain's prompt, asks the provider to hold the model
 * to the domain's schema where it can, and hands back whatever came, as
 * `unknown`. It never looks inside the answer; that is the domain's job.
 *
 * Nothing of a request or an answer is written to a log here. The interest
 * is a family's words.
 */
export function aiSdkGenerator({ model, providerOptions }: ModelChoice, timeoutMs = GENERATION_TIMEOUT_MS): Generator {
  return {
    async generate(request, signal): Promise<GeneratorAnswer> {
      const { system, user } = generationPrompt(request);
      try {
        const result = await generateText({
          model,
          instructions: system,
          prompt: user,
          output: Output.object({ schema, name: 'lesson_picture' }),
          abortSignal: signal,
          timeout: timeoutMs,
          maxRetries: 1,
          maxOutputTokens: MOST_OUTPUT_TOKENS,
          ...(providerOptions ? { providerOptions } : {}),
        });
        if (result.finishReason === 'content-filter') return { ok: false, why: 'refused' };
        return { ok: true, output: result.output };
      } catch (error) {
        if (signal.aborted) return { ok: false, why: 'stopped' };
        return { ok: false, why: failure(error) };
      }
    },
  };
}
