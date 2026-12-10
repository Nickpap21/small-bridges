import { NAME_ARTICLES, NAME_LENGTH, nameForm, suggestNameForms, type NameArticle } from '@small-bridges/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useTablet } from '../app/tablet';
import { FlowShell, PhoneButton, SectionLabel, Segmented, TextField } from '../ui/notebook';
import styles from './pages.module.css';

export const CHILD_PATH = '/gonios/paidi';

/**
 * The child's name, and the two other shapes Greek gives it: how the child
 * is called and whose something is. The design draws no page for this; it
 * follows the pages of preparing a lesson. The app suggests the shapes as
 * the name is typed, the guardian sees each one in the sentence it is used
 * in and can correct it, and nothing reaches the child's side until they keep it.
 */
export function ChildName() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { child, changeChild } = useTablet();
  const [nominative, setNominative] = useState(child.name.nominative);
  // What the guardian set by hand stays; the rest follows the name as it is typed.
  const [article, setArticle] = useState<NameArticle | null>(child.name.article);
  const [vocative, setVocative] = useState<string | null>(child.name.vocative);
  const [genitive, setGenitive] = useState<string | null>(child.name.genitive);

  const typed = (value: string) => {
    setNominative(value);
    if (nameForm(value) === child.name.nominative) return;
    setArticle(null);
    setVocative(null);
    setGenitive(null);
  };

  const suggested = suggestNameForms(nominative, article ?? undefined);
  const name = suggested && { ...suggested, vocative: nameForm(vocative ?? '') || suggested.vocative, genitive: nameForm(genitive ?? '') || suggested.genitive };
  const keep = () => {
    if (!name) return;
    changeChild({ name });
    void navigate(CHILD_PATH);
  };

  return (
    <div className={styles.desk}>
      <FlowShell title={t('name.cover')} back={CHILD_PATH} backLabel={t('prepare.back')}>
        <h1 className={styles.title}>{t('name.title')}</h1>
        <TextField id="name" label={t('name.name')} value={nominative} onChange={typed} maxLength={NAME_LENGTH} problem={name ? null : t('name.missing')} />
        {name && (
          <>
            <div>
              <SectionLabel id="name-article">{t('name.article')}</SectionLabel>
              <Segmented
                labelledBy="name-article"
                options={NAME_ARTICLES.map((value) => ({ value, label: `${value} ${name.nominative}` }))}
                value={name.article}
                onChange={setArticle}
              />
            </div>
            <TextField
              id="vocative"
              label={t('name.vocative')}
              value={vocative ?? name.vocative}
              onChange={setVocative}
              maxLength={NAME_LENGTH}
              fine={t('start.hello', { name: name.vocative })}
            />
            <TextField
              id="genitive"
              label={t('name.genitive')}
              value={genitive ?? name.genitive}
              onChange={setGenitive}
              maxLength={NAME_LENGTH}
              fine={t(`name.whose.${name.article}`, { name: name.genitive })}
            />
          </>
        )}
        <p className={styles.hint}>{t('name.note')}</p>
        <div className={styles.bottom}>
          <PhoneButton disabled={!name} onPress={keep}>
            {t('name.keep')}
          </PhoneButton>
        </div>
      </FlowShell>
    </div>
  );
}
