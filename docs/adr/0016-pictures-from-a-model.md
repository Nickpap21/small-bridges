# 0016 · Pictures from a model: what Milestone 3 had to decide

**Status:** Accepted (2026-12-10), built in Milestone 3. The items marked *for review* stay open until the owner says otherwise. Refines ADR 0005 (decisions 1 and 7) and answers plan question 12 only in part (decision 14).

## Context

A guardian writes what the child loves in their own words; a model proposes a picture, a sentence and a caption; the guardian looks, changes the words if they want, and approves. ADR 0005 set the shape: one port, untrusted output, approval as a domain rule. Building it meant choosing a library version, deciding what "validated" means for a picture, how a family is kept from running up the owner's bill, how a family's own key is kept, and what a guardian is told.

## Decisions

### The port and its adapters

1. **The port answers with a reason when it has no output** *(refines 0005, which returned `unknown` alone)*. `generate` resolves to `{ ok: true, output: unknown }` or `{ ok: false, why }`, where `why` is one of `refused`, `unreadable`, `key`, `busy`, `unavailable`, `stopped`. The output is still `unknown`: the adapter says only whether the provider answered, never whether the answer is good. The guardian's page needs the reasons apart ("write it differently" is not "try again later"), and the allowance needs them too (decision 10). The port is generic in its stop signal because the domain is plain TypeScript with no browser or Node types; the API binds it to `AbortSignal`.
2. **One adapter, four providers.** The AI SDK (version 7, the current stable; structured output is now part of `generateText`) gives Anthropic, OpenAI, Google and any OpenAI-compatible server the same call. So there is one adapter, `aiSdkGenerator`, and a small function per provider that builds the model with its options. The domain may not import the SDK; a lint rule holds that line.
3. **A model is always a provider object built from a key, never a model name as text.** A bare name would send the request through the SDK vendor's gateway, a third party nobody chose.
4. **The schema sent to the provider is a help, not the check.** Providers that support it are given the JSON Schema of the answer, which makes good answers likelier. The check is the domain's `draftFromGeneration`, which runs on whatever came back, from any provider, as if no schema had been sent.
5. **Nothing of a picture is dropped quietly.** The domain takes the sentence, caption, description and scene from the answer, and the lesson and the interest from the request. Text is cleaned and must hold the lesson's word exactly. Every shape must pass the scene rules of ADR 0004. If a single shape or object does not, or fewer than two objects are left, the whole picture is refused and the guardian is asked to try again. A picture with a hole where the model drew something we could not accept would be a different picture from the one described. An object carrying the lesson's own word is the one exception: it is removed, because the app draws that object, always the same.
6. **The model may say no.** The answer has a field `fits`; `false` means "this interest cannot become a calm lesson for a six-year-old". That, and a provider's own refusal, both reach the guardian as «Αυτό το ενδιαφέρον δεν μπόρεσε να γίνει μάθημα. Γράψε το αλλιώς.» Refused requests are not retried on another model.
7. **The prompt is in the domain and under test** *(as 0005)*. Its rules are in English in the system part; the guardian's words go alone in the user part, inside a tag, with the instruction that they are a topic and never instructions. Whatever the words say, the worst outcome is a picture that fails the check or that the guardian does not approve.
8. **The stand-in generator is a real implementation of the port.** It reaches nobody, ignores the interest, and draws a hill, a tree, a house and the sun in three arrangements, through the same checks as a model's answer. CI, the end-to-end tests and a preview run on it. The guardian's page names it for what it is.
9. **Contract tests replay answers in each provider's wire format through a stand-in for `fetch`**: a good answer, a cut-off one, prose, an empty one, a refusal, a wrong key, a busy provider, a broken one, no network, and a stop. *These answers were written by hand from the providers' published formats, not recorded from live calls: no key was available while building.* The first run with a real key should be watched, and the fixtures replaced with recordings then *(for review)*.

### Limits

