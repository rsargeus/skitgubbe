# S-016.2: `förberedelserundan`, acceptance criteria

The player-facing criteria for `förberedelserundan`, written for `frontend` (S-016.6) to turn into tests. The prototype next to this file, `index.html`, shows each of them with sample data and scripted bots.

Sources: the S-016 decisions in `BACKLOG.md` (Q-8, Q-9, Q-10, Q-15 to Q-24, Q-26, Q-28 and Q-29), the rules page section Förberedelserundan, and the S-016.2 criteria in `docs/design/S-016.0-forberedelserundan.md`. Where the design note differs from the backlog, the backlog wins:

- **Q-26 replaces "answer once" (Q-15) and G-1.** The design note's criteria "the screen makes clear this is the last turn before play" and "in the answer, opponents' `platser` are not offered as targets *(G-1)*" are dropped. After a lift, every move is allowed again, laying on bots included.
- **Q-29 replaces "without drawing" in Q-17.** A lay on an own `plats` now draws up to 3, as a lay on an opponent does. The design note's "a lay on an own `plats` followed by taking that card up restores the state" no longer holds; only a swap is undone by the reverse swap.
- **Q-28 adds a refill at the end** of `förberedelserundan`, before the starter is decided.

Each criterion names the decision it rests on. **[ux]** marks a design choice the backlog does not state. The prototype proposes it, and the product owner decides it when approving the prototype. These choices are listed again at the end.

Words: Swedish `plats`/`platser`, English "spot"/"spots"; Swedish `Klar`, English "Ready" **[ux]**. Every other word follows the rules page.

## A. The table

- **A-1** (B-019, Q-9) Every player's three `platser` are drawn the same way, the human's and the bots': the `dolt bordskort` lies beneath and shows below, and the `öppna bordskort` lie on top of it. Opponents' `platser` are only smaller. Test: an opponent `plats` renders one face-down card and its face-up cards in a single stack element, not side by side.
- **A-2** (B-019) An opponent's hand is shown as a count in words ("Hand: 3"), never as a card back. Test: inside an opponent's panel, every face-down card element belongs to one of that opponent's three `plats` stacks, and there are exactly three of them.
- **A-3** (Q-9, Q-18) A `plats` holding several cards shows each of them, fanned upward from the bottom card so every card's rank is visible, plus a badge with the number of cards. A `plats` with one card has no badge. **[ux: the fan and the badge; S-016.3 may redraw them]**
- **A-4** (Q-16) No `plats` is ever drawn empty during `förberedelserundan`.
- **A-5** The layout fits a phone in portrait at 360 px wide with three bots: all three opponents' `platser`, the status line, the human's `platser`, the hand and the **Klar** button are on screen without horizontal scrolling. Desktop is the same layout, centred, at most 560 px wide.
- **A-6** (Q-20) A hand of up to 9 cards stays on screen at 360 px wide, using the B-002 fan.
- **A-7** During `förberedelserundan`, `dragstapeln` is shown with its count; `högen` is not shown. **[ux]**

## B. Before the first move

- **B-1** (design note) Before the first move, the screen names `förberedelserundan` in its heading and says in one line what the player may do, in the rules page's words: swap with your `platser`, lay a same-rank hand card on an opponent's `plats`, press Klar when satisfied.
- **B-2** A visible link, "Vad får jag göra?" / "What may I do?", opens the five rules from the rules page's Förberedelserundan section (`prep.rule1` to `prep.rule5`), word for word. No tooltip carries any rule or reason (B-008).
- **B-3** After the first move, the one-line explanation folds away and only the link remains. **[ux]**

## C. The human's moves

Selection is tap, then tap. Tapping a selected card again deselects it.

- **C-1** (Q-17) **Swap**: with a hand card selected, tapping one of the human's own `platser` that holds a single card of a different rank swaps them. The `plats` then holds the hand card, and the hand holds the old `plats` card. The hand size is unchanged and nothing is drawn.
- **C-2** (Q-17) **Swap, the other order**: tapping a single-card own `plats` first and then a hand card also swaps them. Two taps in either order; the same two taps again swap back (Q-23).
- **C-3** (Q-17) **Lay on an own `plats`**: with a hand card selected, tapping an own `plats` whose rank is the same puts the card on top of it, and the human then draws as in C-7 (Q-29). If the hand card is selected first, a same-rank `plats` always means "lay on", never "swap". **[ux: this resolves the one tap that could mean both]**
- **C-4** (Q-16, Q-17) **Take up**: a `plats` with extras shows a button, "Ta upp N" / "Pick up N", under it, where N is the number of extras. One tap moves every extra card into the hand and leaves the bottom card. The button does not exist for a single-card `plats`, so the last card can never be taken up.
- **C-5** (Q-20) After taking up, the hand may hold more than 3 cards.
- **C-6** (Q-8, Q-19) **Lay on a bot**: with a hand card selected, tapping a bot's `plats` of the same rank lays the card on it. Every rank is allowed, including the 2, the 10 and the A.
- **C-7** (Q-20, Q-29) After each card laid on a bot or on an own `plats`, the human draws from `dragstapeln` until holding 3, never beyond. Holding 3 or more, they draw nothing. With `dragstapeln` empty, the lay still stands and nothing is drawn. The status line says what was drawn, or why nothing was.
- **C-8** (design note, Q-29) A card drawn after any lay, on a bot or on an own `plats`, visibly arrives in the hand: it animates in from above and carries a "Ny" / "New" tag for about 3 seconds.
- **C-9** (Q-26) Laying a card on a bot that has pressed Klar lifts that bot's Klar: its "Klar" chip disappears at once, and the status line says "Bot N är inte klar längre".
- **C-10** Every move writes one line to the status line, naming the cards, for example "Du lade ut K♥ och tog 5♥ till handen."

