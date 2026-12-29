import { OpponentView } from '../engine/view';

export type OpponentPanelProps = {
  opponent: OpponentView;
  active?: boolean;
  /** F-9: the "Klar" chip, already translated, or null. */
  klarChip?: string | null;
  /** By plats: framed as a target (D-1, no chip). */
  targets?: boolean[];
  dimmed?: boolean;
  shakePlats?: number | null;
  glowing?: string[];
  onTapPlats?: (plats: number) => void;
};

/** A bot's row: name, hand count and its three platser, laid out like the human's (B-019). */
export function OpponentPanel(props: OpponentPanelProps) {
  void props;
  return null;
}
