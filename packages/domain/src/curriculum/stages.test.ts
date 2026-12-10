import { describe, expect, it } from 'vitest';
import { DEFAULT_ORDER, STAGES, buildStageOrder, moveStage } from './stages';

describe('stage order', () => {
  it('has eight stages and Δείχνω is the last one', () => {
    expect(STAGES).toEqual(['see', 'listen', 'solve', 'write', 'make', 'read', 'play', 'show']);
    expect(buildStageOrder().at(-1)).toBe('show');
    expect(buildStageOrder()).toHaveLength(8);
  });

  it('keeps the order a parent has set and still ends with show', () => {
    const order = buildStageOrder(['listen', 'see', 'write', 'solve', 'play', 'make', 'read']);
    expect(order).toEqual(['listen', 'see', 'write', 'solve', 'play', 'make', 'read', 'show']);
  });

  it('cannot move show, even if the saved order tries to', () => {
    const order = buildStageOrder(['show', 'see', 'listen', 'solve', 'write', 'make', 'read', 'play']);
    expect(order.at(-1)).toBe('show');
    expect(order.filter((s) => s === 'show')).toHaveLength(1);
  });

  it('repairs a damaged order: unknown and repeated entries go, missing ones are added in the default order', () => {
    const order = buildStageOrder(['play', 'play', 'dance', 42, 'see']);
    expect(order).toEqual(['play', 'see', 'listen', 'solve', 'write', 'make', 'read', 'show']);
    expect(buildStageOrder('nonsense')).toEqual([...DEFAULT_ORDER, 'show']);
  });
});

describe('moving a stage', () => {
  it('swaps it with its neighbour', () => {
    expect(moveStage(buildStageOrder(), 'listen', -1).slice(0, 3)).toEqual(['listen', 'see', 'solve']);
    expect(moveStage(buildStageOrder(), 'listen', 1).slice(0, 3)).toEqual(['see', 'solve', 'listen']);
  });

  it('leaves the order alone at either end, and never moves «Δείχνω» or lets anything pass it', () => {
    const order = buildStageOrder();
    expect(moveStage(order, 'see', -1)).toEqual(order);
    expect(moveStage(order, 'play', 1)).toEqual(order);
    expect(moveStage(order, 'show' as never, -1)).toEqual(order);
    expect(moveStage(order, 'play', 1).at(-1)).toBe('show');
  });

  it('repairs a broken order before moving in it', () => {
    expect(moveStage(['show', 'play', 'play'], 'play', 1)).toEqual(['see', 'play', 'listen', 'solve', 'write', 'make', 'read', 'show']);
  });
});
