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
  onPress?: () => void;
}

export function PhoneButton({ children, tone = 'go', onPress }: PhoneButtonProps) {
  return (
    <button type="button" className={cx(styles.button, styles[tone])} onClick={onPress}>
      {children}
    </button>
  );
}

/** A row that opens something: a label, the current value, and a chevron. */
export function ListRow({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) {
  return (
    <button type="button" className={styles.row} onClick={onPress}>
      <span className={styles.rowLabel}>{label}</span>
      {value && <span className={styles.rowValue}>{value}</span>}
      <Icon name="chevron" size={20} />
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
