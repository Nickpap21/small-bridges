import { useTranslation } from 'react-i18next';
import { useTablet } from '../app/tablet';
import { NotebookShell } from '../ui/notebook';
import { ChildSettings } from './ChildSettings';
import { LessonList } from './LessonList';
import { NotebookToday } from './NotebookToday';
import { notebookFrame, type NotebookTab } from './notebook-frame';
import styles from './pages.module.css';

/** The parent's notebook on a phone. Each tab is its own address, so "back" works. */
export function Notebook({ tab }: { tab: NotebookTab }) {
  const { t } = useTranslation();
  const { child } = useTablet();
  return (
    <div className={styles.desk}>
      <NotebookShell {...notebookFrame(t, child)} activeTab={tab} dense={tab === 'child'}>
        {tab === 'notes' && <NotebookToday />}
        {tab === 'lessons' && <LessonList />}
        {tab === 'child' && <ChildSettings />}
      </NotebookShell>
    </div>
  );
}
