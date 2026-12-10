import type { TokenShape } from '@small-bridges/domain';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import { TokenMark } from './TokenMark';
import { cx } from './cx';
import styles from './notebook.module.css';

interface Tab<Id extends string> {
  id: Id;
  label: string;
  /** Where the tab leads. */
  to: string;
}

interface ShellProps<Id extends string> {
  child: { name: string; shape: TokenShape; colour: string };
  /** Already formatted for reading: «Τρίτη 8 Δεκεμβρίου». */
  date: string;
  tabs: readonly Tab<Id>[];
  activeTab: Id;
  tabsLabel: string;
  /** Less air between rows, for pages that are lists of settings. */
  dense?: boolean;
  children: ReactNode;
}

/** The parent's side as a notebook: a green cover strip, one paper page, and index tabs along the bottom. */
export function NotebookShell<Id extends string>({ child, date, tabs, activeTab, tabsLabel, dense, children }: ShellProps<Id>) {
  return (
    <div className={styles.shell}>
      <header className={styles.cover}>
        <span className={styles.coverToken}>
          <TokenMark shape={child.shape} colour={child.colour} size={18} />
        </span>
        <span className={styles.coverName}>{child.name}</span>
        <span className={styles.coverDate}>{date}</span>
      </header>
      <main className={cx(styles.page, dense && styles.dense)}>{children}</main>
      <nav className={styles.tabs} aria-label={tabsLabel}>
        {tabs.map((tab) => (
          <Link key={tab.id} to={tab.to} className={cx(styles.tab, tab.id === activeTab && styles.tabActive)} aria-current={tab.id === activeTab ? 'page' : undefined}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

interface FlowProps {
  /** «Μάθημα «παπί»» */
  title: string;
  /** Where the arrow leads: the page before this one. */
  back: string;
  backLabel: string;
  /** «2 / 3», as it is printed, when the page is one of several in a row. */
  step?: string;
  /** The same for a screen reader: «Βήμα 2 από 3». */
  stepLabel?: string;
  children: ReactNode;
}

/** A page of a task the guardian walks through in order: the same cover, with the way back and where they are. */
export function FlowShell({ title, back, backLabel, step, stepLabel, children }: FlowProps) {
  return (
    <div className={styles.shell}>
      <header className={styles.cover}>
        <Link to={back} className={styles.coverBack} aria-label={backLabel}>
          <Icon name="back" size={24} />
        </Link>
        <span className={styles.coverTitle}>{title}</span>
        {step && (
          <span className={styles.coverStep}>
            <span aria-hidden="true">{step}</span>
            <span className="visually-hidden">{stepLabel}</span>
          </span>
        )}
      </header>
      <main className={cx(styles.page, styles.flow)}>{children}</main>
    </div>
  );
}

/** A note clipped to the page: what the teacher wrote today. */
export function StickyNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.note}>
      <svg className={styles.clip} width="22" height="52" viewBox="0 0 22 52" aria-hidden="true">
        <path d="M5 14v26a6 6 0 0 0 12 0V10a4 4 0 0 0-8 0v26" fill="none" stroke="var(--clip)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h2 className={styles.noteTitle}>{title}</h2>
      <div className={styles.noteBody}>{children}</div>
    </section>
  );
}

export function SectionLabel({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 className={styles.sectionLabel} id={id}>
      {children}
    </h2>
  );
}

export function DottedRule() {
  return <hr className={styles.rule} />;
}

interface PhoneButtonProps {
  children: ReactNode;
  tone?: 'go' | 'quiet';
  /** Not yet possible; the page says why next to what is missing. */
  disabled?: boolean;
  onPress?: () => void;
}

export function PhoneButton({ children, tone = 'go', disabled, onPress }: PhoneButtonProps) {
  return (
    <button type="button" className={cx(styles.button, styles[tone])} disabled={disabled} onClick={onPress}>
      {children}
    </button>
  );
}

interface ChipsProps<Value extends string> {
  /** What the choice is about, for a screen reader. */
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value | null;
  onChange: (value: Value) => void;
}

/** One choice out of a few short ones, each on its own chip. */
export function Chips<Value extends string>({ label, options, value, onChange }: ChipsProps<Value>) {
  return (
    <div className={styles.chips} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cx(styles.chip, option.value === value && styles.chipOn)}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  /** More than one line of room, for a text that may not fit on one. It is still one line of text: a line break becomes a space. */
  lines?: number;
  /**
   * An address or a one-time code: the keyboard that suits it, and the browser may fill it in.
   * A secret is shown as dots and is never offered to be remembered or corrected.
   */
  kind?: 'email' | 'code' | 'secret';
  /** The label as a plain sentence, where the field is a second way to say something (board G03). */
  plainLabel?: boolean;
  /** Nothing can be written while the page is busy with what was written. */
  disabled?: boolean;
  /** What is wrong with the text, in words. The line is always there, so the page does not jump when it appears. */
  problem?: string | null;
  /** What is right about it, when nothing is wrong. */
  fine?: string;
}

/** One line of the guardian's own words, with a plain sentence under it about whether it can be used. */
export function TextField({ id, label, value, onChange, maxLength, lines, kind, plainLabel, disabled, problem, fine }: TextFieldProps) {
  const remark = problem ?? fine;
  const shared = {
    id,
    value,
    maxLength,
    disabled,
    autoComplete: 'off',
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': remark ? `${id}-remark` : undefined,
  } as const;
  return (
    <div className={styles.field}>
      <label className={plainLabel ? styles.plainLabel : styles.sectionLabel} htmlFor={id}>
        {label}
      </label>
      {lines ? (
        <textarea {...shared} rows={lines} className={cx(styles.input, styles.area)} onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, ' '))} />
      ) : (
        <input
          {...shared}
          type={kind === 'email' ? 'email' : kind === 'secret' ? 'password' : 'text'}
          inputMode={kind === 'code' ? 'numeric' : undefined}
          autoComplete={kind === 'email' ? 'email' : kind === 'code' ? 'one-time-code' : 'off'}
          autoCapitalize={kind ? 'none' : undefined}
          spellCheck={kind === 'secret' ? false : undefined}
          className={styles.input}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {remark && (
        <p id={`${id}-remark`} className={styles.remark} aria-live="polite" data-state={problem ? 'problem' : 'fine'}>
          {!problem && <Icon name="check" size={20} strokeWidth={2.6} />}
          <span>{remark}</span>
        </p>
      )}
    </div>
  );
}

/** A short list of facts: a name on the left, its value on the right. */
export function Facts({ rows }: { rows: readonly { label: string; value: string }[] }) {
  return (
    <dl className={styles.facts}>
      {rows.map((row) => (
        <div key={row.label} className={styles.fact}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A row that opens something: a label, the current value, and a chevron. */
export function ListRow({ label, value, to, download, onPress }: { label: string; value?: string; to?: string; download?: string; onPress?: () => void }) {
  const content = (
    <>
      <span className={styles.rowLabel}>{label}</span>
      {value && <span className={styles.rowValue}>{value}</span>}
      <Icon name="chevron" size={20} />
    </>
  );
  if (download) {
    // A file the server makes; the browser fetches it itself.
    return (
      <a href={download} download className={styles.row}>
        {content}
      </a>
    );
  }
  if (to) {
    return (
      <Link to={to} className={styles.row}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={styles.row} onClick={onPress}>
      {content}
    </button>
  );
}

interface SegmentedProps<Value extends string> {
  /** The id of the heading that names this choice. */
  labelledBy: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** One choice out of a few, all visible at once. */
export function Segmented<Value extends string>({ labelledBy, options, value, onChange }: SegmentedProps<Value>) {
  return (
    <div className={styles.segmented} role="group" aria-labelledby={labelledBy}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cx(styles.segment, option.value === value && styles.segmentOn)}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface TokenPickerProps {
  labelledBy: string;
  options: readonly { shape: TokenShape; colour: string; label: string }[];
  value: TokenShape;
  onChange: (shape: TokenShape) => void;
}

export function TokenPicker({ labelledBy, options, value, onChange }: TokenPickerProps) {
  return (
    <div className={styles.tokens} role="group" aria-labelledby={labelledBy}>
      {options.map((option) => (
        <button
          key={option.shape}
          type="button"
          className={cx(styles.token, option.shape === value && styles.tokenOn)}
          aria-pressed={option.shape === value}
          aria-label={option.label}
          onClick={() => onChange(option.shape)}
        >
          <TokenMark shape={option.shape} colour={option.colour} size={30} />
        </button>
      ))}
    </div>
  );
}
