import { Language, Translate } from '../i18n/strings';
import { ForberedelseController } from './useForberedelse';

type Props = {
  prep: ForberedelseController;
  t: Translate;
  language: Language;
  skipAnimations: boolean;
  onToggleSkip: () => void;
};

/** The table during förberedelserundan, and its end card (S-016.6, from the S-016.2 prototype). */
export function ForberedelseTable(props: Props) {
  void props;
  return null;
}
