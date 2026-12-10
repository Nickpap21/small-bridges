import { CODE_LENGTH, readCode } from '@small-bridges/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { useAccount } from '../app/tablet';
import { FlowShell, PhoneButton, TextField } from '../ui/notebook';
import { ACCOUNT_PATH, useReturn, withReturn } from './account-path';
import styles from './pages.module.css';

/** How long this page waits for the tablet to finish its side: a little longer than the tablet takes to ask. */
const WAIT_TRIES = 8;
const WAIT_MS = 600;

const KNOWN_PROBLEMS = ['bad-code', 'no-such-code', 'too-many', 'offline'] as const;
type Problem = (typeof KNOWN_PROBLEMS)[number] | 'other';

/**
 * Pairing a tablet, from the guardian's side: the tablet shows a code and the
 * guardian, who is signed in, types it here. The design draws no page for
 * this; it follows the pages of preparing a lesson.
 */
export function AddTablet() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const account = useAccount();
  const back = useReturn(ACCOUNT_PATH);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  if (account.email === null) return <Navigate to={withReturn(ACCOUNT_PATH, back)} replace />;

  const digits = readCode(code);
  const pair = async () => {
    if (!digits) return setProblem('bad-code');
    setBusy(true);
    setProblem(null);
    const before = await account.look();
    const answer = await account.addTablet(digits);
    if (answer.ok) {
      // The tablet picks up its side of the pairing within a few seconds. The page waits for it, so the next page shows it.
      const had = before.ok ? before.value.tablets.length : 0;
      for (let tries = 0; tries < WAIT_TRIES; tries += 1) {
        const now = await account.look();
        if (!now.ok || now.value.tablets.length > had) break;
        await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      }
      return void navigate(back);
    }
    setBusy(false);
    setProblem(KNOWN_PROBLEMS.find((known) => known === answer.error) ?? 'other');
  };
  return (
    <div className={styles.desk}>
      <FlowShell title={t('account.addTablet.cover')} back={back} backLabel={t('prepare.back')}>
        <h1 className={styles.title}>{t('account.addTablet.title')}</h1>
        <p className={styles.hint}>{t('account.addTablet.how')}</p>
        <TextField id="tablet-code" kind="code" label={t('account.addTablet.code')} value={code} onChange={setCode} maxLength={CODE_LENGTH + 1} problem={problem && t(`account.addTablet.problems.${problem}`)} />
        <div className={styles.bottom}>
          {busy && (
            <p className={styles.hint} role="status">
              {t('account.addTablet.busy')}
            </p>
          )}
          <PhoneButton disabled={busy || !digits} onPress={() => void pair()}>
            {t('account.addTablet.go')}
          </PhoneButton>
        </div>
      </FlowShell>
    </div>
  );
}
