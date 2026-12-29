import { useCallback, useEffect, useMemo, useState } from 'react';
import { BotLevel } from '../bots/bot';
import { gameIsOver } from '../engine/state';
import { Language, translator } from '../i18n/strings';
import { DEFAULT_SETTINGS, clearGame, loadGame, loadSettings, saveSettings } from '../storage';
import { EndScreen } from './EndScreen';
import { ForberedelseTable } from './ForberedelseTable';
import { GameTable } from './GameTable';
import { StartScreen } from './StartScreen';
import { newGame } from './newGame';
import { resumeOffer } from './resumeOffer';
import { Screen, tableShowing } from './screen';
import { useGame } from './useGame';

export function App() {
  const [settings, setSettings] = useState(() => (typeof window === 'undefined' ? DEFAULT_SETTINGS : loadSettings()));
  // B-010.1: what "Fortsätt" offers, read from the save each time the start screen shows.
  const [offer, setOffer] = useState(() => (typeof window === 'undefined' ? null : resumeOffer(loadGame())));
  const [screen, setScreen] = useState<Screen>('start');
  const [seed, setSeed] = useState(() => Date.now());

  const t = useMemo(() => translator(settings.language), [settings.language]);

  useEffect(() => {
    saveSettings(settings);
    document.documentElement.lang = settings.language;
  }, [settings]);

  const names = useMemo(
    () => [t('player.you'), ...Array.from({ length: settings.botCount }, (_, i) => t('player.bot', { n: i + 1 }))],
    [settings.botCount, t],
  );

  const game = useGame(
    settings.level,
    settings.skipAnimations,
    // Both "Spela" and "Fortsätt" reset the game, so nothing here depends on the save (B-010.1).
    newGame(names, seed),
    // B-020: the game behind the start screen stays still and unsaved.
    tableShowing(screen),
  );

  const startNew = useCallback(() => {
    const nextSeed = Date.now();
    setSeed(nextSeed);
    clearGame();
    game.reset(newGame(names, nextSeed));
    setScreen('playing');
  }, [game, names]);

  const resume = useCallback(() => {
    if (!offer) return;
    setSettings((current) => ({ ...current, level: offer.level }));
    game.reset(offer.state);
    setScreen('playing');
  }, [game, offer]);

  const showStart = useCallback(() => {
    setOffer(resumeOffer(loadGame()));
    setScreen('start');
  }, []);

  if (screen === 'start') {
    return (
      <StartScreen
        t={t}
        language={settings.language}
        onLanguage={(language: Language) => setSettings((s) => ({ ...s, language }))}
        botCount={settings.botCount}
        onBotCount={(botCount) => setSettings((s) => ({ ...s, botCount }))}
        level={settings.level}
        onLevel={(level: BotLevel) => setSettings((s) => ({ ...s, level }))}
        onPlay={startNew}
        onResume={offer ? resume : undefined}
      />
    );
  }

  const onToggleSkip = () => setSettings((s) => ({ ...s, skipAnimations: !s.skipAnimations }));

  // Förberedelserundan, and its end card, come before the table of play (S-016.6).
  if (game.prep) {
    return (
      <ForberedelseTable
        prep={game.prep}
        t={t}
        language={settings.language}
        skipAnimations={settings.skipAnimations}
        onToggleSkip={onToggleSkip}
      />
    );
  }

  if (gameIsOver(game.state)) {
    return <EndScreen state={game.state} t={t} onAgain={startNew} onSettings={showStart} />;
  }

  return (
    <GameTable
      game={game}
      t={t}
      skipAnimations={settings.skipAnimations}
      onToggleSkip={onToggleSkip}
    />
  );
}
