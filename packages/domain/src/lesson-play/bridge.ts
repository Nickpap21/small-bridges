import type { Stage } from '../curriculum/stages';

/** Where the lesson object stands on the bridge. Steps are counted from 1. */
export type BridgePosition = { at: 'start' } | { at: 'end' } | { at: Stage; step?: { index: number; of: number } };

export type PlankState = 'crossed' | 'current' | 'ahead';
export type StepState = 'done' | 'current' | 'ahead';

export interface Plank {
  stage: Stage;
  state: PlankState;
  /** The small dashes on the current plank; empty when the stage has no steps. */
  steps: StepState[];
}

export interface BridgeView {
  objectOn: 'start' | 'end' | Stage;
  planks: Plank[];
}

export function bridgeView(order: readonly Stage[], position: BridgePosition): BridgeView {
  const currentIndex = position.at === 'start' ? -1 : position.at === 'end' ? order.length : order.indexOf(position.at);
  const planks = order.map((stage, index): Plank => {
    const state: PlankState = index < currentIndex ? 'crossed' : index === currentIndex ? 'current' : 'ahead';
    const step = state === 'current' && position.at !== 'start' && position.at !== 'end' ? position.step : undefined;
    const steps = step
      ? Array.from({ length: step.of }, (_, i): StepState => (i + 1 < step.index ? 'done' : i + 1 === step.index ? 'current' : 'ahead'))
      : [];
    return { stage, state, steps };
  });
  return { objectOn: position.at, planks };
}
