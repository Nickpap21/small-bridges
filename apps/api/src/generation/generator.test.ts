import { generationRequest, sanitizeLessonObject, type GenerationRequest } from '@small-bridges/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiSdkGenerator } from './generator';
import { providerModel, type Provider } from './providers';

/**
 * Contract tests for the adapters: the real AI SDK and the real provider
 * packages, with the network replaced by answers in each provider's wire
 * format. The answers were written by hand from the providers' published
 * formats, not captured from live calls; no test here reaches a provider.
 */

const duck = sanitizeLessonObject({ id: 'duck', viewBox: [0, 0, 120, 100], description: 'a yellow duck facing right', shapes: [{ t: 'circle', cx: 60, cy: 50, r: 40, fill: 'yellow' }] });
if (!duck.ok) throw new Error('test object is invalid');
const asked = generationRequest({ word: 'παπί', article: 'το' }, duck.object, 'τα τρένα');
if (!asked) throw new Error('test request is invalid');
const request: GenerationRequest = asked;

const picture = {
  fits: true,
  sentence: 'Το παπί ταξιδεύει με το τρένο.',
  caption: { tag: 'ΣΤΑΘΜΟΣ', text: 'Μέσα είναι ένα παπί!' },
  description: 'Ένα τρένο. Το παπί κάθεται στο βαγόνι.',
  scene: {
    background: 'sky',
    objects: [
      { word: '', shapes: [{ t: 'rect', x: -50, y: 380, w: 836, h: 158, rx: 0, fill: 'sage' }] },
      { word: 'τρένο', shapes: [{ t: 'rect', x: 40, y: 236, w: 150, h: 136, rx: 14, fill: 'terracotta' }] },
    ],
    lessonObject: { x: 404, y: 190, w: 190 },
  },
};

interface Reply {
  status?: number;
  body: unknown;
}

/** A network that gives the prepared answers in turn and remembers what it was sent. */
function replay(...replies: Reply[]) {
  const calls: { url: string; headers: Headers; body: Record<string, unknown>; text: string }[] = [];
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const text = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(text || '{}') as Record<string, unknown>, text });
    const reply = replies[Math.min(calls.length, replies.length) - 1] ?? { status: 500, body: {} };
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

/** One complete, ordinary answer carrying `text`, the way each provider sends it. */
const wire: Record<Provider, { answer(text: string): unknown; refusal: unknown; address: string; keyHeader: [string, string] }> = {
  anthropic: {
    answer: (text) => ({
      id: 'msg_01',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [{ type: 'text', text }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 900, output_tokens: 700 },
    }),
    refusal: {
      id: 'msg_02',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [],
      stop_reason: 'refusal',
      stop_sequence: null,
      usage: { input_tokens: 900, output_tokens: 0 },
    },
    address: 'https://api.anthropic.com/v1/messages',
    keyHeader: ['x-api-key', 'the-key'],
  },
  openai: {
    answer: (text) => ({
      id: 'resp_01',
      object: 'response',
      created_at: 1765360000,
      status: 'completed',
      model: 'gpt-6-astra',
      output: [{ id: 'msg_01', type: 'message', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }],
      incomplete_details: null,
      usage: { input_tokens: 900, output_tokens: 700, total_tokens: 1600 },
    }),
    refusal: {
      id: 'resp_02',
      object: 'response',
      created_at: 1765360000,
      status: 'incomplete',
      model: 'gpt-6-astra',
      output: [],
      incomplete_details: { reason: 'content_filter' },
      usage: { input_tokens: 900, output_tokens: 0, total_tokens: 900 },
    },
    address: 'https://api.openai.com/v1/responses',
    keyHeader: ['authorization', 'Bearer the-key'],
  },
  google: {
    answer: (text) => ({
      candidates: [{ content: { parts: [{ text }], role: 'model' }, finishReason: 'STOP', index: 0 }],
      usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 700, totalTokenCount: 1600 },
      modelVersion: 'gemini-4-argon',
    }),
    refusal: {
      candidates: [{ finishReason: 'SAFETY', index: 0 }],
      usageMetadata: { promptTokenCount: 900, totalTokenCount: 900 },
      modelVersion: 'gemini-4-argon',
    },
    address: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-argon:generateContent',
    keyHeader: ['x-goog-api-key', 'the-key'],
  },
  compatible: {
    answer: (text) => ({
      id: 'chatcmpl-01',
      object: 'chat.completion',
      created: 1765360000,
      model: 'a-local-model',
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 900, completion_tokens: 700, total_tokens: 1600 },
    }),
    refusal: {
      id: 'chatcmpl-02',
      object: 'chat.completion',
      created: 1765360000,
      model: 'a-local-model',
      choices: [{ index: 0, message: { role: 'assistant', content: '' }, finish_reason: 'content_filter' }],
      usage: { prompt_tokens: 900, completion_tokens: 0, total_tokens: 900 },
    },
    address: 'https://models.example.eu/v1/chat/completions',
    keyHeader: ['authorization', 'Bearer the-key'],
  },
};

