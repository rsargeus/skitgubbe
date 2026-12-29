/**
 * A bot's hand as the hand-fan icon and a number, never a card (B-019,
 * S-016.3). The icon is art/hand-fan.svg, drawn inline so it takes the
 * colour of the text beside it.
 */
export function HandCount({ count, label }: { count: number; label?: string }) {
  return (
    <span className={`hand-count ${count === 0 ? 'hand-count-empty' : ''}`} aria-label={label}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="-1 0 32 26"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="10" y="2" width="10" height="15" rx="2" transform="rotate(-28 15 23)" fill="#0d1f12" />
        <rect x="10" y="2" width="10" height="15" rx="2" transform="rotate(28 15 23)" fill="#0d1f12" />
        <rect x="10" y="2" width="10" height="15" rx="2" fill="#0d1f12" />
      </svg>
      {count}
    </span>
  );
}
