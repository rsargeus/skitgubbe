import { PlatsView as Plats } from '../engine/view';

export type PlatsViewProps = {
  plats: Plats;
  /** small: the human's, fanned sideways; tiny: a bot's, a small pile (S-016.3). */
  size: 'small' | 'tiny';
  /** On a plats with no öppet bordskort but a dolt one, during förberedelserundan (A-4): "Tom". */
  emptyLabel?: string;
  target?: boolean;
  chip?: string | null;
  dimmed?: boolean;
  shake?: boolean;
  /** F-6: "Från Bot 2". */
  fromTag?: string | null;
  /** Card ids that glow (F-3, F-6). */
  glowing?: string[];
  /** Card ids selected for play (G-4). */
  selected?: string[];
  onClick?: () => void;
  onCardClick?: (index: number) => void;
};

/** One plats: its öppna bordskort over its dolt bordskort, with a ×N pip from two cards (S-016.3, B-019). */
export function PlatsView(props: PlatsViewProps) {
  void props;
  return null;
}
