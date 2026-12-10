import { PREPARATION_STEPS, stepOpen, type Preparation, type PreparationStep } from '@small-bridges/domain';

/** The address of each page, in Greek written with Latin letters like the design boards. */
const STEP_ADDRESS: Record<PreparationStep, string> = { interest: 'endiaferon', preview: 'proepiskopisi', ready: 'etoimo' };

export const LESSONS_PATH = '/gonios/mathimata';

export function preparePath(lessonId: string, step: PreparationStep): string {
  return `${LESSONS_PATH}/${lessonId}/${STEP_ADDRESS[step]}`;
}

/** The furthest page this lesson's preparation has reached: where the guardian picks it up again. */
export function furthestStep(preparation: Preparation | null): PreparationStep {
  return [...PREPARATION_STEPS].reverse().find((step) => stepOpen(preparation, step)) ?? 'interest';
}
