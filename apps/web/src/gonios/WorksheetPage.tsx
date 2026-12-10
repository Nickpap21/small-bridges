import { stepOpen, worksheet, type CurriculumLesson, type Draft, type LessonObject } from '@small-bridges/domain';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';
import { useFamily } from '../app/tablet';
import { findLesson } from '../content/bundled';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { SceneSvg } from '../scene/SceneSvg';
import { PRINT_INK } from '../scene/shapes';
import { FlowShell, PhoneButton } from '../ui/notebook';
import styles from './pages.module.css';
import { LESSONS_PATH, furthestStep, preparePath } from './prepare-path';
import sheet from './worksheet.module.css';

export const worksheetPath = (lessonId: string) => `${LESSONS_PATH}/${lessonId}/fyllo`;

interface SheetProps {
  lesson: CurriculumLesson;
  object: LessonObject;
  draft: Draft;
}

/**
 * Board «Φύλλο εργασίας»: the lesson on one A4 page, for a pencil and
 * crayons. The picture is the one the guardian approved, drawn by the same
 * code as on the tablet, as lines to colour in; the lesson's object is the
 * same drawing as everywhere else.
 */
export function WorksheetSheet({ lesson, object, draft }: SheetProps) {
  const { t } = useTranslation();
  const page = worksheet(lesson);
  return (
    <article className={sheet.sheet} aria-label={t('worksheet.label', { word: page.word })}>
      <header className={sheet.head}>
        <span className={sheet.name}>
          {t('worksheet.name')}
          <span className={sheet.blank} />
        </span>
        <p className={sheet.subject}>{t('worksheet.subject', { word: page.word })}</p>
      </header>
      <section className={sheet.task}>
        <h2>{t('worksheet.colour')}</h2>
        <div className={sheet.picture}>
          <SceneSvg scene={draft.scene} object={object} mode="outline" ink={PRINT_INK} label={t('worksheet.picture')} />
        </div>
      </section>
      <section className={sheet.task}>
        <h2>{t('worksheet.trace')}</h2>
        <div className={sheet.traceLine}>
          {/* Faint on purpose, to be written over: a drawing of the word, not text to read. */}
          <svg className={sheet.traceWord} viewBox="0 0 682 110" role="img" aria-label={t('worksheet.traceWord', { word: page.word })}>
            <text x="0" y="87">{page.trace.join(' ')}</text>
          </svg>
        </div>
      </section>
      <section className={sheet.task}>
        <h2>{t('worksheet.join')}</h2>
        <p className={sheet.join}>
          {`${page.syllables.join(' + ')} =`}
          <span className={sheet.blank} />
        </p>
      </section>
      <section className={sheet.task}>
        <h2>{t('worksheet.circle', { word: page.word })}</h2>
        <ul className={sheet.choices}>
          {page.choices.map((choice) => (
            <li key={choice}>{choice}</li>
          ))}
        </ul>
      </section>
      <section className={sheet.task}>
        <h2>{t('worksheet.write')}</h2>
        <div className={sheet.writeLine} />
        <div className={sheet.writeLine} />
      </section>
      <footer className={sheet.foot}>
        <span>{t('app.name')}</span>
        <LessonObjectSvg object={object} width={44} lift="none" className={sheet.mark} />
      </footer>
    </article>
  );
}

/**
 * The worksheet of a lesson whose picture is approved: a small view of the
 * page and one button that prints it. The design draws the page itself; this
 * page around it is derived. On paper only the worksheet is there.
 */
export function WorksheetPage() {
  const { t } = useTranslation();
  const { lessonId } = useParams();
  const { preparations } = useFamily();
  const entry = findLesson(lessonId);
  if (!entry) return <Navigate to={LESSONS_PATH} replace />;

  const { lesson, object } = entry;
  const preparation = preparations[lesson.id] ?? null;
  // Nothing a guardian has not approved goes on paper either.
  if (!preparation || !stepOpen(preparation, 'ready')) return <Navigate to={preparePath(lesson.id, furthestStep(preparation))} replace />;

  const page = <WorksheetSheet lesson={lesson} object={object} draft={preparation.draft} />;
  return (
    <div className={styles.desk}>
      <FlowShell title={t('prepare.title', { word: lesson.word })} back={preparePath(lesson.id, 'ready')} backLabel={t('prepare.back')}>
        <h1 className={styles.title}>{t('worksheet.title')}</h1>
        <p className={styles.voiceLead}>{t('worksheet.lead')}</p>
        <div className={sheet.preview}>{page}</div>
        <div className={styles.bottom}>
          <p className={styles.hint}>{t('worksheet.hint')}</p>
          <PhoneButton onPress={() => window.print()}>{t('worksheet.print')}</PhoneButton>
        </div>
      </FlowShell>
      {createPortal(<div className={sheet.paper}>{page}</div>, document.body)}
    </div>
  );
}
