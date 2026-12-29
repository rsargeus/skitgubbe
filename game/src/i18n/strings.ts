/**
 * Every user-facing string, in one place.
 *
 * The English follows the vocabulary the rules page already uses, so a visitor
 * moving between the rules and the game meets the same words: Gamble, the pile,
 * draw pile, and Skitgubbe left untranslated.
 */

import type { Rank } from '../engine/cards';

export type Language = 'sv' | 'en';

export const LANGUAGES: Language[] = ['sv', 'en'];

const sv = {
  'app.title': 'Skitgubbe',
  'app.tagline': 'Bli av med dina kort – eller bli Skitgubbe 💩',

  'start.heading': 'Nytt parti',
  'start.opponents': 'Motståndare',
  'start.difficulty': 'Svårighetsgrad',
  'start.play': 'Spela',
  'start.resume': 'Fortsätt pågående parti',
  'start.rules': 'Läs reglerna',
  'start.bots.one': '1 bot',
  'start.bots.many': '{n} bottar',

  'level.1': 'Nybörjare',
  'level.2': 'Van',
  'level.3': 'Räknare',
  'level.4': 'Taktiker',
  'level.5': 'Hajen',
  'level.1.desc': 'Spelar rätt, men slarvar ibland.',
  'level.2.desc': 'Felfri. Sparar tvåor och tior till nödläge.',
  'level.3.desc': 'Minns korten som visats och bedömer risken att chansa.',
  'level.4.desc': 'Räknar odds och bygger mot fyra lika.',
  'level.5.desc': 'Räknar allt. Planerar slutspelet.',

  'zone.hand': 'Din hand',
  'zone.öppna': 'Öppna bordskort',
  'zone.dolda': 'Dolda bordskort',
  'zone.högen': 'Högen',
  'zone.dragstapeln': 'Dragstapeln',
  'zone.empty': 'Tom',

  'action.play': 'Lägg {n} kort',
  'action.playOne': 'Lägg kortet',
  'action.turn': 'Vänd kortet',
  'action.takeHögen': 'Ta högen',
  'action.chansa': 'Chansa',
  'action.ståÖver': 'Stå över',
  'action.skip': 'Hoppa över animationer',
  'action.unskip': 'Visa animationer',

  'hint.selectSameRank': 'Bara kort av samma valör kan läggas ihop.',
  'hint.tapHögen': 'Tryck på högen för att lägga.',
  'hint.noDragstapel': 'Chansa går inte – dragstapeln är slut.',
  'hint.alreadyChansat': 'Du har redan chansat den här turen.',
  'hint.chansaHandOnly': 'Chansa går bara medan du har kort på handen.',
  'hint.yourTurn': 'Din tur.',
  'hint.waiting': 'Väntar på {name}…',
  'hint.mustTake': 'Inget går att lägga. Ta högen.',
  'hint.dolda': 'Välj ett dolt bordskort och vänd det. Du ser det inte först.',

  'event.played': '{name} la {cards}',
  'event.tookHögen': '{name} tog högen ({n} kort)',
  'event.chansaWin': '{name} chansade och fick {card} – gick vägen',
  'event.chansaFail': '{name} chansade, fick {card} – för lågt, tog högen',
  'event.turnWin': '{name} vände {card} – gick vägen',
  'event.turnFail': '{name} vände {card} – för lågt, tog högen',
  'event.burnTia': '{name} la en tia – högen försvinner, spelar igen',
  'event.burnFyraLika': 'Fyra lika! Högen försvinner – {name} spelar igen',
  'event.stoodOver': '{name} stod över',
  'event.finished': '{name} är klar',

  'end.heading': 'Partiet är slut',
  'end.skitgubbe': '{name} är Skitgubbe 💩',
  'end.youAreSkitgubbe': 'Du är Skitgubbe 💩',
  'end.youWon': 'Du blev klar först!',
  'end.place': '{place}. {name}',
  'end.again': 'Spela igen',
  'end.newSettings': 'Ändra inställningar',

  'player.you': 'Du',
  'player.bot': 'Bot {n}',

  'prep.title': 'Förberedelserundan',
  'prep.playTitle': 'Spelet börjar',
  'prep.intro':
    'Innan spelet börjar får du fritt flytta kort mellan hand och dina platser, och lägga ett handkort på en motståndares plats av samma valör. Bottarna gör sina drag samtidigt. Tryck Klar när du är nöjd.',
  'prep.rulesShow': 'Vad får jag göra?',
  'prep.rulesHide': 'Dölj',
  'prep.myPlatser': 'Dina platser',
  'prep.klar': 'Klar',
  'prep.klarChip': 'Klar',
  'prep.klarAgain': 'Klar igen',
  'prep.botsWorking': 'Väntar på bottarna…',
  'prep.youKlarStatus': 'Du är klar. Väntar på bottarna…',
  'prep.youAreKlar': 'Du är klar.',
  'prep.statusStart': 'Ordna dina kort medan bottarna ordnar sina. Ingen brådska – tryck Klar när du är nöjd.',
  'prep.selHand': '{card} vald. Tryck på en plats med guldram.',
  'prep.selPlats': '{card} vald. Tryck på ett kort på handen för att byta.',
  'prep.selEmpty': 'Tom plats vald. Tryck på ett kort på handen för att lägga det här.',
  'prep.chipSwap': 'Byt',
  'prep.chipLay': 'Lägg på',
  'prep.chipHere': 'Lägg här',
  'prep.takeUp': 'Ta upp {n}',
  'prep.takeLast': 'Ta upp',
  'prep.klarBlocked': 'Lägg ett kort på varje plats innan du trycker Klar.',
  'prep.newTag': 'Ny',
  'prep.fromTag': 'Från {bot}',
  'prep.handCount': '{name} har {n} kort på handen',
  'prep.rRank': 'Bara samma valör: din {card} kan inte läggas på {whose} {rank}.',
  'prep.rMulti': 'Platsen har {n} kort och kan inte bytas bort. Lägg bara samma valör där, eller ta upp de extra först.',
  'prep.rMultiSel': 'Platsen har {n} kort och kan inte bytas bort. Tryck Ta upp för att ta upp de extra.',
  'prep.rPickFirst': 'Välj först ett kort på handen att lägga på {bot}.',
  'prep.rOwnOnly': 'Du byter bara med dina egna platser.',
  'prep.rKlar': 'Du har tryckt Klar. Lägger någon ett kort på dig får du göra fler drag.',
  'prep.rOver': 'Förberedelserundan är slut.',
  'prep.rFewLeft': 'Dragstapeln räcker inte: då har du {cards} på handen men {spots}. Lägg ett kort på varje tom plats först.',
  'prep.cards.one': '{n} kort',
  'prep.cards.many': '{n} kort',
  'prep.spots.one': '{n} tom plats',
  'prep.spots.many': '{n} tomma platser',
  'prep.rCap': 'Inga fler kort får läggas på andra i den här rundan.',
  'prep.rOppEmpty': '{whose} plats är tom – där kan ingen lägga.',
  'prep.selLost': '{bot} lade ett kort på platsen du valde, så den kan inte bytas längre. Välj igen.',
  'prep.youSwap': 'Du lade ut {out} och tog {in} till handen.',
  'prep.youLayOwn': 'Du lade {card} på {rank}.',
  'prep.youLayEmpty': 'Du lade {card} på en tom plats.',
  'prep.youTake': 'Du tog upp {cards}.',
  'prep.emptyNote': ' Platsen är tom – lägg ett kort där innan du trycker Klar.',
  'prep.youLayOpp': 'Du lade {card} på {whose} {rank}.',
  'prep.youDrew': ' Du drog {cards}.',
  'prep.youDrewNone': ' Du drog inget – du har redan 3 kort.',
  'prep.deckEmpty': ' Dragstapeln är slut – du drog inget.',
  'prep.botSwap': '{bot} lade ut {out} och tog {in} till handen.',
  'prep.botTake': '{bot} tog upp {cards} från sin plats.',
  'prep.botLayYou': '{bot} lade {arank} på {rank}.',
  'prep.botLayBot': '{bot} lade {arank} på {whose} {rank}.',
  'prep.botLayOwn': '{bot} lade {card} på sin {rank}.',
  'prep.botLayEmpty': '{bot} lade {card} på en tom plats.',
  'prep.botDrew': ' {bot} drog {n} kort.',
  'prep.lifted': ' {bot} är inte klar längre.',
  'prep.botKlar': '{bot} är klar.',
  'prep.liftTitle': 'Du är inte klar längre',
  'prep.liftBody': 'Gör fler drag om du vill – du kan ta upp kortet med Ta upp – och tryck Klar igen.',
  'prep.confirmTitle': 'Lägga på {bot}?',
  'prep.confirmBody': 'Du lägger din {card} på {whose} {rank}. Det går inte att ångra.',
  'prep.confirmDraw': 'Sedan drar du upp till 3 kort på handen från dragstapeln.',
  'prep.confirmNoDraw': 'Du har kvar 3 kort eller fler på handen, så du drar inget.',
  'prep.confirmDeckEmpty': 'Dragstapeln är slut, så du drar inget.',
  'prep.confirmNote': 'Frågan kommer bara första gången i partiet.',
  'prep.confirmOk': 'Lägg {card}',
  'prep.cancel': 'Avbryt',
  'prep.endTitle': 'Förberedelserundan är slut',
  'prep.endRefill': 'Du drog {cards} från dragstapeln, upp till 3 kort på handen.',
  'prep.endRefillEmpty': 'Dragstapeln är slut – du drog inget.',
  'prep.endBotsRefill': 'Alla med färre än 3 kort fyller på till 3.',
  'prep.allKlar': 'Alla är klara.',
  'prep.botStarts': '{bot} börjar – lägst kort på handen.',
  'prep.youStart': 'Du börjar – din {card} är lägst kort på handen.',
  'prep.playStatusBot': '{bot} börjar – lägst kort på handen. Väntar på {bot}…',
  'prep.playStatusYou': 'Du börjar – lägst kort på handen. Din tur.',
  'prep.ok': 'Spela',
  'prep.possessive': '{name}:s',
} as const;

