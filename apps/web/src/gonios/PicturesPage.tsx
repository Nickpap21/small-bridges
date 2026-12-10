import { PROVIDER_KEY_LENGTH, readProviderKey, type KeyProvider } from '@small-bridges/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Pictures } from '../app/account';
import { useAccount } from '../app/tablet';
import { Chips, Facts, FlowShell, ListRow, PhoneButton, SectionLabel, TextField } from '../ui/notebook';
import { ACCOUNT_PATH, PICTURES_PATH, useReturn, withReturn } from './account-path';
import styles from './pages.module.css';

/**
 * Pictures in the guardian's own words: what is sent to make one, how many
 * are left today, and the family's own key for those who have one. The
 * design draws no page for it; it follows the account's page. What is sent
 * is said here whether or not anyone is signed in.
 */
export function PicturesPage() {
  const { t } = useTranslation();
  const account = useAccount();
  const back = useReturn(ACCOUNT_PATH);
  return (
    <div className={styles.desk}>
      <FlowShell title={t('pictures.cover')} back={back} backLabel={t('prepare.back')}>
        <h1 className={styles.title}>{t('pictures.title')}</h1>
        <p className={styles.hint}>{t('pictures.how')}</p>
        <SectionLabel>{t('pictures.sentLabel')}</SectionLabel>
        <p className={styles.hint}>{t('pictures.sent')}</p>
        <p className={styles.hint}>{t('pictures.notSent')}</p>
        {account.email === null ? (
          <>
            <p className={styles.hint}>{t('pictures.needsAccount')}</p>
            <ListRow label={t('pictures.signIn')} to={withReturn(ACCOUNT_PATH, back === ACCOUNT_PATH ? PICTURES_PATH : back)} />
          </>
        ) : (
          <Standing />
        )}
      </FlowShell>
    </div>
  );
}

type Looked = { state: 'looking' } | { state: 'seen'; pictures: Pictures } | { state: 'offline' };
const KEY_PROBLEMS = ['bad-key', 'bad-provider', 'offline'] as const;
type KeyProblem = (typeof KEY_PROBLEMS)[number] | 'other';

/** How things stand for this family, read from the server each time the page opens. */
function Standing() {
  const { t } = useTranslation();
  const account = useAccount();
  const [looked, setLooked] = useState<Looked>({ state: 'looking' });
  const [provider, setProvider] = useState<KeyProvider | null>(null);
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState<KeyProblem | null>(null);
  const [busy, setBusy] = useState(false);

  const { pictures } = account;
  const look = async () => {
    const answer = await pictures();
    return answer.ok ? ({ state: 'seen', pictures: answer.value } as const) : ({ state: 'offline' } as const);
  };
  useEffect(() => {
    let current = true;
    void pictures().then((answer) => {
      if (current) setLooked(answer.ok ? { state: 'seen', pictures: answer.value } : { state: 'offline' });
    });
    return () => {
      current = false;
    };
  }, [pictures]);

  if (looked.state === 'looking') return null;
  if (looked.state === 'offline') {
    return (
      <p className={styles.hint} role="status">
        {t('pictures.offline')}
      </p>
    );
  }

  const { ready, ownKey, service, providers, cap, left, nextAt } = looked.pictures;
  const during = async (work: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setBusy(true);
    setProblem(null);
    const answer = await work();
    if (answer.ok) {
      // The key is not kept on the page a moment longer than it takes to send it.
      setKey('');
      setLooked(await look());
    } else setProblem(KEY_PROBLEMS.find((known) => known === answer.error) ?? 'other');
    setBusy(false);
  };
  const chosen = provider ?? providers[0] ?? null;
  const keep = () => {
    if (chosen === null || readProviderKey(key) === null) return setProblem('bad-key');
    void during(() => account.keepKey(chosen, key));
  };
  const serviceName = service === null ? null : t(`pictures.services.${service}`, { defaultValue: t('pictures.services.other') });
  const when = nextAt === null ? null : new Intl.DateTimeFormat('el-GR', { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nextAt);
  return (
    <>
      {serviceName !== null && <p className={styles.hint}>{t('pictures.service', { name: serviceName })}</p>}
      {!ready && <p className={styles.hint}>{t('pictures.notReady')}</p>}
      {cap !== null && left !== null && (
        <>
          <SectionLabel>{t('pictures.todayLabel')}</SectionLabel>
          <p className={styles.hint} role="status">
            {t('pictures.left', { count: left, cap })}
            {left === 0 && when !== null && ` ${t('pictures.nextAt', { when })}`}
          </p>
        </>
      )}
      {(ownKey !== null || providers.length > 0) && <SectionLabel>{t('pictures.keyLabel')}</SectionLabel>}
      {ownKey !== null && (
        <>
          <Facts
            rows={[
              { label: t('pictures.keyOf'), value: t(`pictures.services.${ownKey.provider}`) },
              { label: t('pictures.keyEnds'), value: t('pictures.keyEnding', { ending: ownKey.ending }) },
            ]}
          />
          <p className={styles.hint}>{t('pictures.keyKept')}</p>
          <ListRow label={t('pictures.forgetKey')} onPress={() => void during(account.forgetKey)} />
        </>
      )}
      {ownKey === null && providers.length > 0 && (
        <>
          <p className={styles.hint}>{t('pictures.keyWhy')}</p>
          <Chips label={t('pictures.keyOf')} options={providers.map((one) => ({ value: one, label: t(`pictures.services.${one}`) }))} value={chosen} onChange={setProvider} />
          <TextField
            id="pictures-key"
            kind="secret"
            label={t('pictures.key')}
            value={key}
            onChange={setKey}
            maxLength={PROVIDER_KEY_LENGTH.max}
            disabled={busy}
            problem={problem && t(`pictures.problems.${problem}`)}
          />
          <p className={styles.hint}>{t('pictures.keyNote')}</p>
          <PhoneButton tone="quiet" disabled={busy || key.trim() === ''} onPress={keep}>
            {t('pictures.keepKey')}
          </PhoneButton>
        </>
      )}
      {ownKey !== null && problem !== null && (
        <p className={styles.hint} role="alert">
          {t(`pictures.problems.${problem}`)}
        </p>
      )}
    </>
  );
}