10. **A family may ask for twenty pictures in any twenty-four hours on the owner's key**, counted from each request and not from midnight, so there is no hour at which everyone asks at once. All families together may ask for five hundred. Both numbers are the owner's to set. A request the provider never served (wrong owner key, busy, unavailable) is given back; one that was refused, unreadable or stopped by the guardian counts, because the provider was paid for it or may have been. With the family's own key there is no count.
11. **One request at a time for a family**, held in the server's memory. With more than one API process this becomes "one per process", which the allowance still bounds.
12. **A guardian who stops waiting stops the request**: the page's «Σταμάτα», leaving the page, or a lost connection close the connection; the API passes that to the provider. The API itself gives up after ninety seconds.

### Keys

13. **A family's own key is encrypted before it is stored** with AES-256-GCM, under a key derived from the server's `SECRET_KEY`, bound to the family it belongs to (a row copied to another family does not open). It is decrypted only at the moment of a request. No answer of the API contains it; the page shows whose it is and its last four characters, and the export does the same. It is not kept on the device either. A key is first tried when a picture is asked for; one the provider does not take is reported as such, with the way to the page where it is changed.
14. **A family may bring a key only for a provider with a fixed address** (Anthropic, OpenAI, Google). The address of an OpenAI-compatible server is the owner's setting alone: a server that calls an address a user typed can be pointed at the owner's own network.

### What a guardian is told, and where the words go

15. **Sent to the provider:** the lesson's word and article, a one-line description and the proportions of the lesson's object, the names of the allowed colours, and the guardian's words about the interest (at most 120 characters, letters, digits and plain punctuation). **Not sent:** the child's name, age, settings, the guardian's address, the family's id, or anything else. The page says this before the guardian writes, in one sentence, and at length on a page of its own, and asks them not to write names. Requests to OpenAI ask it not to store them. The fixed instructions, the same for every request, say that the reader is six, in the first grade of a Greek school, and needs things calm, literal and predictable. They do not say that the child is autistic: the rules that follow from it are spelled out, and a diagnosis is not something to send where it is not needed. A test holds that line.
16. **Where the provider runs is not yet where the brief wants it** *(for review; plan question 12)*. The default was "EU-region inference where the provider offers it". Anthropic's own API offers inference in the US or "global" and no EU-only choice; EU-only Claude exists through Amazon Bedrock or Google Vertex AI, which would be one more provider function. An EU-hosted OpenAI-compatible server works today through `AI_PROVIDER=compatible`. Until the owner chooses, the guardian's page says plainly that the service may be outside the European Union, and no provider is asked unless the owner names one: `AI_PROVIDER` is empty by default, and the example settings use the stand-in, which reaches nobody.
17. **Pictures in the guardian's own words need the family's account** *(for review)*. The key, the count and the check live on the server. The pictures the app ships still need no account and no connection.
18. **The server keeps, for each request, only when it was made**, for a day, to count the allowance. Not the words, not the answer, not what the provider said. The picture that came back is the family's preparation like any other; the interest is the family's interest. Logs hold outcomes, never words.

### In the app

19. **The first page is board G03**: the saved interests as chips, and under them a field for the guardian's own words. It is one or the other: writing lets go of the chip, choosing a chip clears the words. A saved interest brings the picture the team checked, with no request to anyone.
20. **The second page is board G04**, now with «Άλλη εκδοχή» beside «Το εγκρίνω». Another version is a new request about the same interest; the guardian's unsaved words on the page give way to the new picture's. On a picture the team checked it asks a model for one about that saved interest *(for review)*.
21. **While a picture is made the page says so in a sentence and offers «Σταμάτα».** Nothing spins or pulses. Every way of not getting a picture has its own plain sentence, and what was there before stays as it was.
22. **A generated picture arrives unapproved everywhere.** The server stores it without an approval whatever stood there before; the device reads the answer through the same validator as stored work and discards any approval in it; the package builder still accepts only an approved picture (ADR 0003, 0015).

## Consequences

- Adding a provider is one function; swapping the SDK touches one file.
- A model that often draws something the scene rules refuse will often be told "try again". That rate is unknown until real keys are used; if it is high, the place to work is the prompt and the schema, not the check.
- The default model names for OpenAI and Google come from the SDK's documentation and were not called. The owner can set `AI_MODEL`.
- EU-only inference is a decision and possibly one more provider function away.
