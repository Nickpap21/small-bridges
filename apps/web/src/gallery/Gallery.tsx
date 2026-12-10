import { MOTION_LEVELS, hidingPlace, interestName, type BridgePosition } from '@small-bridges/domain';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMotionLevel } from '../app/motion';
import { tokenColour, useTablet } from '../app/tablet';
import { bundledLesson, lessons, picturesOf } from '../content/bundled';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { SceneSvg } from '../scene/SceneSvg';
import { Bridge } from '../ui/Bridge';
import { Fit } from '../ui/Fit';
import { PictureFrame } from '../ui/PictureFrame';
import { Tile, type TileState } from '../ui/Tile';
import { TokenBadge } from '../ui/TokenBadge';
import { Slot, Tray } from '../ui/Tray';
import { PillButton, RoundButton } from '../ui/buttons';
import { SectionLabel, Segmented } from '../ui/notebook';
import styles from './Gallery.module.css';

function Specimen({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className={styles.specimen}>
      <div className={styles.specimenBody}>{children}</div>
      <figcaption className={styles.caption}>{caption}</figcaption>
    </figure>
  );
}

/**
 * Every piece of direction Γ as the app draws it, on one page. It is where a
 * change to a card or a shadow is checked by eye, and where the tests look
 * for the rules about motion and about the lesson object.
 */
