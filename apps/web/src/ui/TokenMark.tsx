import type { TokenShape } from '@small-bridges/domain';

interface Props {
  shape: TokenShape;
  /** Any CSS colour; callers pass a palette colour or a token variable. */
  colour: string;
  /** Width in CSS pixels. */
  size?: number;
}

/** The child's own mark: one plain shape in one colour, the same everywhere. */
export function TokenMark({ shape, colour, size = 30 }: Props) {
  return (
    <svg width={size} height={Math.round((size * 28) / 30)} viewBox="0 0 30 28" aria-hidden="true" style={{ flexShrink: 0 }}>
      {shape === 'triangle' && <path d="M15 3L27 25H3z" fill={colour} stroke={colour} strokeWidth="3" strokeLinejoin="round" />}
      {shape === 'circle' && <circle cx="15" cy="14" r="11.5" fill={colour} />}
      {shape === 'square' && <rect x="4.5" y="3.5" width="21" height="21" rx="3" fill={colour} />}
    </svg>
  );
}
