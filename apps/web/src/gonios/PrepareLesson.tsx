import {
  DRAFT_LIMITS,
  PREPARATION_STEPS,
  approvePreparation,
  interestLabel,
  interestName,
  reword,
  sentenceProblem,
  stepOpen,
  type Preparation,
  type PreparationStep,
} from '@small-bridges/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useFamily, useTablet } from '../app/tablet';
import { draftCheck, findLesson, type BundledLesson } from '../content/bundled';
import { SceneSvg } from '../scene/SceneSvg';
import { PictureFrame } from '../ui/PictureFrame';
import { Chips, Facts, FlowShell, PhoneButton, TextField } from '../ui/notebook';
import styles from './pages.module.css';
import { LESSONS_PATH, furthestStep, preparePath } from './prepare-path';

/**
 * Making a lesson ready for the child, one page at a time: what the child
 * loves (G03), the picture and its words for the guardian to approve (G04),
 * and the lesson ready to open (G06). A page opens only when the ones before
 * it are done; an address typed by hand leads to the furthest page that is.
 */
export function PrepareLesson({ step }: { step: PreparationStep }) {
  const { t } = useTranslation();
  const { lessonId } = useParams();
  const { preparations } = useFamily();
  const entry = findLesson(lessonId);
  if (!entry) return <Navigate to={LESSONS_PATH} replace />;

  const id = entry.lesson.id;
  const preparation = preparations[id] ?? null;
  if (!stepOpen(preparation, step)) return <Navigate to={preparePath(id, furthestStep(preparation))} replace />;

  const index = PREPARATION_STEPS.indexOf(step);
  const before = PREPARATION_STEPS[index - 1];
  const place = { index: index + 1, of: PREPARATION_STEPS.length };
  return (
    <div className={styles.desk}>
      <FlowShell
        title={t('prepare.title', { word: entry.lesson.word })}
        back={before ? preparePath(id, before) : LESSONS_PATH}
        backLabel={t('prepare.back')}
        step={t('prepare.step', place)}
        stepLabel={t('prepare.stepLabel', place)}
      >
        {step === 'interest' && <InterestStep entry={entry} preparation={preparation} />}
        {step === 'preview' && preparation && <PreviewStep entry={entry} preparation={preparation} />}
        {step === 'ready' && preparation && <ReadyStep entry={entry} preparation={preparation} />}
      </FlowShell>
    </div>
  );
}

interface StepProps {
  entry: BundledLesson;
  preparation: Preparation;
}

/** Board G03. The interest decides what the picture is about, and nothing else. */
function InterestStep({ entry, preparation }: { entry: BundledLesson; preparation: Preparation | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const known = (interest: string | undefined) => (interest !== undefined && family.interests.includes(interest) ? interest : null);
  const [chosen, setChosen] = useState(known(preparation?.draft.interest) ?? known(family.interest) ?? family.interests[0] ?? null);

  const make = () => {
    if (chosen !== null && family.choose(entry.lesson.id, chosen)) void navigate(preparePath(entry.lesson.id, 'preview'));
  };
  return (
    <>
      <h1 className={styles.title}>{t(`prepare.interest.title.${child.name.article}`, { name: child.name.nominative })}</h1>
      <Chips
        label={t('prepare.interest.choices')}
        options={family.interests.map((interest) => ({ value: interest, label: interestLabel(interest) }))}
        value={chosen}
        onChange={setChosen}
      />
      <p className={styles.hint}>{t('prepare.interest.note')}</p>
      <div className={styles.bottom}>
        <PhoneButton disabled={chosen === null} onPress={make}>
          {t('prepare.interest.go')}
        </PhoneButton>
      </div>
    </>
  );
}

/** Board G04. The guardian sees exactly what the child will see, may put it in their own words, and approves it. */
function PreviewStep({ entry, preparation }: StepProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const { lesson, object } = entry;
  const { draft } = preparation;
  const [sentence, setSentence] = useState(draft.sentence);
  const [caption, setCaption] = useState(draft.caption.text);

  const wrongSentence = sentenceProblem(sentence, lesson.word);
  const reworded = reword(preparation, { sentence, caption }, draftCheck(entry));
  const wrongCaption = !reworded.ok && reworded.problem === 'caption';

  const approve = () => {
    if (!reworded.ok) return;
    // To the second: when it was approved, and no finer than that.
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    family.keep(approvePreparation(reworded.preparation, now));
    void navigate(preparePath(lesson.id, 'ready'));
  };
  return (
    <>
      <h1 className={styles.title}>{t(`prepare.preview.title.${child.name.article}`, { name: child.name.nominative })}</h1>
      <PictureFrame>
        <SceneSvg scene={draft.scene} object={object} label={draft.description} />
      </PictureFrame>
      <TextField
        id="prepare-sentence"
        label={t('prepare.preview.sentence')}
        value={sentence}
        onChange={setSentence}
        maxLength={DRAFT_LIMITS.sentence}
        problem={wrongSentence && t(`prepare.preview.problems.${wrongSentence}`, { word: lesson.word })}
        fine={t('prepare.preview.wordIn', { word: lesson.word })}
      />
      <TextField
        id="prepare-caption"
        label={t('prepare.preview.caption')}
        value={caption}
        onChange={setCaption}
        maxLength={DRAFT_LIMITS.caption}
        lines={2}
        problem={wrongCaption ? t('prepare.preview.captionProblem') : null}
      />
      <p className={styles.hint}>{t('prepare.preview.note')}</p>
      <div className={styles.bottom}>
        <PhoneButton disabled={!reworded.ok} onPress={approve}>
          {t('prepare.preview.approve')}
        </PhoneButton>
      </div>
    </>
  );
}

/** Board G06. What was prepared, in four lines, and the way to the child's side. */
function ReadyStep({ entry, preparation }: StepProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const { lesson, object } = entry;
  const { draft } = preparation;

  const open = () => {
    if (family.openHere(lesson.id)) void navigate('/paidi');
  };
  return (
    <>
      <h1 className={styles.title}>{t('prepare.ready.title')}</h1>
      <PictureFrame>
        <SceneSvg scene={draft.scene} object={object} label={draft.description} />
      </PictureFrame>
      <Facts
        rows={[
          { label: t('prepare.ready.word'), value: `${lesson.word} · ${lesson.syllables.join(' + ')}` },
          { label: t('prepare.ready.picture'), value: interestName(draft.interest) },
          { label: t('prepare.ready.writing'), value: t(`prepare.ready.writingModes.${child.writingMode}`) },
          { label: t('prepare.ready.steps'), value: t(`prepare.ready.stepsValue.${child.name.article}`, { count: child.stageOrder.length, name: child.name.genitive }) },
        ]}
      />
      <div className={styles.bottom}>
        <PhoneButton onPress={open}>{t('prepare.ready.openHere')}</PhoneButton>
      </div>
    </>
  );
}
