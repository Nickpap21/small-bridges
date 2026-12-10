import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFamily } from '../app/tablet';
import { demoNote, lessons } from '../content/bundled';
import { Icon } from '../ui/Icon';
import styles from './pages.module.css';
import { furthestStep, preparePath } from './prepare-path';

/** Board G02: the lessons of the school book, in the book's order. A lesson opens where its preparation was left. */
export function LessonList() {
  const { t } = useTranslation();
  const { preparations } = useFamily();
  const [first] = lessons;
  if (!first) return null;
  return (
    <>
      <header className={styles.unit}>
        <p className={styles.kicker}>{t('lessons.kicker', { book: first.bookTitle.toLocaleUpperCase('el'), unit: first.lesson.unit })}</p>
        <h1 className={styles.unitTitle}>{first.unitTitle}</h1>
      </header>
      <ul className={styles.lessons}>
        {lessons.map(({ lesson }) => (
          <li key={lesson.id}>
            <Link to={preparePath(lesson.id, furthestStep(preparations[lesson.id] ?? null))} className={styles.lessonLink}>
              <span className={styles.lessonName}>
                <span className={styles.lessonWord}>{lesson.word}</span>
                <span className={styles.lessonSyllables}>{lesson.syllables.join(' · ')}</span>
              </span>
              <span className={styles.lessonEnd}>
                {lesson.id === demoNote.lesson && <span className={styles.badge}>{t('lessons.inClass')}</span>}
                <Icon name="chevron" size={20} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
