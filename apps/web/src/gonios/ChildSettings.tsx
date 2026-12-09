import { MOTION_LEVELS, PALETTE, SOUND_LEVELS, TOKEN_SHAPES, WRITING_MODES, type MotionLevel, type SoundLevel, type TokenShape, type WritingMode } from '@small-bridges/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { demoChild } from '../app/demo';
import { ListRow, SectionLabel, Segmented, TokenPicker } from '../ui/notebook';
import styles from './pages.module.css';

const TOKEN_COLOURS: Record<TokenShape, string> = {
  triangle: PALETTE.green,
  circle: PALETTE.terracotta,
  square: PALETTE.blue,
};

interface Props {
  motion: MotionLevel;
  onMotion: (level: MotionLevel) => void;
}

/** Board G07: how the app behaves for this child. Motion is the one setting that already works. */
export function ChildSettings({ motion, onMotion }: Props) {
  const { t } = useTranslation();
  const [token, setToken] = useState<TokenShape>(demoChild.token.shape);
  const [writing, setWriting] = useState<WritingMode>('trace');
  const [sound, setSound] = useState<SoundLevel>('normal');
  return (
    <>
      <h1 className={styles.title}>{t('settings.title')}</h1>
      <ListRow label={t('settings.name')} value={demoChild.name.nominative} />
      <SectionLabel id="settings-token">{t('settings.token')}</SectionLabel>
      <TokenPicker
        labelledBy="settings-token"
        options={TOKEN_SHAPES.map((shape) => ({ shape, colour: TOKEN_COLOURS[shape], label: t(`settings.tokens.${shape}`) }))}
        value={token}
        onChange={setToken}
      />
      <SectionLabel id="settings-writing">{t('settings.writing')}</SectionLabel>
      <Segmented
        labelledBy="settings-writing"
        options={WRITING_MODES.map((value) => ({ value, label: t(`settings.writingModes.${value}`) }))}
        value={writing}
        onChange={setWriting}
      />
      <SectionLabel id="settings-sound">{t('settings.sound')}</SectionLabel>
      <Segmented
        labelledBy="settings-sound"
        options={SOUND_LEVELS.map((value) => ({ value, label: t(`settings.soundLevels.${value}`) }))}
        value={sound}
        onChange={setSound}
      />
      <SectionLabel id="settings-motion">{t('settings.motion')}</SectionLabel>
      <Segmented
        labelledBy="settings-motion"
        options={MOTION_LEVELS.map((value) => ({ value, label: t(`settings.motionLevels.${value}`) }))}
        value={motion}
        onChange={onMotion}
      />
      <ListRow label={t('settings.stageOrder')} />
      <ListRow label={t('settings.voice')} />
    </>
  );
}