type Key = keyof typeof sv;

const en: Record<Key, string> = {
  'app.title': 'Skitgubbe',
  'app.tagline': 'Get rid of your cards – or become the Skitgubbe 💩',

  'start.heading': 'New game',
  'start.opponents': 'Opponents',
  'start.difficulty': 'Difficulty',
  'start.play': 'Play',
  'start.resume': 'Resume game in progress',
  'start.rules': 'Read the rules',
  'start.bots.one': '1 bot',
  'start.bots.many': '{n} bots',

  'level.1': 'Beginner',
  'level.2': 'Steady',
  'level.3': 'Counter',
  'level.4': 'Tactician',
  'level.5': 'Shark',
  'level.1.desc': 'Plays by the rules, but slips up now and then.',
  'level.2.desc': 'Makes no mistakes. Saves twos and tens for emergencies.',
  'level.3.desc': 'Remembers the cards shown and weighs the risk of a gamble.',
  'level.4.desc': 'Works out the odds and builds towards four of a kind.',
  'level.5.desc': 'Counts everything. Plans the endgame.',

  'zone.hand': 'Your hand',
  'zone.öppna': 'Face-up cards',
  'zone.dolda': 'Face-down cards',
  'zone.högen': 'The pile',
  'zone.dragstapeln': 'Draw pile',
  'zone.empty': 'Empty',

  'action.play': 'Play {n} cards',
  'action.playOne': 'Play the card',
  'action.turn': 'Turn the card',
  'action.takeHögen': 'Take the pile',
  'action.chansa': 'Gamble',
  'action.ståÖver': 'Stand over',
  'action.skip': 'Skip animations',
  'action.unskip': 'Show animations',

  'hint.selectSameRank': 'Only cards of the same rank can be played together.',
  'hint.tapHögen': 'Tap the pile to play.',
  'hint.noDragstapel': 'You cannot gamble – the draw pile is empty.',
  'hint.alreadyChansat': 'You have already gambled this turn.',
  'hint.chansaHandOnly': 'You can only gamble while you have cards in hand.',
  'hint.yourTurn': 'Your turn.',
  'hint.waiting': 'Waiting for {name}…',
  'hint.mustTake': 'Nothing can be played. Take the pile.',
  'hint.dolda': 'Pick a face-down card and turn it. You do not get to look first.',

  'event.played': '{name} played {cards}',
  'event.tookHögen': '{name} took the pile ({n} cards)',
  'event.chansaWin': '{name} gambled and got {card} – high enough',
  'event.chansaFail': '{name} gambled, got {card} – too low, took the pile',
  'event.turnWin': '{name} turned {card} – high enough',
  'event.turnFail': '{name} turned {card} – too low, took the pile',
  'event.burnTia': '{name} played a ten – the pile is gone, plays again',
  'event.burnFyraLika': 'Four of a kind! The pile is gone – {name} plays again',
  'event.stoodOver': '{name} stood over',
  'event.finished': '{name} is out',

  'end.heading': 'Game over',
  'end.skitgubbe': '{name} is the Skitgubbe 💩',
  'end.youAreSkitgubbe': 'You are the Skitgubbe 💩',
  'end.youWon': 'You went out first!',
  'end.place': '{place}. {name}',
  'end.again': 'Play again',
  'end.newSettings': 'Change settings',

  'player.you': 'You',
  'player.bot': 'Bot {n}',

  'prep.title': 'Preparation round',
  'prep.playTitle': 'Play begins',
  'prep.intro':
    "Before play begins you may freely move cards between your hand and your spots, and place a hand card onto an opponent's spot of the same rank. The bots make their moves at the same time. Press Ready when you are satisfied.",
  'prep.rulesShow': 'What may I do?',
  'prep.rulesHide': 'Hide',
  'prep.myPlatser': 'Your spots',
  'prep.klar': 'Ready',
  'prep.klarChip': 'Ready',
  'prep.klarAgain': 'Ready again',
  'prep.botsWorking': 'Waiting for the bots…',
  'prep.youKlarStatus': 'You are ready. Waiting for the bots…',
  'prep.youAreKlar': 'You are ready.',
  'prep.statusStart': 'Arrange your cards while the bots arrange theirs. No hurry – press Ready when you are satisfied.',
  'prep.selHand': '{card} selected. Tap a spot with a gold frame.',
  'prep.selPlats': '{card} selected. Tap a card in your hand to swap.',
  'prep.selEmpty': 'Empty spot selected. Tap a card in your hand to put it here.',
  'prep.chipSwap': 'Swap',
  'prep.chipLay': 'Place',
  'prep.chipHere': 'Place here',
  'prep.takeUp': 'Pick up {n}',
  'prep.takeLast': 'Pick up',
  'prep.klarBlocked': 'Put a card on every spot before you press Ready.',
  'prep.newTag': 'New',
  'prep.fromTag': 'From {bot}',
  'prep.handCount': '{name} holds {n} cards in hand',
  'prep.rRank': 'Same rank only: your {card} cannot go on {whose} {rank}.',
  'prep.rMulti': 'This spot holds {n} cards and cannot be swapped away. Only the same rank goes there – or pick the extras up first.',
  'prep.rMultiSel': 'This spot holds {n} cards and cannot be swapped away. Tap Pick up to take the extras.',
  'prep.rPickFirst': 'First choose a hand card to place on {bot}.',
  'prep.rOwnOnly': 'You can only swap with your own spots.',
  'prep.rKlar': 'You have pressed Ready. If someone places a card on you, you can move again.',
  'prep.rOver': 'The preparation round is over.',
  'prep.rFewLeft': 'The draw pile is too low: you would hold {cards} for {spots}. Fill every empty spot first.',
  'prep.cards.one': '{n} card',
  'prep.cards.many': '{n} cards',
  'prep.spots.one': '{n} empty spot',
  'prep.spots.many': '{n} empty spots',
  'prep.rCap': 'No more cards may be placed on others in this round.',
  'prep.rOppEmpty': '{whose} spot is empty – nobody can place a card there.',
  'prep.selLost': '{bot} placed a card on the spot you chose, so it can no longer be swapped. Choose again.',
  'prep.youSwap': 'You put out {out} and took {in} into your hand.',
  'prep.youLayOwn': 'You put {card} on {rank}.',
  'prep.youLayEmpty': 'You put {card} on an empty spot.',
  'prep.youTake': 'You picked up {cards}.',
  'prep.emptyNote': ' The spot is empty – put a card there before you press Ready.',
  'prep.youLayOpp': 'You placed {card} on {whose} {rank}.',
  'prep.youDrew': ' You drew {cards}.',
  'prep.youDrewNone': ' You drew nothing – you already have 3 cards.',
  'prep.deckEmpty': ' The draw pile is empty – you drew nothing.',
  'prep.botSwap': '{bot} put out {out} and took {in} into its hand.',
  'prep.botTake': '{bot} picked {cards} up from its spot.',
  'prep.botLayYou': '{bot} placed {arank} on {rank}.',
  'prep.botLayBot': '{bot} placed {arank} on {whose} {rank}.',
  'prep.botLayOwn': '{bot} put {card} on its {rank}.',
  'prep.botLayEmpty': '{bot} put {card} on an empty spot.',
  'prep.botDrew': ' {bot} drew {n} card(s).',
  'prep.lifted': ' {bot} is no longer ready.',
  'prep.botKlar': '{bot} is ready.',
  'prep.liftTitle': 'You are no longer ready',
  'prep.liftBody': 'Make more moves if you like – you can pick the card up with Pick up – and press Ready again.',
  'prep.confirmTitle': 'Place on {bot}?',
  'prep.confirmBody': 'You place your {card} on {whose} {rank}. This cannot be undone.',
  'prep.confirmDraw': 'Then you draw from the draw pile until you hold 3 cards.',
  'prep.confirmNoDraw': 'You still hold 3 or more cards, so you draw nothing.',
  'prep.confirmDeckEmpty': 'The draw pile is empty, so you draw nothing.',
  'prep.confirmNote': 'You are only asked the first time in a game.',
  'prep.confirmOk': 'Place {card}',
  'prep.cancel': 'Cancel',
  'prep.endTitle': 'The preparation round is over',
  'prep.endRefill': 'You drew {cards} from the draw pile, up to 3 cards in hand.',
  'prep.endRefillEmpty': 'The draw pile is empty – you drew nothing.',
  'prep.endBotsRefill': 'Everyone with fewer than 3 cards draws up to 3.',
  'prep.allKlar': 'Everyone is ready.',
  'prep.botStarts': '{bot} goes first – lowest card in hand.',
  'prep.youStart': 'You go first – your {card} is the lowest card in hand.',
  'prep.playStatusBot': '{bot} goes first – lowest card in hand. Waiting for {bot}…',
  'prep.playStatusYou': 'You go first – lowest card in hand. Your turn.',
  'prep.ok': 'Play',
  'prep.possessive': "{name}'s",
};

