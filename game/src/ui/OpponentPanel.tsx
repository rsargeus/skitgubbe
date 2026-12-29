import { OpponentView } from '../engine/view';
import { HandCount } from './HandCount';
import { PlatsView } from './PlatsView';

export type OpponentPanelProps = {
  opponent: OpponentView;
  active?: boolean;
  /** F-9: the "Klar" chip, already translated, or null. */
  klarChip?: string | null;
  /** By plats: framed as a target (D-1, no chip). */
  targets?: boolean[];
  /** A selection is active: every plats that is not a target is dimmed. */
  dimmed?: boolean;
  shakePlats?: number | null;
  glowing?: string[];
  /** Read aloud for the hand count, already translated. */
  handLabel?: string;
  onTapPlats?: (plats: number) => void;
};

/** A bot's row: name, hand count and its three platser, laid out like the human's (B-019). */
export function OpponentPanel({
  opponent,
  active,
  klarChip,
  targets,
  dimmed,
  shakePlats,
  glowing,
  handLabel,
  onTapPlats,
}: OpponentPanelProps) {
  return (
    <div className={`opponent ${active ? 'opponent-active' : ''}`} data-player={opponent.id}>
      <div className="bot-row-head">
        <span className="opponent-name">
          {opponent.name}
          {opponent.finished && <span className="badge">✓</span>}
        </span>
        {klarChip && <span className="klar-chip">{klarChip}</span>}
        <HandCount count={opponent.handCount} label={handLabel} />
      </div>
      <div className="platser platser-tiny">
        {opponent.platser.map((plats, p) => {
          const target = targets?.[p] ?? false;
          return (
            <PlatsView
              key={p}
              plats={plats}
              size="tiny"
              target={target}
              dimmed={dimmed && !target}
              shake={shakePlats === p}
              glowing={glowing}
              onClick={onTapPlats ? () => onTapPlats(p) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
