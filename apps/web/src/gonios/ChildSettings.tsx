import { MOTION_LEVELS, PALETTE, SOUND_LEVELS, TOKEN_COLOUR, TOKEN_SHAPES, WRITING_MODES } from '@small-bridges/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccount, useTablet } from '../app/tablet';
import { RECORDING_DAYS } from '../storage/tablet';
import { ListRow, PhoneButton, SectionLabel, Segmented, TokenPicker } from '../ui/notebook';
import { ACCOUNT_PATH } from './account-path';
import styles from './pages.module.css';

export const NAME_PATH = '/gonios/paidi/onoma';
export const ORDER_PATH = '/gonios/paidi/seira';
export const VOICE_PATH = '/gonios/paidi/foni';

/** Board G07: how the app behaves for this child. A change is kept on the device and reaches the lesson at once. */
export function ChildSettings() {
  const { t } = useTranslation();
  const { child, changeChild } = useTablet();
  const account = useAccount();
  return (
    <>
      <h1 className={styles.title}>{t('settings.title')}</h1>
      <ListRow label={t('settings.name')} value={child.name.nominative} to={NAME_PATH} />
      <SectionLabel id="settings-token">{t('settings.token')}</SectionLabel>
      <TokenPicker
        labelledBy="settings-token"
        options={TOKEN_SHAPES.map((shape) => ({ shape, colour: PALETTE[TOKEN_COLOUR[shape]], label: t(`settings.tokens.${shape}`) }))}
        value={child.token}
        onChange={(token) => changeChild({ token })}
      />
      <SectionLabel id="settings-writing">{t('settings.writing')}</SectionLabel>
      <Segmented
        labelledBy="settings-writing"
        options={WRITING_MODES.map((value) => ({ value, label: t(`settings.writingModes.${value}`) }))}
        value={child.writingMode}
        onChange={(writingMode) => changeChild({ writingMode })}
      />
      <SectionLabel id="settings-sound">{t('settings.sound')}</SectionLabel>
      <Segmented
        labelledBy="settings-sound"
        options={SOUND_LEVELS.map((value) => ({ value, label: t(`settings.soundLevels.${value}`) }))}
        value={child.sound}
        onChange={(sound) => changeChild({ sound })}
      />
      <SectionLabel id="settings-motion">{t('settings.motion')}</SectionLabel>
      <Segmented
        labelledBy="settings-motion"
        options={MOTION_LEVELS.map((value) => ({ value, label: t(`settings.motionLevels.${value}`) }))}
        value={child.motion}
        onChange={(motion) => changeChild({ motion })}
      />
      <ListRow label={t('settings.stageOrder')} to={ORDER_PATH} />
      <ListRow label={t('settings.voice')} to={VOICE_PATH} />
      <ListRow label={t('settings.account')} value={account.email ?? t('settings.accountNone')} to={ACCOUNT_PATH} />
      <KeptRecording />
    </>
  );
}

/**
 * The recording the family made while reading together, if there is one on
 * this device. A parent can see that it exists and delete it at any time.
 */
function KeptRecording() {
  const { t } = useTranslation();
  const { recording } = useTablet();
  const [kept, setKept] = useState<boolean | null>(null);

  useEffect(() => {
    let current = true;
    void recording.load().then((found) => {
      if (current) setKept(found !== null);
    });
    return () => {
      current = false;
    };
  }, [recording]);

  if (kept === null) return null;
  const forget = () => {
    void recording.forget().then(
      () => setKept(false),
      (error: unknown) => console.error(error),
    );
  };
  return (
    <>
      <SectionLabel>{t('settings.recording')}</SectionLabel>
      <p className={styles.hint} role="status">
        {kept ? t('settings.recordingKept', { days: RECORDING_DAYS }) : t('settings.recordingNone')}
      </p>
      {kept && (
        <PhoneButton tone="quiet" onPress={forget}>
          {t('settings.recordingForget')}
        </PhoneButton>
      )}
    </>
  );
}
