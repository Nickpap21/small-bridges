import { isRecord } from '../curriculum/shapes';
import { approveDraft, isApproved, parseDraft, readApproval, type Approval, type Draft, type DraftCheck, type DraftProblem } from './draft';

/**
 * A lesson being made ready for one child: the picture that was proposed for
 * it and, once the guardian has looked at it, their approval. This is what
 * the guardian's pages work on. A lesson package can only be built from a
 * preparation that `isReady`.
 */
export interface Preparation {
  lessonId: string;
  draft: Draft;
  /** Null until the guardian approves the draft exactly as it stands. */
  approval: Approval | null;
}

/** The guardian's pages, in the order they are walked. */
export const PREPARATION_STEPS = ['interest', 'preview', 'ready'] as const;
export type PreparationStep = (typeof PREPARATION_STEPS)[number];

/** Starts from a proposed picture. Whoever proposed it, nobody has approved it for this child yet. */
export function prepare(draft: Draft): Preparation {
  return { lessonId: draft.lessonId, draft, approval: null };
}

export function approvePreparation(preparation: Preparation, at: string): Preparation {
  return { ...preparation, approval: approveDraft(preparation.draft, 'guardian', at) };
}

export function isReady(preparation: Preparation): boolean {
  return isApproved(preparation.draft, preparation.approval);
}

/** A page opens only when the ones before it are done: no preview without a picture, no "ready" without an approval. */
export function stepOpen(preparation: Preparation | null, step: PreparationStep): boolean {
  if (step === 'interest') return true;
  if (preparation === null) return false;
  return step === 'preview' || isReady(preparation);
}

/** What a guardian may put in their own words. The picture, the tag and the lesson's word are not theirs to change here. */
export interface Rewording {
  sentence?: string;
  /** What the caption says in «Δείχνω». */
  caption?: string;
}

export type RewordResult = { ok: true; preparation: Preparation } | { ok: false; problem: DraftProblem };

/**
 * Replaces the sentence or the caption with the guardian's words. The new
 * text passes the same checks as any draft, and an approval given to the old
 * words does not carry over to the new ones.
 */
export function reword(preparation: Preparation, words: Rewording, check: DraftCheck): RewordResult {
  const { draft } = preparation;
  const result = parseDraft(
    {
      ...draft,
      lesson: draft.lessonId,
      sentence: words.sentence ?? draft.sentence,
      caption: { tag: draft.caption.tag, text: words.caption ?? draft.caption.text },
    },
    check,
  );
  if (!result.ok) return { ok: false, problem: result.problem };
  const approval = isApproved(result.draft, preparation.approval) ? preparation.approval : null;
  return { ok: true, preparation: { lessonId: preparation.lessonId, draft: result.draft, approval } };
}

/**
 * Reads a preparation from storage, which is not trusted: the draft is
 * validated again for its lesson, and an approval counts only if it is one
 * and still matches the draft. Null when there is no usable picture.
 */
export function readPreparation(raw: unknown, check: DraftCheck): Preparation | null {
  if (!isRecord(raw) || raw.lessonId !== check.lessonId || !isRecord(raw.draft)) return null;
  const result = parseDraft({ ...raw.draft, lesson: raw.draft.lessonId }, check);
  if (!result.ok) return null;
  const approval = readApproval(raw.approval);
  return { lessonId: check.lessonId, draft: result.draft, approval: isApproved(result.draft, approval) ? approval : null };
}
