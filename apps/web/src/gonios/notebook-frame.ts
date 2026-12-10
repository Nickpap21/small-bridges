import type { TFunction } from 'i18next';
import type { ChildSettings } from '@small-bridges/domain';
import { tokenColour } from '../app/tablet';
import { demoNote } from '../content/bundled';

export const NOTEBOOK_TABS = [
  { id: 'notes', to: '/gonios' },
  { id: 'lessons', to: '/gonios/mathimata' },
  { id: 'child', to: '/gonios/paidi' },
] as const;
export type NotebookTab = (typeof NOTEBOOK_TABS)[number]['id'];

/** «Τρίτη 8 Δεκεμβρίου» */
export function longDate(isoDate: string): string {
  return new Intl.DateTimeFormat('el-GR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${isoDate}T12:00:00Z`));
}

/** What every notebook page shares: whose notebook, which day, which tabs. */
export function notebookFrame(t: TFunction, child: ChildSettings) {
  return {
    child: { name: child.name.nominative, shape: child.token, colour: tokenColour(child) },
    date: longDate(demoNote.date),
    tabs: NOTEBOOK_TABS.map(({ id, to }) => ({ id, to, label: t(`notebook.tabs.${id}`) })),
    tabsLabel: t('notebook.tabsLabel'),
  };
}
