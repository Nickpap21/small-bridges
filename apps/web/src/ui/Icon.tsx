import type { Stage } from '@small-bridges/domain';
import type { ReactElement } from 'react';

export type IconName = Stage | 'speaker' | 'arrow' | 'chevron' | 'eraser';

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