export function Gallery() {
  const { t } = useTranslation();
  const [motion, setMotion] = useMotionLevel();
  const [lit, setLit] = useState<Record<string, TileState>>({});
  const { child } = useTablet();
  const { lesson, object, objectName, draft } = bundledLesson;
  // Trying a motion level here is only a preview; leaving the page puts the child's own level back.
  useEffect(
    () => () => {
      document.documentElement.dataset.motion = child.motion;
    },
    [child.motion],
  );
  const toggle = (text: string) => setLit((now) => ({ ...now, [text]: now[text] === 'lit' ? 'idle' : 'lit' }));

  const bridges: { caption: string; position: BridgePosition }[] = [
    { caption: t('gallery.bridgeStart'), position: { at: 'start' } },
    { caption: t('gallery.bridgeMiddle'), position: { at: 'solve', step: { index: 2, of: 3 } } },
    { caption: t('gallery.bridgeEnd'), position: { at: 'end' } },
  ];

  return (
    <main className={styles.page}>
      <Link to="/" className={styles.back}>
        {t('gallery.back')}
      </Link>
      <h1 className={styles.title}>{t('gallery.title')}</h1>
      <p className={styles.lead}>{t('gallery.lead')}</p>

      <section className={styles.section} data-section="bridge">
        <h2 className={styles.heading}>{t('gallery.bridge')}</h2>
        {bridges.map((bridge) => (
          <Specimen key={bridge.caption} caption={bridge.caption}>
            <Fit width={1068} height={152} into="width">
              <Bridge order={child.stageOrder} position={bridge.position} object={object} objectName={objectName} />
            </Fit>
          </Specimen>
        ))}
      </section>

      <section className={styles.section} data-section="picture">
        <h2 className={styles.heading}>{t('gallery.picture')}</h2>
        <div className={styles.row}>
          <Specimen caption={t('gallery.pictureColour')}>
            <PictureFrame>
              <SceneSvg scene={draft.scene} object={object} label={draft.description} />
            </PictureFrame>
          </Specimen>
          <Specimen caption={t('gallery.pictureOutline')}>
            <PictureFrame>
              <SceneSvg scene={draft.scene} object={object} mode="outline" label={draft.description} />
            </PictureFrame>
          </Specimen>
          <Specimen caption={t('gallery.pictureObject')}>
            <div className={styles.objects}>
              <LessonObjectSvg object={object} width={170} lift="high" />
              <LessonObjectSvg object={object} width={170} mode="outline" />
            </div>
          </Specimen>
        </div>
      </section>

      <section className={styles.section} data-section="pictures">
        <h2 className={styles.heading}>{t('gallery.pictures')}</h2>
        <p className={styles.hint}>{t('gallery.picturesHint')}</p>
        {lessons.map((entry) => (
          <div key={entry.lesson.id} className={styles.row} data-lesson={entry.lesson.id}>
            {picturesOf(entry.lesson.id).map(({ draft: picture }) => {
              const hiding = hidingPlace(picture.scene, entry.object);
              const about = `${entry.lesson.word} · ${interestName(picture.interest)}`;
              return (
                <Specimen key={picture.interest} caption={`${about}: ${picture.sentence}`}>
                  <div className={styles.pair}>
                    <PictureFrame>
                      <SceneSvg scene={picture.scene} object={entry.object} label={picture.description} />
                    </PictureFrame>
                    <PictureFrame>
                      <SceneSvg scene={picture.scene} object={entry.object} placement={hiding.placement} behind={hiding.behind} label={t('gallery.pictureHiding', { about })} />
                    </PictureFrame>
                  </div>
                </Specimen>
              );
            })}
          </div>
        ))}
      </section>

      <section className={styles.section} data-section="letters">
        <h2 className={styles.heading}>{t('gallery.letters')}</h2>
        <p className={styles.hint}>{t('gallery.lettersHint')}</p>
        <div className={styles.row}>
          {[lesson.word, ...lesson.otherWords].map((word) => (
            <div key={word} className={styles.titleCard}>
              <Fit width={330} height={158} into="width">
                <Tile kind="title" text={word} />
              </Fit>
            </div>
          ))}
          <Specimen caption={t('gallery.lettersFallbackHint')}>
            <div className={styles.wordCard}>
              <Fit width={484} height={112} into="width">
                <Tile kind="word" text={t('gallery.lettersFallback')} />
              </Fit>
            </div>
          </Specimen>
        </div>
      </section>

      <section className={styles.section} data-section="cards">
        <h2 className={styles.heading}>{t('gallery.cards')}</h2>
        <Specimen caption={t('gallery.cardsLetters')}>
          <div className={styles.row}>
            {[...lesson.word].map((letter, index) => (
              <Tile key={index} kind="letter" text={letter} />
            ))}
            {lesson.syllables.map((syllable) => (
              <Tile key={syllable} kind="syllable" text={syllable} />
            ))}
          </div>
        </Specimen>
        <Specimen caption={t('gallery.cardsTray')}>
          <Fit width={602} height={180} into="width">
            <Tray>
              <Tile kind="looseWord" text={lesson.otherWords[0] ?? ''} state="sunk" tilt={-2} />
              <Tile kind="looseWord" text={lesson.word} tilt={1} />
              <Tile kind="looseWord" text={lesson.otherWords[1] ?? ''} tilt={-1} />
            </Tray>
          </Fit>
        </Specimen>
        <Specimen caption={t('gallery.cardsSlots')}>
          <Fit width={420} height={158} into="width">
            <div className={styles.slots}>
              <Slot label={t('child.emptySlot')}>
                <Tile kind="looseSyllable" text={lesson.syllables[0] ?? ''} tilt={-1.5} />
              </Slot>
              <Slot label={t('child.emptySlot')} />
            </div>
          </Fit>
        </Specimen>
      </section>

      <section className={styles.section} data-section="buttons">
        <h2 className={styles.heading}>{t('gallery.buttons')}</h2>
        <div className={styles.row}>
          <RoundButton tone="voice" icon="speaker" label={t('child.repeatLabel')} caption={t('child.repeat')} />
          <RoundButton tone="paper" icon="speaker" label={t('gallery.listenWord')} />
          <PillButton tone="go" size="large" icon="arrow">
            {t('start.go')}
          </PillButton>
          <TokenBadge shape={child.token} colour={tokenColour(child)} name={child.name.nominative} />
        </div>
      </section>

      <section className={styles.section} data-section="motion">
        <h2 className={styles.heading}>{t('gallery.motion')}</h2>
        <p className={styles.hint}>{t('gallery.motionHint')}</p>
        <div className={styles.motionSwitch}>
          <SectionLabel id="gallery-motion">{t('settings.motion')}</SectionLabel>
          <Segmented
            labelledBy="gallery-motion"
            options={MOTION_LEVELS.map((value) => ({ value, label: t(`settings.motionLevels.${value}`) }))}
            value={motion}
            onChange={setMotion}
          />
        </div>
        <div className={styles.row} role="group" aria-label={t('gallery.motionCards')}>
          {lesson.syllables.map((syllable) => (
            <Tile key={syllable} kind="looseSyllable" text={syllable} state={lit[syllable] ?? 'idle'} onPress={() => toggle(syllable)} />
          ))}
        </div>
      </section>
    </main>
  );
}
