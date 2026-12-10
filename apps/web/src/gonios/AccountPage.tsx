import { CODE_LENGTH, CODE_MINUTES, readCode, readEmail } from '@small-bridges/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EXPORT_ADDRESS } from '../api/client';
import type { FamilyWork } from '../app/account';
import { useAccount } from '../app/tablet';
import { findLesson } from '../content/bundled';
import { Facts, FlowShell, ListRow, PhoneButton, SectionLabel, TextField } from '../ui/notebook';
import { ACCOUNT_PATH, ADD_TABLET_PATH, PICTURES_PATH, useReturn, withReturn } from './account-path';
import { CHILD_PATH } from './ChildName';
import styles from './pages.module.css';

/**
 * The family's account. The design draws no page for it; it follows the
 * pages of preparing a lesson. An account is offered, never required: the
 * page says what it is for and what is kept before it asks for anything.
 */
export function AccountPage() {
  const { t } = useTranslation();
  const account = useAccount();
  const back = useReturn(CHILD_PATH);
  return (
    <div className={styles.desk}>
      <FlowShell title={t('account.cover')} back={back} backLabel={t('prepare.back')}>
        {account.email === null ? <SignIn /> : <SignedIn email={account.email} back={back} />}
      </FlowShell>
    </div>
  );
}

const KNOWN_PROBLEMS = ['bad-email', 'too-many', 'mail', 'wrong', 'expired', 'offline'] as const;
type SignInProblem = (typeof KNOWN_PROBLEMS)[number] | 'other';
const problemOf = (error: string): SignInProblem => KNOWN_PROBLEMS.find((known) => known === error) ?? 'other';

/** An address, then the code that was mailed to it. No password, no name. */
function SignIn() {
  const { t } = useTranslation();
  const account = useAccount();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<SignInProblem | null>(null);
  const [busy, setBusy] = useState(false);

  const address = readEmail(email);
  const digits = readCode(code);
  const during = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    await work();
    setBusy(false);
  };
  const ask = () =>
    during(async () => {
      if (!address) return setProblem('bad-email');
      const answer = await account.askCode(address);
      if (answer.ok) setSentTo(address);
      else setProblem(problemOf(answer.error));
    });
  const signIn = () =>
    during(async () => {
      if (!sentTo || !digits) return setProblem('wrong');
      const answer = await account.signIn(sentTo, digits);
      if (answer.ok) return;
      setProblem(problemOf(answer.error));
      // A code that ran out or was used up is of no use; the page goes back to asking for one.
      if (answer.error === 'expired') {
        setSentTo(null);
        setCode('');
      }
    });
  const other = () => {
    setSentTo(null);
    setCode('');
    setProblem(null);
  };

  if (sentTo === null) {
    return (
      <>
        <h1 className={styles.title}>{t('account.signIn.title')}</h1>
        <p className={styles.hint}>{t('account.signIn.why')}</p>
        <TextField id="account-email" kind="email" label={t('account.signIn.email')} value={email} onChange={setEmail} maxLength={254} problem={problem && t(`account.signIn.problems.${problem}`)} />
        <p className={styles.hint}>{t('account.signIn.kept')}</p>
        <div className={styles.bottom}>
          <PhoneButton disabled={busy || email.trim() === ''} onPress={() => void ask()}>
            {t('account.signIn.send')}
          </PhoneButton>
        </div>
      </>
    );
  }
  return (
    <>
      <h1 className={styles.title}>{t('account.signIn.codeTitle')}</h1>
      <p className={styles.hint}>{t('account.signIn.codeSent', { email: sentTo, minutes: CODE_MINUTES })}</p>
      <TextField id="account-code" kind="code" label={t('account.signIn.code')} value={code} onChange={setCode} maxLength={CODE_LENGTH + 1} problem={problem && t(`account.signIn.problems.${problem}`)} />
      <div className={styles.bottom}>
        <PhoneButton disabled={busy || !digits} onPress={() => void signIn()}>
          {t('account.signIn.go')}
        </PhoneButton>
        <PhoneButton tone="quiet" onPress={other}>
          {t('account.signIn.other')}
        </PhoneButton>
      </div>
    </>
  );
}

type Looked = { state: 'looking' } | { state: 'seen'; family: FamilyWork } | { state: 'offline' };