const TABLES: Record<Language, Record<Key, string>> = { sv, en };

/** Looks a string up, and says which language it speaks (for rankWord). */
export type Translate = ((key: Key, params?: Record<string, string | number>) => string) & { language: Language };

export function translator(language: Language): Translate {
  const table = TABLES[language];
  const t = (key: Key, params?: Record<string, string | number>) => {
    let text: string = table[key];
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  };
  return Object.assign(t, { language });
}

export type StringKey = Key;

/** How a rank is named in a sentence: "en 7:a" / "a 7", "7:a" / "7", "din 7:a" / "your 7" (H-2). */
export type RankForm = 'a' | 'bare' | 'your';

/** Swedish rank words that are not "{n}:a": with their article, and bare. */
const RANK_SV: Partial<Record<Rank, [string, string]>> = {
  J: ['en knekt', 'knekt'],
  Q: ['en dam', 'dam'],
  K: ['en kung', 'kung'],
  A: ['ett ess', 'ess'],
  '2': ['en tvåa', 'tvåa'],
  '10': ['en tia', 'tia'],
};

const RANK_EN: Partial<Record<Rank, string>> = { J: 'jack', Q: 'queen', K: 'king', A: 'ace' };

export function rankWord(language: Language, rank: Rank, form: RankForm): string {
  if (language === 'sv') {
    const [withArticle, bare] = RANK_SV[rank] ?? [`en ${rank}:a`, `${rank}:a`];
    if (form === 'a') return withArticle;
    if (form === 'your') return `${withArticle.startsWith('ett ') ? 'ditt' : 'din'} ${bare}`;
    return bare;
  }
  const bare = RANK_EN[rank] ?? rank;
  if (form === 'a') return `${/^(8|ace)$/.test(bare) ? 'an' : 'a'} ${bare}`;
  if (form === 'your') return `your ${bare}`;
  return bare;
}

