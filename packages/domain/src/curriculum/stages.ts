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

/**
 * The order with one stage a place earlier (-1) or later (1). At either end
 * nothing changes, and `show` neither moves nor is passed.
 */
export function moveStage(order: unknown, stage: MovableStage, by: -1 | 1): Stage[] {
  const full = buildStageOrder(order);
  const movable = full.slice(0, -1);
  const from = movable.indexOf(stage);
  const other = movable[from + by];
  if (from === -1 || other === undefined) return full;
  return buildStageOrder(movable.map((entry, index) => (index === from ? other : index === from + by ? stage : entry)));
}
