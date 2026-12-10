import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useFamily } from '../app/tablet';
import { bundledLesson, demoNote } from '../content/bundled';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { SchoolWord } from '../ui/SchoolWord';
import { DottedRule, PhoneButton, SectionLabel, StickyNote } from '../ui/notebook';
import styles from './pages.module.css';
import { furthestStep, preparePath } from './prepare-path';

/** Board G01: the teacher's note, the class lesson, and one tap to open it. */
export function NotebookToday() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const family = useFamily();
  // The class lesson is the one the teacher's note is about.
  const { lesson, object, bookTitle, unitTitle } = bundledLesson;
  const note = demoNote;
  // One tap when the lesson is ready. Otherwise the tap leads to what is left to do, which is never more than approving the picture.
  const open = () => void navigate(family.openHere(lesson.id) ? '/paidi' : preparePath(lesson.id, furthestStep(family.preparations[lesson.id] ?? null)));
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
              {bookTitle} · {unitTitle}
            </p>
          </div>
          <LessonObjectSvg object={object} width={124} />
        </div>
      </section>
      <p className={styles.interest}>
        <span>
          <strong>{t('notebook.loves')}</strong> {family.interest}
        </span>
        <Link to={preparePath(lesson.id, 'interest')} className={styles.link}>
          {t('notebook.change')}
        </Link>
      </p>
      <div className={styles.bottom}>
        <PhoneButton onPress={open}>{t('notebook.openLesson', { word: lesson.word })}</PhoneButton>
      </div>
    </>
  );
}
