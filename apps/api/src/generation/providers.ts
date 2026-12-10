import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { ModelChoice } from './generator';

/** Where a model can be reached. `compatible` is any server that speaks OpenAI's chat protocol at an address the owner gives. */
export const PROVIDERS = ['anthropic', 'openai', 'google', 'compatible'] as const;
export type Provider = (typeof PROVIDERS)[number];

/**
 * The model asked when nobody names one. They are the models the AI SDK's
 * own documentation uses for each provider at the time of writing; the owner
 * can name another with `AI_MODEL` (ADR 0016).
 */
export const DEFAULT_MODELS: Record<Exclude<Provider, 'compatible'>, string> = {
  anthropic: 'claude-opus-5-5',
  openai: 'gpt-6-astra',
  google: 'gemini-4-argon',
};

export interface ProviderSettings {
  provider: Provider;
  apiKey: string;
  /** Empty for the provider's default. A compatible server has no default. */
  model?: string;
  /** Only for `compatible`, and only ever from the server's own configuration. */
  baseUrl?: string;
  /** Replaces the network in tests. */
  fetch?: typeof globalThis.fetch;
}

/**
 * The model for these settings, with what each provider needs to behave the
 * same way here: no copy of the request kept where that can be switched
 * off, and a modest amount of thinking, because this is a small drawing and
 * a guardian is waiting.
 */
export function providerModel({ provider, apiKey, model, baseUrl, fetch }: ProviderSettings): ModelChoice {
  const custom = fetch ? { fetch } : {};
  switch (provider) {
    case 'anthropic':
      return {
        model: createAnthropic({ apiKey, ...custom })(model || DEFAULT_MODELS.anthropic),
        // A refused interest is shown to the guardian as refused; it is not tried again on another model.
        providerOptions: { anthropic: { effort: 'medium' } },
      };
    case 'openai':
      return {
        model: createOpenAI({ apiKey, ...custom })(model || DEFAULT_MODELS.openai),
        providerOptions: { openai: { store: false } },
      };
    case 'google':
      return { model: createGoogle({ apiKey, ...custom })(model || DEFAULT_MODELS.google) };
    case 'compatible': {
      if (!baseUrl || !model) throw new Error('a compatible provider needs AI_BASE_URL and AI_MODEL');
      return { model: createOpenAICompatible({ name: 'compatible', baseURL: baseUrl, apiKey, supportsStructuredOutputs: true, ...custom })(model) };
    }
  }
}
