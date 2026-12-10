import { PAIRING_MINUTES } from '@small-bridges/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api } from '../api/client';
import { PhoneButton } from '../ui/notebook';
import styles from './DevicePage.module.css';
import type { Received } from './store';
import { usePairing } from './tablet';

export const DEVICE_PATH = '/syskevi';

/** How often a tablet that shows a code asks whether a guardian has typed it. */
const ASK_EVERY_MS = 2500;

type Step =
  | { at: 'idle' }
  | { at: 'asking' }
  | { at: 'code'; id: string; code: string; secret: string }
  | { at: 'problem'; problem: 'expired' | 'offline' | 'busy' }
  | { at: 'done'; received: Received };

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';

/**
 * What a grown-up does on the child's tablet itself: pair it with the
 * family's account, and empty it. The tablet shows a code and a signed-in
 * guardian types it on their phone; nothing is typed here, and the child has
 * no account. The design draws no page for this.
 */
export function DevicePage() {
  const { t } = useTranslation();
  const pairing = usePairing();
  const [step, setStep] = useState<Step>({ at: 'idle' });
  const [emptying, setEmptying] = useState<'no' | 'asking' | 'done'>('no');

  const start = async () => {
    setStep({ at: 'asking' });
    const answer = await api.startPairing();
    const value = answer.ok && isRecord(answer.value) ? answer.value : null;
    if (value && typeof value.id === 'string' && typeof value.code === 'string' && typeof value.secret === 'string') {
      setStep({ at: 'code', id: value.id, code: value.code, secret: value.secret });
    } else {
      setStep({ at: 'problem', problem: !answer.ok && answer.error === 'busy' ? 'busy' : 'offline' });
    }
  };

  // While a code is on the screen, the tablet asks now and then whether it was typed. It stops when the page is left.
  const { pair } = pairing;
  useEffect(() => {
    if (step.at !== 'code') return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const answer = await api.collect(step.id, step.secret);
      if (!current) return;
      const token = answer.ok && isRecord(answer.value) ? answer.value.token : undefined;
      if (typeof token === 'string') {
        const received = await pair(token);
        if (current) setStep({ at: 'done', received });
      } else if (!answer.ok && answer.error === 'expired') {
        setStep({ at: 'problem', problem: 'expired' });
      } else {
        // Not typed yet, or no connection for a moment: it asks again.
        timer = setTimeout(() => void ask(), ASK_EVERY_MS);
      }
    };
    timer = setTimeout(() => void ask(), ASK_EVERY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [step, pair]);

  const ask = async () => {
    const received = await pairing.ask();
    setStep({ at: 'done', received });
  };
  const empty = async () => {
    await pairing.empty();
    setStep({ at: 'idle' });
    setEmptying('done');
  };

  return (
    <main className={styles.page}>
      <Link to="/" className={styles.back}>
        {t('device.back')}
      </Link>
      <h1 className={styles.title}>{t('device.title')}</h1>

      <section className={styles.card} aria-labelledby="device-pair">
        <h2 id="device-pair" className={styles.cardTitle}>
          {t('device.pairTitle')}
        </h2>
        {pairing.paired || step.at === 'done' ? (
          <>
            {pairing.paired && <p className={styles.text}>{t('device.paired')}</p>}
            {step.at === 'done' && (
              <p className={styles.text} role="status">
                {t(`device.received.${step.received.state}`, step.received.state === 'lesson' ? { word: step.received.word } : {})}
              </p>
            )}
            {step.at === 'done' && step.received.state === 'lesson' && (
              <Link to="/paidi" className={styles.go}>
                {t('device.toLesson')}
              </Link>
            )}
            {pairing.paired ? (
              <PhoneButton tone="quiet" onPress={() => void ask()}>
                {t('device.ask')}
              </PhoneButton>
            ) : (
              <PhoneButton onPress={() => void start()}>{t('device.start')}</PhoneButton>
            )}
          </>
        ) : step.at === 'code' ? (
          <>
            <p className={styles.text}>{t('device.codeHow')}</p>
            <p className={styles.code} aria-label={t('device.codeLabel')}>
              <span>{step.code.slice(0, 3)}</span>
              <span>{step.code.slice(3)}</span>
            </p>
            <p className={styles.text}>{t('device.codeLasts', { minutes: PAIRING_MINUTES })}</p>
          </>
        ) : (
          <>
            <p className={styles.text}>{t('device.pairWhy')}</p>
            {step.at === 'asking' && (
              <p className={styles.text} role="status">
                {t('device.asking')}
              </p>
            )}
            {step.at === 'problem' && (
              <p className={styles.text} role="alert">
                {t(`device.${step.problem}`)}
              </p>
            )}
            <PhoneButton disabled={step.at === 'asking'} onPress={() => void start()}>
              {t(step.at === 'problem' ? 'device.again' : 'device.start')}
            </PhoneButton>
          </>
        )}
      </section>

      <section className={styles.card} aria-labelledby="device-empty">
        <h2 id="device-empty" className={styles.cardTitle}>
          {t(emptying === 'asking' ? 'device.emptyTitle' : 'device.emptyLabel')}
        </h2>
        {emptying === 'asking' ? (
          <>
            <p className={styles.text}>{t('device.emptyNote')}</p>
            <PhoneButton tone="quiet" onPress={() => void empty()}>
              {t('device.emptyYes')}
            </PhoneButton>
            <PhoneButton onPress={() => setEmptying('no')}>{t('device.emptyNo')}</PhoneButton>
          </>
        ) : (
          <>
            {emptying === 'done' && (
              <p className={styles.text} role="status">
                {t('device.emptied')}
              </p>
            )}
            <PhoneButton tone="quiet" onPress={() => setEmptying('asking')}>
              {t('device.empty')}
            </PhoneButton>
          </>
        )}
      </section>
    </main>
  );
}
