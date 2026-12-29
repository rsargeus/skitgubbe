import { CSSProperties } from 'react';
import { cardId } from '../engine/cards';
import { PlatsView as Plats } from '../engine/view';
import { CardView } from './CardView';
import './art/platser.css';

export type PlatsViewProps = {
  plats: Plats;
  /** small: the human's, fanned sideways; tiny: a bot's, a small pile (S-016.3). */
  size: 'small' | 'tiny';
  /** On a plats with no öppet bordskort but a dolt one, during förberedelserundan (A-4): "Tom". */
  emptyLabel?: string;
  target?: boolean;
  chip?: string | null;
  dimmed?: boolean;
  /** D-2: this own plats is selected for a swap. */
  picked?: boolean;
  shake?: boolean;
  /** Card ids that glow (F-3, F-6). */
  glowing?: string[];
  /** Card ids selected for play (G-4). */
  selected?: string[];
  /** In play: the open cards cannot be played yet. */
  dimCards?: boolean;
  /** In play: the dolt bordskort is selected to be turned. */
  doltSelected?: boolean;
  onClick?: () => void;
  onCardClick?: (index: number) => void;
  onDoltClick?: () => void;
  label?: string;
};

/** One plats: its öppna bordskort over its dolt bordskort, with a ×N pip from two cards (S-016.3, B-019). */
export function PlatsView({
  plats,
  size,
  emptyLabel,
  target,
  chip,
  dimmed,
  picked,
  shake,
  glowing = [],
  selected = [],
  dimCards,
  doltSelected,
  onClick,
  onCardClick,
  onDoltClick,
  label,
}: PlatsViewProps) {
  const n = plats.öppna.length;
  const classes = ['plats', `plats-${size}`];
  if (n === 0 && !plats.harDoltBordskort) classes.push('plats-empty');
  if (target) classes.push('plats-target');
  if (dimmed) classes.push('plats-dimmed');
  if (picked) classes.push('plats-selected');
  if (shake) classes.push('plats-shake');
  if (onClick) classes.push('plats-clickable');

  const style = { '--n': Math.max(1, n) } as CSSProperties;

  return (
    <div
      className={classes.join(' ')}
      style={style}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      aria-label={label}
    >
      {plats.harDoltBordskort && (
        <CardView
          faceDown
          size={size}
          className="plats-dolt"
          selected={doltSelected}
          onClick={onDoltClick}
        />
      )}
      {n === 0 && plats.harDoltBordskort && emptyLabel && <div className="plats-slot">{emptyLabel}</div>}
      {plats.öppna.map((card, i) => {
        const extra = ['plats-open'];
        if (glowing.includes(cardId(card))) extra.push('card-just-laid');
        return (
          <CardView
            key={cardId(card)}
            card={card}
            size={size}
            className={extra.join(' ')}
            style={{ '--i': i } as CSSProperties}
            selected={selected.includes(cardId(card))}
            dimmed={dimCards}
            onClick={onCardClick ? () => onCardClick(i) : undefined}
          />
        );
      })}
      {n >= 2 && <span className="plats-count">×{n}</span>}
      {chip && <span className="plats-chip">{chip}</span>}
    </div>
  );
}