/**
 * The five rules of förberedelserundan, word for word from the rules page
 * (`prep.rule1` to `prep.rule5`) with its markup removed (B-2).
 */
export const PREP_RULES: Record<Language, readonly string[]> = {
  sv: [
    'Flytta fritt kort mellan hand och egna öppna bordskort: byt ett handkort mot ett öppet bordskort som ligger ensamt på sin plats, eller lägg ett handkort av samma valör ovanpå ett av dina egna, eller vilket kort som helst på en tom plats – då fyller du på handen till 3 från stapeln. När du är klar ska varje plats ha minst ett kort.',
    'Lägg ett handkort på valfri motståndares öppna bordskort av samma valör – de får då 2 kort eller fler på samma plats. Efter varje sådant kort fyller du på handen till 3 från stapeln – har du redan 3 eller fler drar du inget.',
    'Alla får ta upp kort från sina platser till handen, även det sista – men när man är klar ska varje plats ha minst ett kort.',
    'Man kan ha fler än 3 kort på handen om de extra kommer från egna öppna bordskort – men aldrig från dragstapeln.',
    'Flera kort på samma plats spelas som vanliga öppna bordskort av samma valör – ett eller alla på en gång.',
  ],
  en: [
    'Freely move cards between your hand and your own open table cards: swap a hand card for an open table card that lies alone on its spot, or put a hand card of the same rank on top of one of your own, or any card on an empty spot – then refill your hand to 3 from the draw pile. When you are ready, every spot must hold at least one card.',
    "Place a hand card onto any opponent's open table card of the same rank – they then have 2+ cards there. After each such card you refill your hand to 3 from the draw pile – with 3 or more already, you draw nothing.",
    'Everyone may pick cards up from their spots into their hand, the last one too – but when you are ready, every spot must hold at least one card.',
    'You can have more than 3 cards in hand if extras come from your own open table cards – but never from the draw pile.',
    'Several cards on the same spot are played like ordinary open table cards of the same rank – one or all at once.',
  ],
};
