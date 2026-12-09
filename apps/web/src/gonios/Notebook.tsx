import { useTranslation } from 'react-i18next';
import { useMotionLevel } from '../app/motion';
import { NotebookShell } from '../ui/notebook';
import { ChildSettings } from './ChildSettings';
import { NotebookToday } from './NotebookToday';
import { notebookFrame, type NotebookTab } from './notebook-frame';
import styles from './pages.module.css';

/** The parent's notebook on a phone. Each tab is its own address, so "back" works. */
export function Notebook({ tab }: { tab: NotebookTab }) {
  const { t } = useTranslation();
  const [motion, setMotion] = useMotionLevel();
  return (
    <div className={styles.desk}>
      <NotebookShell {...notebookFrame(t)} activeTab={tab} dense={tab === 'child'}>
        {tab === 'notes' && <NotebookToday />}
        {tab === 'lessons' && (
          <>
            <h1 className={styles.title}>{t('notebook.lessonsTitle')}</h1>
            <p className={styles.soon}>{t('notebook.lessonsSoon')}</p>
          </>
        )}
        {tab === 'child' && <ChildSettings motion={motion} onMotion={setMotion} />}
      </NotebookShell>
    </div>
  );
}
