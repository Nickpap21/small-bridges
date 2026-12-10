import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import { buildBundledPackage, defaultChild } from '../content/bundled';
import { createLessonMachine } from './machine';
import { usableSnapshot } from './restore';

const pkg = buildBundledPackage(defaultChild);
const machine = createLessonMachine(pkg);

function savedAfter(...events: Parameters<ReturnType<typeof createActor<typeof machine>>['send']>[0][]) {
  const actor = createActor(machine).start();
  for (const event of events) actor.send(event);
  return JSON.parse(JSON.stringify(actor.getPersistedSnapshot())) as Record<string, unknown>;
}

describe('a saved place in the lesson', () => {
  it('is used when it is one the lesson can be in', () => {
    const saved = savedAfter({ type: 'START' }, { type: 'TOUCH', word: 'παπί' }, { type: 'NEXT' });
    const usable = usableSnapshot(machine, pkg, saved);
    expect(usable).toBeDefined();
    expect(createActor(machine, { snapshot: usable }).start().getSnapshot().value).toBe('listen');
  });

  it('is dropped when it is not a saved lesson at all', () => {
    for (const nonsense of [null, undefined, 'listen', 7, [], {}, { value: 'listen' }]) expect(usableSnapshot(machine, pkg, nonsense)).toBeUndefined();
  });

  it('is dropped when it names a stage or a step the lesson does not have', () => {
    const saved = savedAfter({ type: 'START' });
    expect(usableSnapshot(machine, pkg, { ...saved, value: 'dessert' })).toBeUndefined();
    expect(usableSnapshot(machine, pkg, { ...saved, value: { solve: 'guess' } })).toBeUndefined();
  });

  it('is dropped when its progress does not have the shape of this lesson’s progress', () => {
    const saved = savedAfter({ type: 'START' });
    expect(usableSnapshot(machine, pkg, { ...saved, context: {} })).toBeUndefined();
    expect(usableSnapshot(machine, pkg, { ...saved, context: { progress: { see: 'yes' } } })).toBeUndefined();
    const context = saved.context as { progress: Record<string, unknown> };
    expect(usableSnapshot(machine, pkg, { ...saved, context: { progress: { ...context.progress, write: { mode: 'cards' } } } })).toBeUndefined();
  });

  it('is dropped when the lesson was already over', () => {
    const saved = savedAfter({ type: 'START' });
    expect(usableSnapshot(machine, pkg, { ...saved, status: 'done' })).toBeUndefined();
  });
});
