/**
 * The eight stages of a lesson, shown to the child as planks of a bridge.
 * The first seven can be reordered per child; `show` is always last.
 */
export const STAGES = ['see', 'listen', 'solve', 'write', 'make', 'read', 'play', 'show'] as const;

export type Stage = (typeof STAGES)[number];
export type MovableStage = Exclude<Stage, 'show'>;

export const DEFAULT_ORDER: readonly MovableStage[] = ['see', 'listen', 'solve', 'write', 'make', 'read', 'play'];

function isMovableStage(value: unknown): value is MovableStage {
  return typeof value === 'string' && (DEFAULT_ORDER as readonly string[]).includes(value);
}

/**
 * Turns whatever was saved into a full, valid order. Unknown and repeated
 * entries are dropped, missing stages are added in the default order, and
 * `show` is appended here so that nothing upstream can move it.
 */
export function buildStageOrder(saved?: unknown): Stage[] {
  const order: MovableStage[] = [];
  if (Array.isArray(saved)) {
    for (const entry of saved) {
      if (isMovableStage(entry) && !order.includes(entry)) order.push(entry);
    }
  }
  for (const stage of DEFAULT_ORDER) {
    if (!order.includes(stage)) order.push(stage);
  }
  return [...order, 'show'];
}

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
