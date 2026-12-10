# 0005 · AI behind one port; output is untrusted; approval is a domain rule

**Status:** Accepted (2026-12-09). Provider default and data location are open (plan, question 12). Built in Milestone 3; ADR 0016 refines the port's signature and records what building it decided.

## Context

The parent types the child's interest; AI proposes a picture and a sentence. Several providers must be supported, the app owner pays by default with a per-family cap, and a family may bring its own key. Nothing generated may reach a child unapproved.

## Decision

**One port** in `lesson-preparation`:

```ts
interface LessonGenerator {
  generate(request: {
    lesson: { word: string; article: string; objectDescription: string };
    interest: string;          // the parent's words, length-limited
    palette: string[];         // allowed colour names
  }, signal: AbortSignal): Promise<unknown>;   // unknown on purpose
}
```

The port returns `unknown`. The domain, not the adapter, turns it into a draft by parsing it against the draft schema (sentence, caption and tag, tappable words, scene per ADR 0004, placement of the lesson object) and applying the lesson rules: the sentence and caption contain the target word exactly, lengths are within limits, tappable words are short Greek nouns. A result that fails is discarded and the parent sees "δοκίμασε ξανά", never a partial picture.

**Adapters** for Anthropic, OpenAI, Google and any OpenAI-compatible endpoint, all through the AI SDK's structured output, plus a deterministic fake used in CI and previews. The prompt is built in the domain (one prompt, tested) and follows the prototype's: simple Greek for a six-year-old, calm and concrete, the app draws the target object, no text in the picture, no faces, no brands or characters.

**Approval** is a domain rule, not a screen: a draft has a content hash; approval records who approved which hash and when; any edit changes the hash; the package builder accepts only a draft whose current hash is approved.

**Keys and limits.** The owner's key lives in server configuration. A family's own key is encrypted with a server-held key before storage, used only server-side, and no endpoint returns it (the client sees "a key is set" and its last four characters). Generation runs only on the server. Each family has a usage cap counted per generation; the cap does not apply to its own key.

**What is sent.** The lesson word, the interest text and the palette. Never the child's name, token, settings or notes. The interest field tells the parent this in plain words.

## Consequences

- Adding or swapping a provider touches one adapter.
- Contract tests replay recorded provider responses, including malformed ones, so CI makes no live AI calls.
- Prompt injection through the interest text can at worst produce a draft that fails validation or that the parent declines; it cannot reach the child or the page as markup.