function generatorFor(provider: Provider, fetch: typeof globalThis.fetch) {
  const extra = provider === 'compatible' ? { baseUrl: 'https://models.example.eu/v1', model: 'a-local-model' } : {};
  return aiSdkGenerator(providerModel({ provider, apiKey: 'the-key', fetch, ...extra }));
}
const waiting = () => new AbortController().signal;

afterEach(() => {
  vi.useRealTimers();
});

describe.each(['anthropic', 'openai', 'google', 'compatible'] as const)('the %s adapter', (provider) => {
  const { answer, refusal, address, keyHeader } = wire[provider];

  it('hands back what the model wrote, as data', async () => {
    const network = replay({ body: answer(JSON.stringify(picture)) });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(result).toEqual({ ok: true, output: picture });
  });

  it('calls the provider at its own address, with the key, once', async () => {
    const network = replay({ body: answer(JSON.stringify(picture)) });
    await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(network.calls).toHaveLength(1);
    expect(network.calls[0]?.url).toBe(address);
    expect(network.calls[0]?.headers.get(keyHeader[0])).toBe(keyHeader[1]);
  });

  it('sends the rules, the word and the interest, and asks for the domain’s form', async () => {
    const network = replay({ body: answer(JSON.stringify(picture)) });
    await generatorFor(provider, network.fetch).generate(request, waiting());
    const sent = network.calls[0]?.text ?? '';
    expect(sent).toContain('«παπί»');
    expect(sent).toContain('<interest>τα τρένα</interest>');
    expect(sent).toContain('lessonObject');
    expect(sent).toContain('additionalProperties');
  });

  it('does not judge the answer: a picture the domain would refuse comes back all the same', async () => {
    const odd = { ...picture, sentence: '<script>alert(1)</script>', extra: 'x' };
    const network = replay({ body: answer(JSON.stringify(odd)) });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(result).toEqual({ ok: true, output: odd });
  });

  it.each([
    ['is cut off in the middle', JSON.stringify(picture).slice(0, 120)],
    ['is prose', 'Ορίστε η εικόνα που ζήτησες!'],
    ['is empty', ''],
  ])('says it could not read an answer that %s', async (_, text) => {
    const network = replay({ body: answer(text) });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(result).toEqual({ ok: false, why: 'unreadable' });
  });

  it('says so when the provider would not write about this', async () => {
    const network = replay({ body: refusal });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(result).toEqual({ ok: false, why: 'refused' });
  });

  it.each([401, 403])('says the key was not accepted on a %i, without trying again', async (status) => {
    const network = replay({ status, body: { error: { type: 'authentication_error', message: 'invalid key the-key', code: status, status: 'UNAUTHENTICATED' } } });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(result).toEqual({ ok: false, why: 'key' });
    expect(network.calls).toHaveLength(1);
  });

  it('tries once more when the provider is busy, then says so', async () => {
    vi.useFakeTimers();
    const network = replay({ status: 429, body: { error: { type: 'rate_limit_error', message: 'slow down', code: 429, status: 'RESOURCE_EXHAUSTED' } } });
    const pending = generatorFor(provider, network.fetch).generate(request, waiting());
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ ok: false, why: 'busy' });
    expect(network.calls).toHaveLength(2);
  });

  it('gives the picture when the second try works', async () => {
    vi.useFakeTimers();
    const network = replay({ status: 503, body: { error: { type: 'overloaded_error', message: 'overloaded', code: 503, status: 'UNAVAILABLE' } } }, { body: answer(JSON.stringify(picture)) });
    const pending = generatorFor(provider, network.fetch).generate(request, waiting());
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ ok: true, output: picture });
  });

  it('says the provider cannot be reached when it keeps failing', async () => {
    vi.useFakeTimers();
    const network = replay({ status: 500, body: { error: { type: 'api_error', message: 'boom', code: 500, status: 'INTERNAL' } } });
    const pending = generatorFor(provider, network.fetch).generate(request, waiting());
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ ok: false, why: 'unavailable' });
  });

  it('says the provider cannot be reached when there is no network', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof globalThis.fetch;
    const pending = generatorFor(provider, fetch).generate(request, waiting());
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ ok: false, why: 'unavailable' });
  });

  /** A network that never answers, and gives up the way `fetch` does when it is told to stop. */
  const silence = () =>
    vi.fn(
      (_input: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          const stopped = () => reject(new DOMException('aborted', 'AbortError'));
          if (init?.signal?.aborted) stopped();
          init?.signal?.addEventListener('abort', stopped);
        }),
    );

  it('stops when whoever asked stops waiting', async () => {
    const stop = new AbortController();
    const fetch = silence();
    const pending = generatorFor(provider, fetch as unknown as typeof globalThis.fetch).generate(request, stop.signal);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    stop.abort();
    expect(await pending).toEqual({ ok: false, why: 'stopped' });
  });

  it('does not call the provider for someone who already stopped waiting', async () => {
    const stop = new AbortController();
    stop.abort();
    const result = await generatorFor(provider, silence() as unknown as typeof globalThis.fetch).generate(request, stop.signal);
    expect(result).toEqual({ ok: false, why: 'stopped' });
  });

  it('gives up on a provider that never answers', async () => {
    const extra = provider === 'compatible' ? { baseUrl: 'https://models.example.eu/v1', model: 'a-local-model' } : {};
    const impatient = aiSdkGenerator(providerModel({ provider, apiKey: 'the-key', fetch: silence() as unknown as typeof globalThis.fetch, ...extra }), 40);
    expect(await impatient.generate(request, waiting())).toEqual({ ok: false, why: 'unavailable' });
  });

  it('never puts the key in what it says went wrong', async () => {
    const network = replay({ status: 401, body: { error: { type: 'authentication_error', message: 'invalid key the-key' } } });
    const result = await generatorFor(provider, network.fetch).generate(request, waiting());
    expect(JSON.stringify(result)).not.toContain('the-key');
  });
});