/** Who is signed in, the family's tablets, and the two ways out: with everything, or leaving nothing behind. */
function SignedIn({ email, back }: { email: string; back: string }) {
  const { t } = useTranslation();
  const account = useAccount();
  const [looked, setLooked] = useState<Looked>({ state: 'looking' });
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  const { look } = account;
  useEffect(() => {
    let current = true;
    void look().then((answer) => {
      if (current) setLooked(answer.ok ? { state: 'seen', family: answer.value } : { state: 'offline' });
    });
    return () => {
      current = false;
    };
  }, [look]);

  const act = async (work: () => Promise<{ ok: boolean }>) => {
    setFailed(false);
    const answer = await work();
    if (!answer.ok) return setFailed(true);
    const again = await look();
    if (again.ok) setLooked({ state: 'seen', family: again.value });
  };

  if (asking) {
    return (
      <>
        <h1 className={styles.title}>{t('account.signedIn.forgetTitle')}</h1>
        <p className={styles.hint}>{t('account.signedIn.forgetNote')}</p>
        {failed && (
          <p className={styles.hint} role="alert">
            {t('account.signedIn.problem')}
          </p>
        )}
        <div className={styles.bottom}>
          <PhoneButton tone="quiet" onPress={() => void act(account.forgetFamily)}>
            {t('account.signedIn.forgetYes')}
          </PhoneButton>
          <PhoneButton onPress={() => setAsking(false)}>{t('account.signedIn.forgetNo')}</PhoneButton>
        </div>
      </>
    );
  }

  const sentWord = looked.state === 'seen' && looked.family.sent ? findLesson(looked.family.sent.lessonId)?.lesson.word : undefined;
  return (
    <>
      <h1 className={styles.title}>{t('account.signedIn.title')}</h1>
      <Facts rows={[{ label: t('account.signedIn.email'), value: email }]} />
      {account.unsent && (
        <p className={styles.hint} role="status">
          {t('account.signedIn.unsent')}
        </p>
      )}

      <SectionLabel>{t('account.signedIn.tablets')}</SectionLabel>
      {looked.state === 'offline' && (
        <p className={styles.hint} role="status">
          {t('account.signedIn.offline')}
        </p>
      )}
      {looked.state === 'seen' && looked.family.tablets.length === 0 && <p className={styles.hint}>{t('account.signedIn.noTablets')}</p>}
      {looked.state === 'seen' && looked.family.tablets.length > 0 && (
        <ul className={styles.tablets}>
          {looked.family.tablets.map((tablet, index) => (
            <li key={tablet.id} className={styles.tabletRow}>
              <span className={styles.tabletText}>
                <span className={styles.tabletName}>{t('account.signedIn.tablet', { number: index + 1 })}</span>
                <span className={styles.tabletState}>
                  {sentWord === undefined ? t('account.signedIn.tabletEmpty') : t(tablet.hasSent ? 'account.signedIn.tabletHas' : 'account.signedIn.tabletWaits', { word: sentWord })}
                </span>
              </span>
              <button type="button" className={styles.tabletRemove} aria-label={t('account.signedIn.removeLabel', { number: index + 1 })} onClick={() => void act(() => account.removeTablet(tablet.id))}>
                {t('account.signedIn.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ListRow label={t('account.signedIn.add')} to={withReturn(ADD_TABLET_PATH, back === CHILD_PATH ? ACCOUNT_PATH : back)} />

      <SectionLabel>{t('account.signedIn.picturesLabel')}</SectionLabel>
      <ListRow label={t('account.signedIn.pictures')} to={PICTURES_PATH} />

      <SectionLabel>{t('account.signedIn.data')}</SectionLabel>
      <ListRow label={t('account.signedIn.export')} download={EXPORT_ADDRESS} />
      <ListRow label={t('account.signedIn.forget')} onPress={() => setAsking(true)} />
      {failed && (
        <p className={styles.hint} role="alert">
          {t('account.signedIn.problem')}
        </p>
      )}
      <p className={styles.hint}>{t('account.signedIn.signOutNote')}</p>
      <PhoneButton tone="quiet" onPress={() => void account.signOut()}>
        {t('account.signedIn.signOut')}
      </PhoneButton>
    </>
  );
}
