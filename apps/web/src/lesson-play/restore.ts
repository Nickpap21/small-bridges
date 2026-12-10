import { startProgress, type LessonPackage } from '@small-bridges/domain';
import { createActor, type SnapshotFrom } from 'xstate';
import type { LessonMachine } from './machine';

/** Same keys, same kinds of value. Lists may be of any length. */
function sameShape(value: unknown, model: unknown): boolean {
  if (Array.isArray(model)) return Array.isArray(value);
  if (model === null || typeof model !== 'object') return model === null ? true : typeof value === typeof model;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const given = value as Record<string, unknown>;
  return Object.entries(model).every(([key, part]) => key in given && sameShape(given[key], part));
}

/**
 * Decides whether a saved place in the lesson can be used. Storage is not
 * trusted: the saved state must be one this machine has and its progress
 * must have the shape this lesson's progress has. Anything else is dropped
 * and the lesson starts at the beginning, which is always safe.
 */
export function usableSnapshot(machine: LessonMachine, pkg: LessonPackage, saved: unknown): SnapshotFrom<LessonMachine> | undefined {
  if (saved === null || typeof saved !== 'object') return undefined;
  try {
    const snapshot = createActor(machine, { snapshot: saved as SnapshotFrom<LessonMachine> }).getSnapshot();
    if (snapshot.status !== 'active') return undefined;
    if (!sameShape(snapshot.context, { progress: startProgress(pkg.lesson, pkg.child.writingMode) })) return undefined;
    // Throws when the saved state names a stage or step the machine does not have.
    machine.resolveState({ value: snapshot.value, context: snapshot.context });
    return saved as SnapshotFrom<LessonMachine>;
  } catch {
    return undefined;
  }
}
