import { useTranslation } from 'react-i18next';
import { demoLesson, demoNote } from '../app/demo';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { SchoolWord } from '../ui/SchoolWord';
import { DottedRule, PhoneButton, SectionLabel, StickyNote } from '../ui/notebook';
import styles from './pages.module.css';

/** Board G01: the teacher's note, the class lesson, and one tap to open it. */
export function NotebookToday() {
  const { t } = useTranslation();
  const lesson = demoLesson;
  const note = demoNote;
  return (
    <>
      <h1 className="visually-hidden">{t('notebook.tabs.notes')}</h1>
      <StickyNote title={t('notebook.fromSchool')}>
        <p>
          <strong>{t('notebook.today')}</strong> {note.today}
        </p>
        <p>
          <strong>{t('notebook.liked')}</strong> {note.liked}
        </p>
        <p>
          <strong>{t('notebook.needsHelp')}</strong> {note.needsHelp}
        </p>
      </StickyNote>
      <DottedRule />
      <section className={styles.lesson}>
        <SectionLabel>{t('notebook.classLesson')}</SectionLabel>
        <div className={styles.lessonRow}>
          <div className={styles.lessonText}>
            <SchoolWord text={lesson.word} size={64} />
            <p className={styles.syllables}>{lesson.syllables.join(' + ')}</p>
            <p className={styles.book}>
              {lesson.book} · {lesson.unit}
            </p>
          </div>
          <LessonObjectSvg object={lesson.object} width={124} />
        </div>
      </section>
      <p className={styles.interest}>
        <span>
          <strong>{t('notebook.loves')}</strong> {note.interest}
        </span>
        <button type="button" className={styles.link}>
          {t('notebook.change')}
        </button>
      </p>
      <div className={styles.bottom}>
        <PhoneButton>{t('notebook.openLesson', { word: lesson.word })}</PhoneButton>
      </div>
    </>
  );
}