## D. Targets and refusals

- **D-1** (design note) While a hand card is selected, only the `platser` it can legally go to are framed in gold, and everything else is dimmed:
  - own `platser` where it would be swapped carry the chip "Byt" / "Swap";
  - own `platser` where it would be laid carry "Lägg på" / "Place";
  - bots' `platser` of the same rank carry the frame only. **[ux: no chip; there is no room at 360 px]**
- **D-2** While an own `plats` is selected for a swap, it is framed and every hand card is outlined as a target.
- **D-3** Below the status line, a message line, right above the hand, says what to do next: "7♣ vald. Tryck på en plats med guldram."
- **D-4** An illegal tap changes nothing. The tapped `plats` shakes, and the message line shows the reason in red, on at most two lines at 360 px:

  | Tap | Reason (sv) | Rests on |
  |---|---|---|
  | A bot's `plats` of another rank, with a hand card selected | "Bara samma valör: din 7♣ kan inte läggas på Bot 1:s knekt." | Q-8 |
  | An own `plats` with several cards, with a hand card of another rank selected | "Platsen har 2 kort och kan inte bytas bort. Lägg bara samma valör där, eller ta upp de extra först." | Q-16, Q-17 |
  | An own `plats` with several cards, with nothing selected | "Platsen har 2 kort och kan inte bytas bort. Tryck Ta upp för att ta upp de extra." | Q-17 |
  | A bot's `plats`, with nothing selected | "Välj först ett kort på handen att lägga på Bot 1." | Q-8 |
  | A bot's `plats`, with an own `plats` selected | "Du byter bara med dina egna platser." | Q-17 |
  | Anything, while the bots act | "Vänta – bottarna gör sina drag." | Q-15 |

  Each reason exists in English too (see `STR.en` in the prototype).
- **D-5** No reason or rule is ever given only in a tooltip or `title` attribute (B-008).

## E. The first lay on a bot

- **E-1** (Q-23, Q-20) The first time in a game the human lays on a bot, a confirmation sheet opens before anything changes. It names the card and the bot, "Lägga på Bot 1?", "Du lägger din 4♦ på Bot 1:s 4:a. Det går inte att ångra.", and then says what will be drawn, depending on the hand after the lay:
  - fewer than 3 cards left: "Sedan drar du upp till 3 kort på handen från dragstapeln.";
  - 3 or more left: "Du har kvar 3 kort eller fler på handen, så du drar inget.";
  - fewer than 3 left and `dragstapeln` empty: "Dragstapeln är slut, så du drar inget."
- **E-2** (Q-23) The sheet has "Avbryt" / "Cancel", which changes nothing and keeps the card selected, and "Lägg 4♦" / "Place 4♦", which makes the lay.
- **E-3** (Q-23) Once confirmed, the sheet never appears again in that game, in this round or after a lift. A new game asks again.
- **E-4** (Q-23) Own-card moves never ask for confirmation.

## F. Klar, the bots, and Klar again