describe('what each provider is asked to do with the request', () => {
  it('asks OpenAI not to keep it', async () => {
    const network = replay({ body: wire.openai.answer(JSON.stringify(picture)) });
    await generatorFor('openai', network.fetch).generate(request, waiting());
    expect(network.calls[0]?.body.store).toBe(false);
  });

  it('asks Claude for a modest amount of thinking and holds it to the form', async () => {
    const network = replay({ body: wire.anthropic.answer(JSON.stringify(picture)) });
    await generatorFor('anthropic', network.fetch).generate(request, waiting());
    const body = network.calls[0]?.body as { model?: string; output_config?: { effort?: string; format?: { type?: string } } };
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.output_config?.effort).toBe('medium');
    expect(body.output_config?.format?.type).toBe('json_schema');
  });

  it('uses the model the owner names', async () => {
    const network = replay({ body: wire.anthropic.answer(JSON.stringify(picture)) });
    await aiSdkGenerator(providerModel({ provider: 'anthropic', apiKey: 'the-key', model: 'claude-sonnet-5-5', fetch: network.fetch })).generate(request, waiting());
    expect(network.calls[0]?.body.model).toBe('claude-sonnet-5-5');
  });

  it('will not reach a compatible server without an address and a model', () => {
    expect(() => providerModel({ provider: 'compatible', apiKey: 'the-key' })).toThrow();
  });
});
