import { describe, expect, it } from 'vitest';
import { DEFAULT_ORDER, STAGES, buildStageOrder } from './stages';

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
