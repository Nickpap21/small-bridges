import {
  DRAFT_LIMITS,
  INTEREST_LENGTH,
  PREPARATION_STEPS,
  approvePreparation,
  interestLabel,
  interestName,
  reword,
  sanitizeInterest,
  sentenceProblem,
  stepOpen,
  type Preparation,
  type PreparationStep,
} from '@small-bridges/domain';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAccount, useFamily, useTablet } from '../app/tablet';
import { draftCheck, findLesson, type BundledLesson } from '../content/bundled';
import { SceneSvg } from '../scene/SceneSvg';
import { PictureFrame } from '../ui/PictureFrame';
import { Chips, Facts, FlowShell, ListRow, PhoneButton, TextField } from '../ui/notebook';
import { ACCOUNT_PATH, ADD_TABLET_PATH, PICTURES_PATH, withReturn } from './account-path';
import styles from './pages.module.css';
import { LESSONS_PATH, furthestStep, preparePath } from './prepare-path';
import { voicePath } from './VoicePage';
import { worksheetPath } from './WorksheetPage';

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

const MAKING_PROBLEMS = ['declined', 'unreadable', 'allowance', 'full', 'not-set-up', 'own-key', 'in-progress', 'offline', 'bad-interest', 'stopped'] as const;
type MakingProblem = (typeof MAKING_PROBLEMS)[number] | 'unavailable';
type Making = { state: 'idle' } | { state: 'busy' } | { state: 'failed'; problem: MakingProblem; nextAt: number | null };

/**
 * Asking for a picture in the guardian's own words: one at a time, with a
 * way to stop. Leaving the page stops it too; nothing arrives on a page
 * nobody is looking at. A guardian who is not signed in is led to the
 * account and back to `here`.
 */
function useMaking(lessonId: string, here: string) {
  const { generate } = useFamily();
  const navigate = useNavigate();
  const [making, setMaking] = useState<Making>({ state: 'idle' });
  const stopper = useRef<AbortController | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      stopper.current?.abort();
    };
  }, []);

  /** The picture, or null when there is none; why not is in `making`. */
  const make = async (interest: string): Promise<Preparation | null> => {
    const stop = new AbortController();
    stopper.current = stop;
    setMaking({ state: 'busy' });
    const answer = await generate(lessonId, interest, stop.signal);
    if (!shown.current) return null;
    if (answer.ok) {
      setMaking({ state: 'idle' });
      return answer.value;
    }
    if (answer.error === 'signed-out') {
      void navigate(withReturn(ACCOUNT_PATH, here));
      return null;
    }
    const nextAt = (answer.more as { nextAt?: unknown } | null | undefined)?.nextAt;
    setMaking({ state: 'failed', problem: MAKING_PROBLEMS.find((known) => known === answer.error) ?? 'unavailable', nextAt: typeof nextAt === 'number' ? nextAt : null });
    return null;
  };
  return { making, make, stop: () => stopper.current?.abort() };
}