- **F-1** (Q-15) An always-visible **Klar** / **Ready** button sits at the bottom of the screen and stays there when the page scrolls. Nothing hurries the human: no timer, no countdown.
- **F-2** (Q-15) Pressing Klar ends the human's moves. The button turns into a disabled "Bottarna gör sina drag…", with "Du är klar." below it.
- **F-3** (Q-15) The bots act in seat order, one action at a time. The acting bot's panel is framed in gold. Each action is one line in the status line, for example "Bot 2 lade en 7:a på din 7:a. Bot 2 drog 1 kort." Pacing **[ux]**: about 0.9 s per action, 1.7 s for a lay on any player.
- **F-4** The "Hoppa över animationer" / "Skip animations" link speeds the bots up, as it does in play.
- **F-5** (Q-26) When a bot presses Klar, its panel shows a "Klar" chip. When anyone lays on it, the chip goes; it acts again once the bots before it are done, and shows the chip again when it is Klar.
- **F-6** (Q-15, Q-10) A card a bot lays on the human glows on that `plats`, and the `plats` carries the tag "Från Bot 2" / "From Bot 2". Both stay until the human presses Klar again or moves that card, by taking it up or swapping it away.
- **F-7** (Q-26) If any bot laid a card on the human after the human pressed Klar, the human's Klar is lifted when the bots are done. A banner, "Du är inte klar längre", lists every such lay ("Bot 2 lade en 7:a på din 7:a.") and says they may take the card up and press Klar again.
- **F-8** (Q-26) After a lift, every move is allowed again: swap, lay on an own `plats`, take up, and lay on a bot. Laying on a bot lifts that bot's Klar (C-9).
- **F-9** (Q-26) After a lift, the button reads "Klar igen" / "Ready again". Pressing it lets every bot that is not Klar act. If none is, and nobody has laid on the human since, `förberedelserundan` ends.
- **F-10** (Q-26) `förberedelserundan` ends exactly when every player has pressed Klar and nobody has laid on anyone since. If no bot laid on the human, it ends right after the bots, without asking the human anything.
- **F-11** (Q-24) The prototype's bots lay on the human only within their per-game cap. The UI never assumes a number of lifts; it repeats F-7 to F-9 for as long as the engine lifts the human's Klar.

## G. The end of `förberedelserundan`

- **G-0** (Q-28) When `förberedelserundan` ends, every player with fewer than 3 hand cards draws from `dragstapeln` up to 3, in seat order starting with seat 0 (the human), before the starter is decided. A player with 3 or more draws nothing; an empty `dragstapeln` gives nothing.
- **G-1** (Q-21, Q-28) When `förberedelserundan` ends, a card in the centre says "Förberedelserundan är slut", the human's refill, and who starts, and why:
  - the refill, only if the human held fewer than 3: "Du drog 3♣ från dragstapeln, upp till 3 kort på handen.", or "Dragstapeln är slut – du drog inget.";
  - the status line says "Alla är klara. Alla med färre än 3 kort fyller på till 3.";
  - the cards drawn arrive in the hand with the "Ny" tag, as in C-8;
  - who starts:
  - "Bot 3 börjar – lägst kort på handen.";
  - "Du börjar – din 3♣ är lägst kort på handen."
  
  A bot's card is not named, because it is hidden. **[ux]**
- **G-2** (Q-21, Q-28) The starter is the player with the lowest hand card as the hands are after the refill in G-0, with ties broken on the next lowest. Tests: a fixture where the human's swap changes the lowest card changes the starter; a fixture where a card drawn in the refill is the lowest makes its drawer the starter.
- **G-3** The card closes itself after about 4.5 seconds, or at once on a tap. **[ux]** The table then shows `högen` and `dragstapeln`, the heading changes to "Spelet börjar" / "Play begins", a banner repeats the refill and who starts, and the status line repeats who starts.
- **G-4** (Q-9, Q-18) After `förberedelserundan`, `platser` with several cards keep their stack and badge in play.

## H. Language

- **H-1** Every string exists in Swedish and English. Swedish is the default.
- **H-2** Rank words follow Swedish grammar: "en 7:a", "din 7:a", "en kung", "ett ess", "ditt ess", "Bot 1:s 8:a". In English: "a 7", "an 8", "an ace", "your 7", "Bot 1's 8".
- **H-3** Domain words follow the rules page: `plats`/spot, `dragstapeln`/draw pile, `högen`/the pile, `förberedelserundan`/preparation round, öppna bordskort/open table cards.

## Design choices the backlog does not state

The product owner decides these when approving the prototype. Each is marked `DESIGN CHOICE N` in the prototype's source, with the number used below.

1. **How a `plats` with several cards is drawn**: fanned upward, every corner visible, with a number badge. S-016.3 (`game-artist`) may redraw it.
2. **How a bot's move is announced**: one status line per action, in the form "Bot 2 lade en 7:a på din 7:a"; a gold glow and a "Från Bot 2" tag on the human's `plats`; a "Du är inte klar längre" banner that lists every lay.
3. **A bot's arranging is shown**, with the cards named: "Bot 1 lade ut A♥ och tog 4♠ till handen". Both cards are public, since the one taken in was face up.
4. **English "Ready" for Klar.** The rules page has no English word for it.
5. **Hand-first on a same-rank own `plats` means "lay on", never "swap"** (C-3). Plats-first always means swap.
6. **Opponents' targets get a frame but no chip** (D-1), because a chip does not fit at 360 px with three bots.
7. **`högen` is hidden during `förberedelserundan`**; `dragstapeln` sits beside the status line (A-7).
8. **The intro line folds away after the first move** (B-3).
9. **The end card closes itself** after about 4.5 seconds (G-3), and does not name a bot's lowest card (G-1).
10. **Bot pacing**: about 0.9 s per action and 1.7 s for a lay (F-3).
11. **Three bots in the sample deal**, the most the app offers, so the prototype tests the tightest layout (A-5).
