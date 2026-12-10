import { useEffect, useMemo, useState } from 'react';
import type { SnapshotFrom } from 'xstate';
import { useTablet } from '../app/tablet';
import { createLessonMachine, type LessonMachine } from '../lesson-play/machine';
import { usableSnapshot } from '../lesson-play/restore';
import { runKey } from '../storage/tablet';
import { LessonPlayer } from './LessonPlayer';

/**
 * The child's side: the lesson that is on this device, opened where the
 * child left it. It reads only what is stored on the device.
 */
export function LessonPage() {
  const { lesson, loadRun, saveRun, lessonSounds } = useTablet();
  // A change of the child's mark or sound makes a new package but is still the same walk.
  const walk = runKey(lesson);
  const machine = useMemo(() => createLessonMachine(lesson), [lesson]);
  const [opened, setOpened] = useState<{ walk: string; saved: SnapshotFrom<LessonMachine> | undefined } | null>(null);

  useEffect(() => {
    let current = true;
    void loadRun().then((saved) => {
      if (current) setOpened({ walk, saved: usableSnapshot(machine, lesson, saved) });
    });
    return () => {
      current = false;
    };
    // The saved place is read once per walk, not again when only the package was resealed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk]);

  // The guardian's clips this lesson names are read from the device before the lesson speaks.
  const [voice, setVoice] = useState<{ lesson: string; sounds: ReadonlyMap<string, Blob> } | null>(null);
  useEffect(() => {
    let current = true;
    void lessonSounds()
      .catch(() => new Map<string, Blob>())
      .then((sounds) => {
        if (current) setVoice({ lesson: lesson.id, sounds });
      });
    return () => {
      current = false;
    };
  }, [lesson.id, lessonSounds]);

  if (opened?.walk !== walk || voice?.lesson !== lesson.id) return null;
  return <LessonPlayer key={lesson.id} pkg={lesson} machine={machine} saved={opened.saved} sounds={voice.sounds} onSave={saveRun} />;
}