/** What the page says while a picture is being made, and why there is none when there is none. Nothing moves. */
function MakingNote({ making, here }: { making: Making; here: string }) {
  const { t } = useTranslation();
  if (making.state === 'idle') return null;
  if (making.state === 'busy') {
    return (
      <p className={styles.hint} role="status">
        {t('prepare.making.busy')}
      </p>
    );
  }
  const { problem, nextAt } = making;
  const when = problem === 'allowance' && nextAt !== null ? new Intl.DateTimeFormat('el-GR', { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nextAt) : null;
  return (
    <p className={styles.hint} role="alert">
      {t(`prepare.making.problems.${problem}`)}
      {when !== null && ` ${t('prepare.making.nextAt', { when })}`}
      {(problem === 'own-key' || problem === 'not-set-up' || problem === 'allowance') && (
        <>
          {' '}
          <Link className={styles.link} to={withReturn(PICTURES_PATH, here)}>
            {t('prepare.making.settings')}
          </Link>
        </>
      )}
    </p>
  );
}

/**
 * Board G03. The interest decides what the picture is about, and nothing
 * else. It is one of the family's saved ones, with a picture the team
 * checked, or the guardian's own words, which a model turns into a picture
 * for the guardian to look at.
 */
function InterestStep({ entry, preparation }: { entry: BundledLesson; preparation: Preparation | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const id = entry.lesson.id;
  const here = preparePath(id, 'interest');
  const { making, make, stop } = useMaking(id, here);

  const saved = (interest: string | undefined) => (interest !== undefined && family.interests.includes(interest) ? interest : null);
  const about = preparation?.draft.interest;
  // The guardian's own words: what they are writing now, or what this lesson's picture was made from. A lesson with no picture yet starts from what the family said last.
  const last = about ?? family.interest;
  const words = family.typed ?? (saved(last) === null ? last : '');
  const own = sanitizeInterest(words);
  const [chosen, setChosen] = useState(own === null ? (saved(about) ?? saved(family.interest) ?? family.interests[0] ?? null) : null);
  const busy = making.state === 'busy';

  // One or the other: writing lets go of the chip, and choosing a chip clears the words.
  const write = (text: string) => {
    family.type(text);
    setChosen(null);
  };
  const choose = (interest: string) => {
    family.type('');
    setChosen(interest);
  };
  const go = async () => {
    const preview = preparePath(id, 'preview');
    if (own === null) {
      if (chosen !== null && family.choose(id, chosen)) void navigate(preview);
      return;
    }
    // The picture that is already about this is the guardian's work so far; another one is asked for on the next page.
    if (own === about || (await make(own))) void navigate(preview);
  };
  return (
    <>
      <h1 className={styles.title}>{t(`prepare.interest.title.${child.name.article}`, { name: child.name.nominative })}</h1>
      <Chips label={t('prepare.interest.choices')} options={family.interests.map((interest) => ({ value: interest, label: interestLabel(interest) }))} value={chosen} onChange={choose} />
      <TextField id="prepare-own" plainLabel label={t('prepare.interest.own')} value={words} onChange={write} maxLength={INTEREST_LENGTH} lines={3} disabled={busy} />
      <p className={styles.hint}>
        {t('prepare.interest.sent')}{' '}
        <Link className={styles.link} to={withReturn(PICTURES_PATH, here)}>
          {t('prepare.interest.sentMore')}
        </Link>
      </p>
      <p className={styles.hint}>{t('prepare.interest.note')}</p>
      <div className={styles.bottom}>
        <MakingNote making={making} here={here} />
        {busy ? (
          <PhoneButton tone="quiet" onPress={stop}>
            {t('prepare.making.stop')}
          </PhoneButton>
        ) : (
          <PhoneButton disabled={own === null && chosen === null} onPress={() => void go()}>
            {t('prepare.interest.go')}
          </PhoneButton>
        )}
      </div>
    </>
  );
}

/**
 * Board G04. The guardian sees exactly what the child will see, may put it
 * in their own words, asks for another version, or approves it.
 */
function PreviewStep({ entry, preparation }: StepProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const { lesson, object } = entry;
  const { draft } = preparation;
  const here = preparePath(lesson.id, 'preview');
  const { making, make, stop } = useMaking(lesson.id, here);
  const [sentence, setSentence] = useState(draft.sentence);
  const [caption, setCaption] = useState(draft.caption.text);
  const busy = making.state === 'busy';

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
  // A new picture about the same thing, with its own words: the ones on the page give way to them.
  const another = async () => {
    const made = await make(draft.interest);
    if (!made) return;
    setSentence(made.draft.sentence);
    setCaption(made.draft.caption.text);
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
        disabled={busy}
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
        disabled={busy}
        problem={wrongCaption ? t('prepare.preview.captionProblem') : null}
      />
      <p className={styles.hint}>{t('prepare.preview.note')}</p>
      <div className={styles.bottom}>
        <MakingNote making={making} here={here} />
        {busy ? (
          <PhoneButton tone="quiet" onPress={stop}>
            {t('prepare.making.stop')}
          </PhoneButton>
        ) : (
          <div className={styles.pair}>
            <PhoneButton tone="quiet" onPress={() => void another()}>
              {t('prepare.preview.another')}
            </PhoneButton>
            <PhoneButton disabled={!reworded.ok} onPress={approve}>
              {t('prepare.preview.approve')}
            </PhoneButton>
          </div>
        )}
      </div>
    </>
  );
}

/** Board G06. What was prepared, in four lines, and the two ways to the child: to their tablet, or on this device. */
function ReadyStep({ entry, preparation }: StepProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child } = useTablet();
  const family = useFamily();
  const account = useAccount();
  const { lesson, object } = entry;
  const { draft } = preparation;
  const [sending, setSending] = useState<'no' | 'busy' | 'sent' | 'offline' | 'other'>('no');

  const open = () => {
    if (family.openHere(lesson.id)) void navigate('/paidi');
  };
  // Sending needs an account and a tablet that was paired with it. Whichever is missing, the guardian is led to it and back here.
  const here = preparePath(lesson.id, 'ready');
  const send = async () => {
    if (account.email === null) return void navigate(withReturn(ACCOUNT_PATH, here));
    setSending('busy');
    const looked = await account.look();
    if (looked.ok && looked.value.tablets.length === 0) return void navigate(withReturn(ADD_TABLET_PATH, here));
    const answer = looked.ok ? await account.send(lesson.id) : looked;
    if (answer.ok) return setSending('sent');
    if (answer.error === 'signed-out') return void navigate(withReturn(ACCOUNT_PATH, here));
    setSending(answer.error === 'offline' ? 'offline' : 'other');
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
      {/* Not on board G06: the two things that belong to one lesson and have no other way in. */}
      <ListRow label={t('prepare.ready.voice')} to={voicePath(lesson.id)} />
      <ListRow label={t('prepare.ready.worksheet')} to={worksheetPath(lesson.id)} />
      <div className={styles.bottom}>
        {sending !== 'no' && sending !== 'busy' && (
          <p className={styles.hint} role="status">
            {sending === 'sent' ? t('prepare.ready.sent') : t(`prepare.ready.sendProblems.${sending}`)}
          </p>
        )}
        <PhoneButton disabled={sending === 'busy'} onPress={() => void send()}>
          {t(`prepare.ready.send.${child.name.article}`, { name: child.name.genitive })}
        </PhoneButton>
        <PhoneButton tone="quiet" onPress={open}>
          {t('prepare.ready.openHere')}
        </PhoneButton>
      </div>
    </>
  );
}
