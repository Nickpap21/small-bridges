import { describe, expect, it } from 'vitest';
import { buildStageOrder } from '../curriculum/stages';
import { bridgeView } from './bridge';

describe('bridgeView', () => {
  const order = buildStageOrder();

  it('at the start: the object stands on the near bank and no plank is crossed', () => {
    const view = bridgeView(order, { at: 'start' });
    expect(view.objectOn).toBe('start');
    expect(view.planks.map((p) => p.state)).toEqual(Array(8).fill('ahead'));
  });

  it('on a plank: earlier planks are crossed, this one is current, later ones are ahead', () => {
    const view = bridgeView(order, { at: 'solve', step: { index: 1, of: 3 } });
    expect(view.objectOn).toBe('solve');
    expect(view.planks.map((p) => p.state)).toEqual(['crossed', 'crossed', 'current', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
    expect(view.planks[2]?.steps).toEqual(['current', 'ahead', 'ahead']);
  });

  it('marks the steps inside a stage as done, current and ahead', () => {
    const view = bridgeView(order, { at: 'solve', step: { index: 3, of: 3 } });
    expect(view.planks[2]?.steps).toEqual(['done', 'done', 'current']);
    const finished = bridgeView(order, { at: 'solve', step: { index: 4, of: 3 } });
    expect(finished.planks[2]?.steps).toEqual(['done', 'done', 'done']);
  });

  it('follows the child’s own order, not the default one', () => {
    const own = buildStageOrder(['listen', 'see', 'solve', 'write', 'make', 'read', 'play']);
    const view = bridgeView(own, { at: 'see' });
    expect(view.planks.map((p) => p.stage)).toEqual(own);
    expect(view.planks.map((p) => p.state).slice(0, 3)).toEqual(['crossed', 'current', 'ahead']);
  });

  it('at the end: every plank is crossed and the object stands at the flag', () => {
    const view = bridgeView(order, { at: 'end' });
    expect(view.objectOn).toBe('end');
    expect(view.planks.every((p) => p.state === 'crossed')).toBe(true);
  });
});
