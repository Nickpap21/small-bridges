import type { Stage } from '@small-bridges/domain';
import type { ReactElement } from 'react';

export type IconName = Stage | 'speaker' | 'arrow' | 'chevron' | 'eraser' | 'brush' | 'piece' | 'note' | 'start' | 'pause' | 'stop' | 'again' | 'mic' | 'check' | 'back';

const speaker = (
  <>
    <path d="M4 10v4h3l5 4V6l-5 4H4z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
    <path d="M18.5 6.5a8 8 0 0 1 0 11" />
  </>
);

/** Line icons from the design boards, drawn on a 24-unit grid. */
const DRAWINGS: Record<IconName, ReactElement> = {
  see: (
    <>
      <path d="M2 12c3-6 17-6 20 0-3 6-17 6-20 0z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  listen: speaker,
  speaker,
  solve: (
    <>
      <rect x="3" y="8" width="8" height="8" rx="1" />
      <rect x="13" y="8" width="8" height="8" rx="1" />
    </>
  ),
  write: <path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" />,
  make: (
    <>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="6" cy="17" r="2.5" />
      <path d="M8 8.5L20 17" />
      <path d="M8 15.5L20 7" />
    </>
  ),
  read: (
    <>
      <path d="M12 7c-2-1.5-5-2-8-2v13c3 0 6 .5 8 2 2-1.5 5-2 8-2V5c-3 0-6 .5-8 2z" />
      <path d="M12 7v13" />
    </>
  ),
  play: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1" />
      <path d="M3 16l5-5 4 4 3-3 6 5" />
    </>
  ),
  show: (
    <>
      <circle cx="8" cy="9" r="3" />
      <path d="M3 19c0-3 2-5 5-5s5 2 5 5" />
      <circle cx="17" cy="10" r="2.5" />
      <path d="M14.5 19c.2-2.5 1.2-4 2.5-4s2.8 1.5 3 4" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </>
  ),
  chevron: <path d="M9 6l6 6-6 6" />,
  eraser: (
    <>
      <path d="M5 16l9-9 5 5-7 7H8z" />
      <path d="M12 19h8" />
    </>
  ),
  brush: (
    <>
      <path d="M18 3l3 3-9 9-3-3z" />
      <path d="M9 12c-3 0-4 2-4 4s-1 3-2 3c2 1 6 1 7-1 1-2 1-4-1-6z" />
    </>
  ),
  piece: <path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z" />,
  note: (
    <>
      <path d="M9 18V5l10-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  start: <path d="M8 5l11 7-11 7z" fill="currentColor" />,
  pause: (
    <>
      <path d="M8 5v14" />
      <path d="M16 5v14" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />,
  again: (
    <>
      <path d="M4 11a8 8 0 0 1 14-4l2 2" />
      <path d="M20 4v5h-5" />
      <path d="M20 13a8 8 0 0 1-14 4l-2-2" />
      <path d="M4 20v-5h5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </>
  ),
  check: <path d="M5 12l5 5 9-10" />,
  back: (
    <>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </>
  ),
};

interface Props {
  name: IconName;
  size: number;
  strokeWidth?: number;
}

/** Always decorative: the text next to an icon carries the meaning. */
export function Icon({ name, size, strokeWidth = 2.2 }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {DRAWINGS[name]}
    </svg>
  );
}
