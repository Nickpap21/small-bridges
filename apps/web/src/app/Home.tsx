import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../ui/Icon';
import styles from './Home.module.css';

const PAGES = [
  { to: '/paidi', title: 'home.start', hint: 'home.startHint' },
  { to: '/gonios', title: 'home.notebook', hint: 'home.notebookHint' },
  { to: '/syskevi', title: 'home.device', hint: 'home.deviceHint' },
  { to: '/gallery', title: 'home.gallery', hint: 'home.galleryHint' },
] as const;

/** The front door while the app is being built: a plain list of what exists so far. */
export function Home() {
  const { t } = useTranslation();
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('home.title')}</h1>
      <p className={styles.lead}>{t('home.lead')}</p>
      <nav aria-label={t('home.pages')}>
        <ul className={styles.list}>
          {PAGES.map((page) => (
            <li key={page.to}>
              <Link to={page.to} className={styles.card}>
                <span className={styles.cardText}>
                  <span className={styles.cardTitle}>{t(page.title)}</span>
                  <span className={styles.cardHint}>{t(page.hint)}</span>
                </span>
                <Icon name="chevron" size={24} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
