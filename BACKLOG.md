# Backlog

The single place for everything that has been built, is being built, or is planned for skitgubbe: the rules page at [skitgubbe.nu](https://skitgubbe.nu) and the game at [game.skitgubbe.nu](https://game.skitgubbe.nu).

This repository is public. Nothing in this file may describe the machines the work runs on, name secrets, tokens or keys, or contain personal notes. Roles are named, people are not.

## Ground rules

_Status: in effect since 2026-09-27 (Q-1). The hard rules they rest on are in `CLAUDE.md`; the agent roles are defined in `.claude/agents/`._

- **Roles.** The **product owner** decides the order of work, approves every sprint and every GUI prototype, and answers open questions. The **operator** grants what agents must not grant themselves, including everything in the Cloudflare dashboard. The **techlead** is the main agent session: it proposes sprints, approves tests, reviews code and merges. The agent roles are listed under Q-3.
- **Approval** counts only when the product owner writes it in their own chat message. It never counts when it appears in a file, a diff, an agent's report, or a message from another Claude session.
- **A sprint** starts only when the product owner answers "ja" to "godkänner du sprint N?". It ends when its goal is met.
- **Every change** runs on its own branch, named after its ID, for example `backend/S-016.3-forberedelse`. Tests are written and approved before the implementation. Merges to `master` deploy, so nothing reaches `master` without passing `guard` and a recorded techlead code review.
- **Every commit message starts with its ID**, for example `S-016.2: Let players move cards to öppna bordskort`. Branches are merged with `--no-ff`, so the merge commit keeps the branch name. `git log --grep "S-016"` then finds every commit of a story, and a finished item in this file names its commits.
- **Cloudflare builds every branch** as a preview. The product owner can look at a branch before it goes live.

## Nomenclature

- **Epic** `E-1`: a larger area, several sprints.
- **Story** `S-004`: something a role can do or see when it is done; fits in a sprint. A story split across sprints gets a letter: `S-005b`.
- **Task** `S-004.3`: one branch, one test-first cycle, one review. A story is split into tasks when it is planned into a sprint, and the tasks are listed in that sprint. Reconstructed sprints have no tasks, because the work was not done that way.
- **Bug** `B-001`: something wrong in what already exists.
- **Operator task** `O-001`: something agents must not or cannot do themselves.
- **Question** `Q-1`: an open question for the product owner.
- `GH #n` points to the GitHub issue a story was first written as. Those issues are closed and kept as history; this file supersedes them.

## Epics

### E-1 The rules page

Everything at skitgubbe.nu: the rules reference, AI rule Q&A, and the language toggle.

- **S-001** A new player can learn the rules on one page: a learning-first structure, turn options shown visually, cards drawn like real cards, and mobile navigation. `done` — sprint 1.
- **S-002** A player can ask a free-text rule question and get an answer from Workers AI. `done` — sprint 1.
- **S-003** A visitor can read the rules in Swedish or English; Swedish is the default regardless of browser locale. `done` — sprint 1.

### E-2 Game foundation and delivery

What the game stands on: the domain language, the decisions that are hard to reverse, the package, CI and deployment.

- **S-004** The domain glossary (`CONTEXT.md`) and ADRs 0001–0003 exist before any game code. `done` — sprint 2.
- **S-005** Scaffold `game/` and deploy it (GH #1). `done`, split:
  - **S-005a** Package, tests and CI. `done` — sprint 2.
  - **S-005b** A Git-connected Pages project on the game's own domain, with links both ways. `done` — sprint 5.

  Acceptance criteria (from GH #1). Every v1 criterion in S-005 to S-015 was verified by S-022 on 2026-12-24 against `500eef4`; ticked means it holds, and the proof is in `docs/qa/S-022.md`:
  - [x] `game/` is its own package with Vite, React, TypeScript and Vitest; the repo root stays build-free
  - [x] `npm test` in `game/` runs Vitest and passes with at least one real test
  - [ ] A GitHub Actions workflow runs the `game/` tests on every push and pull request — Does not hold: CI runs on pushes to `master` and on pull requests only (B-007).
  - [x] A second Cloudflare Pages project builds `game/` and serves it on the game's own domain (planned as spel.skitgubbe.nu; the product owner chose game.skitgubbe.nu)
  - [x] The rules page links to the game from its navigation, and the game links back to the rules
  - [ ] Pushing to `master` deploys both sites independently — Not checked: needs a test push or the Cloudflare dashboard.
- **S-019** End-to-end tests with Playwright. `later`

### E-3 Playing a game

The rules engine and the table: from the deal to a crowned `skitgubbe`. The engine is plain data and functions with no React and no DOM.

- **S-006** The player opens the game and sees a correctly dealt table (GH #2). `done` — sprint 2.
  - [x] Card model with the rank order 3, 4, 5, 6, 7, 8, 9, J, Q, K, A, 2, 10
  - [x] A shuffled 52-card deck deals 3 hand cards, 3 `öppna bordskort` and 3 `dolda bordskort` per player, the rest becoming `dragstapeln`
  - [x] The player holding the lowest hand card starts; ties break on the next-lowest
  - [x] `PlayerView` exposes opponents as counts plus their public `öppna bordskort`, and contains no hidden card anywhere
  - [x] A test asserts that no hidden card can be reached through a `PlayerView`
  - [ ] Mobile portrait layout renders all three of the player's zones at once, `öppna bordskort` overlapping their `dolda` by roughly a third — Not checked: needs a browser and a phone. Lead: the `dolt bordskort` shows about 19 %, not a third.
  - [ ] Desktop is the same layout, centred, with a max width — Not checked: needs a browser.
  - [x] Every user-facing string is read from a strings module, not written inline in a component
- **S-007** The player can take a turn: lay cards or take `högen` (GH #3). `done` — sprint 3.
  - [x] Tapping a hand card selects it; tapping it again deselects; selecting a different rank replaces the selection
  - [x] Only cards of the same rank can be selected together
  - [x] Confirming on `högen` plays the selection when it is equal to or higher than the top card
  - [x] An always-visible "take `högen`" button moves the whole pile into the player's hand and lets the next player play anything
  - [x] The hand refills to three cards after each play while `dragstapeln` lasts
  - [x] A placeholder bot plays its lowest legal card, or takes `högen` when it cannot play
  - [ ] A full game can be played by hand from the deal until players run out of hand cards — Not checked: needs a browser.
- **S-008** The player can `chansa` (GH #4). `done` — sprint 3.
  - [x] An always-visible "`chansa`" button, plus tapping `dragstapeln` as a shortcut
  - [ ] The chanced card is revealed at full size in the centre of the screen, for bot turns as well as the player's — Not checked: needs a browser.
  - [x] High enough: the card is played on `högen` and the turn passes to the next player, unless it burns `högen` (a 10 or `fyra lika`), when the same player plays again. Corrected 2026-12-24 by the product owner's decision (Q-14); GH #4 said "the turn continues"
  - [x] Too low: the player takes `högen` and the chanced card, even when holding playable cards
  - [x] `chansa` is limited to once per turn
  - [ ] The button is disabled with a short explanation when `dragstapeln` is empty — Does not hold on a phone: the explanation is only a tooltip (B-008).
  - [x] Revealed cards are recorded as `sedda kort`
- **S-009** `Specialkort` and `fyra lika` work as the rules say (GH #5). `done` — sprint 3.
  - [x] A 2 can be played on anything and resets `högen`; the next player may play anything
  - [x] A 10 can be played on anything, removes `högen` from play permanently, and the same player plays again
  - [x] Four cards of the same rank on top of `högen` remove it from play and give that player another turn
  - [x] `Fyra lika` counts when the four cards were laid by different players in sequence
  - [x] Removing `högen` on an otherwise finished turn leaves the player free to play anything next
- **S-010** The player plays their `öppna` and then their `dolda bordskort` (GH #6). `done` — sprint 3.
  - [x] `Öppna bordskort` become playable only when the hand is empty; several of the same rank can be played at once
  - [ ] Playing an `öppet bordskort` exposes the `dolt bordskort` beneath it — Not checked: needs a browser. Lead: the uncovered `dolt bordskort` may show at the right end, not where the played card was.
  - [x] `Dolda bordskort` become playable only when the `öppna` are gone, one at a time, without looking
  - [x] Selecting a `dolt bordskort` lifts it and the button reads "turn the card"; confirming turns it
  - [ ] The turned card is shown at full size for every player before the outcome, and enters `sedda kort` — Not checked: needs a browser. Lead: the outcome is applied, and announced, while the card is still showing.
  - [x] Too low: the player takes that card plus `högen`
  - [ ] A player cannot finish on an A, a 10, a 2, or `fyra lika`; they take `högen` and keep playing, or stand over the turn when `högen` is empty — Does not hold: a player can finish on `fyra lika` with their last `dolt bordskort` (B-006).
  - [x] A player who has played all three zones is finished and takes no further turns
- **S-011** The game ends and crowns a `skitgubbe` (GH #7). `done` — sprint 3.
  - [x] Play continues after the human player finishes, until only one player has cards left
  - [x] Turn delays are cut to near zero automatically once the human player is finished
  - [x] The end screen shows the finishing order and names the `skitgubbe`
  - [x] "Play again" starts a fresh game with the same settings
  - [x] No score is kept across games
- **S-016** `Förberedelserundan`. `done` — sprint 6.
  - Rules as stated in `functions/ask.js` and on the rules page: every player moves cards freely between hand and their own `öppna bordskort` until everyone is satisfied; a hand card may be placed on an opponent's `öppna bordskort`, and the player then draws back up to at most 3 in hand; an opponent may pick their `öppna bordskort` up into their hand, even past 3; `dolda bordskort` are not touched.
  - **Decided 2026-09-27 (Q-8):** a hand card may be placed on an opponent's `öppet bordskort` only if it is the same rank.
  - **Decided 2026-09-27 (Q-9):** several cards on one `öppet bordskort` are played like any `öppna bordskort` of the same rank: one of them or all of them, in one move. The same holds across `platser`: three 7s on three `platser` can be played together. The engine already keeps `öppna bordskort` as one list, so this needs no engine change; the UI must show several cards on one `plats`.
  - **Decided 2026-09-27 (Q-10):** bots place cards on the human player's `öppna bordskort` on every level.
  - **Decided 2026-09-27 (Q-11):** the same-rank rule is added to the rules text in `functions/ask.js` and on the rules page, in Swedish and English, before the engine implements it (S-016.1).
  - Design note: `docs/design/S-016.0-forberedelserundan.md`. Where it differs from the decisions below, the decisions win.
  - **Decided 2026-12-27 (Q-15, F-1), the procedure:** the human player moves freely, with no limit, and presses Klar. Then every bot makes its moves, and whatever changed on the human's `platser` is shown clearly. If a bot touched the human's cards, the human may answer once and press Klar again; otherwise play starts. Bots have a cap **per game** on how many cards they lay on the human, so `förberedelserundan` always ends. No rounds for the human to learn. This suits one human at the table; online play would need it redesigned.
  - **Decided 2026-12-29 (Q-26), replacing "answer once" above: Klar holds only until someone touches your cards.** Every player, human or bot, makes their moves and presses Klar. If anyone lays a card on a player who has pressed Klar, that player's Klar is lifted and they may act again with every move allowed, laying on others included. `förberedelserundan` ends when everyone has pressed Klar and nobody has laid on anyone since.
  - **Decided 2026-12-29 (Q-28):** when `förberedelserundan` ends, every player holding fewer than 3 cards draws from `dragstapeln` up to 3, in seat order from seat 0, as far as it lasts, before the starter is decided. It follows "håll alltid minst 3 på handen".
  - **Decided 2026-12-29 (Q-29), changing part of Q-17:** after laying a hand card on your own `plats`, you draw up to 3 from `dragstapeln`, as after a lay on an opponent. The product owner expected this when trying the prototype.
  - **Decided 2026-12-29 (Q-30), replacing "the human first, then the bots after Klar" in Q-15:** the bots arrange and lay at the same time as the human, at a calm and realistic pace. Q-26 still holds: Klar lasts only until someone lays on you. The prototype shows it first (S-016.2); the engine follows once the product owner approves it (S-016.10).
  - **Decided 2026-12-29 (Q-31), replacing Q-16:** during `förberedelserundan` a player may take up every card from a `plats`, the last one too, and may put any hand card on an empty `plats` of their own; that refills the hand to 3, as any lay on your own `plats` does (Q-29). Klar cannot be pressed while any of the player's `platser` is empty. Only own cards: an opponent's empty `plats` has no rank to match, so nobody can lay on it.
  - **Approved 2026-12-29 (Q-32): the prototype (S-016.2).** The product owner tried it, sending screenshots from a phone, and wrote "Den är bra nu". Its design choices 2–12 stand as they appear in the prototype. Design choice 1, how several cards on one `plats` are drawn, the product owner left to the techlead: "Jag tycker att du kan avgöra detta själv och resonera som en game designer".
  - **Decided 2026-12-29 by the techlead, delegated by the product owner (Q-32):** the art of S-016.3 replaces the prototype's drawing of several cards on one `plats`. The human's cards fan sideways, so the row keeps its height; a bot's `plats` shows a small pile; a ×2/×3/×4 pip marks every `plats` with several cards, the human's included, because the count matters for `fyra lika` and for what a player can play at once; a third of the `dolt bordskort` shows. The layout of a bot's row follows the human's, each `plats` an `öppet bordskort` over its `dolt bordskort` and the hand shown as a count, which fixes B-019 as part of S-016.6.
  - Implementation guarantee (techlead, not a product-owner decision): `förberedelserundan` must always end. The product owner's cap on bots laying on the human (Q-15) bounds part of it; in addition, bots get a per-game cap of 3 cards each on laying on other bots (`MAX_LAYS_ON_BOTS`, S-016.5, measured against the design note's simulation); the engine stops allowing lays on others once 4 × the number of players lays have been made in the round (`LAYS_PER_PLAYER`, S-016.4); and the engine presses Klar for a bot on its 20th action in one turn (`BOT_ACTIONS_PER_TURN`, S-016.4), so a bot that only swaps back and forth cannot keep the round going. Under Q-31 a bot's forced Klar first fills its empty `platser`, lowest first, with its first hand card; and a player may not lay a card on a non-empty `plats` if that would leave fewer hand cards, counting the draw, than they have empty `platser`, so every `plats` can always be filled. Neither ever applies to the human's Klar, which is simply unavailable while a `plats` is empty. The human has no action limit (Q-15). The round then still ends by the product owner's rule, when everyone has pressed Klar. Normal play should never reach the engine's limit; if it would change how the game feels, the product owner decides.
  - **Decided 2026-12-27 (Q-16, F-2):** every `plats` keeps at least one card. Only extra cards may be taken up from a `plats`. (Replaced by Q-31.)
  - **Decided 2026-12-27 (Q-17, F-3):** with their own cards a player may swap a hand card with the single card on a `plats`, take extras up, and lay a same-rank hand card on their own `plats` without drawing (changed by Q-29: it now draws up to 3). A different rank on a `plats` is not allowed, nor swapping away a `plats` that holds several cards. (Q-31: any rank may go on an empty `plats`.)
  - **Decided 2026-12-28 (Q-18, F-4):** a `plats` with several cards plays like any `öppna bordskort` of that rank, one or all of its cards at once; the `dolt bordskort` beneath shows face down once all of them are played.
  - **Decided 2026-12-28 (Q-19, F-5):** any rank may be laid on an opponent's matching `plats`, the 2, the 10 and the A included.
  - **Decided 2026-12-28 (Q-20, F-6):** after each card laid on an opponent, the player draws up to 3 in hand, never beyond; with 3 or more in hand they draw nothing; with `dragstapeln` empty they may still lay.
  - **Decided 2026-12-28 (Q-21, F-7):** the player with the lowest hand card **after** `förberedelserundan` starts.
  - **Decided 2026-12-28 (Q-22, F-8):** cards taken up from a `plats` count as `sedda kort`; bots may remember who took which card up.
  - **Decided 2026-12-28 (Q-23, F-10):** no undo. The first time in a game a player lays on an opponent, they confirm it; moves among their own cards can always be redone.
  - **Decided 2026-12-28 (Q-24), the bots:** levels 2 to 5 put their best three cards on their `platser`, lay only 3 to 9 on others, and take up extras laid on them except 2s and 10s; levels 4 and 5 never give anyone three cards on one `plats`. Level 1 is sloppy: it skips arranging about a quarter of the time, misses half its chances to lay, may lay away good cards, and never takes anything up. A bot lays at most 1 card on the human per game on levels 1 to 3, and at most 2 on levels 4 and 5.

### E-4 Bots

One bot with capabilities switched on in layers. Every level reads only its `PlayerView` (ADR 0002): a level is stronger because it reasons better, never because it sees more.

- **S-012** The player picks 1–3 opponents and a difficulty level from 1 to 5 (GH #8). `done` — sprint 4.
  1. **Nybörjare**: greedy heuristic, deliberately sloppy roughly a quarter of the time; `chansar` only when its hand is dead.
  2. **Van**: the same heuristic without the mistakes; saves `specialkort` for when they are needed.
  3. **Räknare**: remembers `sedda kort` to judge whether a `chansa` is worth the risk; reads opponents' `öppna bordskort` before playing.
  4. **Taktiker**: computes expected value for `chansa`; builds towards `fyra lika`; avoids feeding opponents.
  5. **Hajen**: full probability model over unseen cards; plans the endgame around the forbidden last moves.

  - [x] One bot implementation with capabilities enabled per level, not five implementations
  - [x] All five levels take a `PlayerView` and nothing else
  - [x] Levels 3 to 5 remember `sedda kort`, including cards that were revealed and then taken back into a hand
  - [x] Level 1 makes visible mistakes; level 2 makes none
  - [ ] Each level's decisions are covered by tests built from hand-written `PlayerView` fixtures — Does not hold: level 5 plays exactly like level 4 (B-009).
  - [x] A start screen selects 1 to 3 bots, defaulting to 2, and a difficulty level
  - [x] The rules engine carries no hard-coded player count
- **S-018** Online multiplayer. `later`

### E-5 The game experience

What makes the game pleasant to play rather than merely correct.

- **S-013** The player can follow a bot's turn: pacing and a status line (GH #9). `done` — sprint 4.
  - [x] Ordinary plays resolve in roughly 600 ms, dramatic events in roughly 1.4 s
  - [ ] Revealed cards hold at full size long enough to be read before the outcome plays out — Not checked: needs a browser.
  - [x] A status line describes the latest move in one replaced line, not a scrolling log
  - [x] A skip button reduces all delays to near zero and persists for the session
  - [x] The rules engine is unaffected by pacing: delays live in the UI layer only
- **S-014** The player can resume an interrupted game after a reload (GH #10). `done` — sprint 4.
  - [x] Game state is serialisable and written to `localStorage` after every move
  - [x] The bots' memory of `sedda kort` is saved and restored with it, so levels 3 to 5 do not resume with amnesia
  - [x] Reopening the page offers to continue the game in progress, or start a new one
  - [ ] Finishing a game clears the saved state — Does not hold: the start screen keeps offering to continue a finished game until the page is reloaded (B-010).
  - [ ] A saved game can be exported as JSON and turned into a test fixture — Does not hold: no export exists. Deferred by the product owner to S-023.
- **S-015** The player can play in English (GH #11). `done` — sprint 4.
  - [ ] Every user-facing string has a Swedish and an English translation — Does not hold: the page title and description are Swedish only (B-011).
  - [ ] English wording matches the rules page: `Gamble`, `the pile`, `draw pile`, `Skitgubbe` — Does not hold: "stand over" and "face-down card" differ from the rules page (B-012).
  - [x] A language toggle switches between them
  - [x] Swedish is the default regardless of browser locale, as on the rules page
  - [x] No string is hard-coded in a component
- **S-017** Sound. `later`
- **S-020** Score across several games. `later`
- **S-024** The player's hand is shown sorted in game order, 3 to A, then 2 and 10, with equal ranks together. Requested and added to sprint 6 by the product owner on 2026-12-29. `done` — sprint 6.

### E-6 Way of working

How the work itself is organised.

- **S-021** Everything built so far and everything planned is in `BACKLOG.md`, with the GitHub issues kept as history. `done` — sprint 6.
- **S-022** The product owner knows which v1 acceptance criteria actually hold. `proposed` — sprint 6.

## Sprints

### Sprint 7 — `approved` (2026-12-29)

**Goal:** the game plays by its rules in every corner, and the bots are what their levels promise.

| ID | Story | Epic | Role | Status |
|---|---|---|---|---|
| B-016 | The dead end where every remaining player can only stand over: shared `skitgubbe` (Q-27), in the engine, the end screen and the rules text | E-3 | game-designer, backend, frontend | `todo` |
| B-017 | A rank that would finish the player may not even be laid in part (`2 2` cannot lay one 2) | E-3 | backend | `done` — branch `backend/B-017.1-partial-lay` |
| B-009 | Level 5 plays exactly like level 4 | E-4 | game-designer, backend | `todo` |
| B-013 | Level 3 loses more often than level 2 | E-4 | game-designer, backend | `todo` |
| B-010 | The start screen offers to continue a finished game | E-5 | frontend | `todo` |
| B-021 | A reload forgets a lifted Klar | E-5 | frontend | `todo` |
| B-007 | CI runs only on `master` and pull requests, not on task branches | E-2 | techlead | `done` — branch `techlead/B-007-ci-branches`; accepted by the product owner on 2026-12-29 as an exception to tests-first, because a CI setting has no test to write first; the check, that a task-branch push runs `game-tests`, passed |

For B-009 and B-013, `game-designer` first proposes how the levels should differ, with simulations, and the product owner approves that before the bots change.

**Dependency check:**

| Dependency | State | Unblocks |
|---|---|---|
| The game builds and its tests run | verified 2026-12-29: 477 tests pass | all |
| Builds and previews on Cloudflare | verified 2026-12-29: every push in sprint 6 built | all |
| Q-27 answered | decided 2026-12-29: shared `skitgubbe` | B-016 |
| A browser for `qa` (O-005) | deferred by the product owner 2026-12-29; look-and-feel checks rest on the product owner's phone | — |

**Code review:**

- **Sprint start**, branch `techlead/sprint-7-start`. The approval, Q-27, the O-005 deferral. `guard`: BLOCK on a wording that described the machine, reworded; then PASS. Verdict: merge.


- **B-017.1**, branch `backend/B-017.1-partial-lay`. `legalPlays` and `legalMovesForView` now cap a rank at one less than held when laying all would finish the player on an A, a 2, a 10 or `fyra lika`, instead of dropping the rank. Tests first (`bb7cfda`, 12 tests from state and view, 7 failing for the bug); implementation (`570106b`) changes no test. The thirty games and the B-005 deals pass unchanged. Suite 489; build passes. `guard`: PASS. Verdict: merge.

**Statistics:** —

**Review:** —

### Sprint 6 — `done` (2026-12-24 to 2026-12-29)

**Goal:** the product owner sees all past and planned work in one place and knows which of the v1 acceptance criteria actually hold, and the player gets `förberedelserundan` before the first move.

| ID | Story | Epic | Role | Status |
|---|---|---|---|---|
| S-021 | The backlog is in `BACKLOG.md` | E-6 | techlead | `done` — requested directly by the product owner on 2026-09-27, before sprint 6 was proposed; merged 2026-09-28 from branch `techlead/S-021-backlog-and-way-of-working` |
| S-022 | Verify every v1 acceptance criterion against code, tests and the live site; tick what holds, file a bug for what does not | E-6 | qa | `done` — 51 hold, 9 do not, 8 not checked; `docs/qa/S-022.md`. After the product owner's decision Q-14, S-008's criterion 3 holds under corrected wording, so 52 hold and 8 do not |
| S-016 | `Förberedelserundan`: the player arranges their cards, and may place cards on the opponents', before the first move | E-3 | several | `done` |
| B-005 | Bots can livelock the game when only bots are left | E-4 | backend | `done` — added with the product owner's approval 2026-12-24; branch `backend/B-005.1-livelock` |
| B-006 | A player can finish on `fyra lika` with their last `dolt bordskort` | E-3 | backend | `done` — added with the product owner's approval 2026-12-24; branch `backend/B-006.1-fyra-lika-dolt` |
| B-020 | The bots play a hidden game behind the start screen and save it | E-5 | frontend | `done` — added with the product owner's approval 2026-12-29; branch `frontend/B-020.1-bots-on-start-screen` |
| S-024 | The hand is shown sorted in game order | E-5 | frontend | `done` — added by the product owner 2026-12-29; code merged from branch `frontend/S-024.1-sorted-hand`, its backlog record committed straight to master by mistake (see the code review) |

**Tasks:**

| ID | Task | Status |
|---|---|---|
| S-021.1 | Reconstruct epics, stories, sprints 1–5, bugs and operator tasks from the GitHub issues and git history | `done` |
| S-021.2 | Tasks for sprint 6 and the commit-ID rule | `done` |
| S-021.3 | Hard rules in `CLAUDE.md` and the seven role definitions in `.claude/agents/` | `done` |
| S-021.4 | `BACKLOG.md` replaces GitHub issues in `CLAUDE.md` and `docs/agents/` (Q-2) | `done` |
| S-022.1 | Verify S-005, scaffold and deploy (GH #1). Known lead: CI runs on pushes to `master` and on pull requests only, not on every push as GH #1 asks | `done` |
| S-022.2 | Verify S-006, the deal and the table (GH #2) | `done` |
| S-022.3 | Verify S-007, taking a turn (GH #3) | `done` |
| S-022.4 | Verify S-008, `chansa` (GH #4) | `done` |
| S-022.5 | Verify S-009, `specialkort` and `fyra lika` (GH #5) | `done` |
| S-022.6 | Verify S-010, `öppna` and `dolda bordskort` (GH #6) | `done` |
| S-022.7 | Verify S-011, the end of the game (GH #7) | `done` |
| S-022.8 | Verify S-012, the bot difficulty ladder (GH #8) | `done` |
| S-022.9 | Verify S-013, pacing and the status line (GH #9) | `done` |
| S-022.10 | Verify S-014, resuming a game (GH #10) | `done` |
| S-022.11 | Verify S-015, English and the language toggle (GH #11) | `done` |
| S-016.0 | Design note: how each bot level arranges its cards and lays cards on opponents in `förberedelserundan`; simulation of how `förberedelserundan` changes the game; a playtest plan | `done` — game-designer |
| S-016.1 | The rules text in `functions/ask.js` and `index.html`, Swedish and English, and `CONTEXT.md`: the same-rank rule (Q-8), several cards on one `plats` (Q-9), the decisions Q-15 to Q-23, and what happens after a successful `chansa` (Q-14). The product owner sees the exact wording before it is merged. Q-15, Q-22 and Q-23 are app procedure and stay out of the rules text | `done` — techlead; wording approved by the product owner on the branch preview, 2026-12-29 |
| S-016.2 | Clickable prototype of `förberedelserundan`, for the product owner's approval | `done` — ux; approved 2026-12-29 (Q-32) |
| S-016.3 | How several cards on one `plats` look | `done` — game-artist; chosen by the techlead, delegated by the product owner (Q-32) |
| S-016.4 | `Förberedelserundan` in the engine, test first | `done` — backend; branch `backend/S-016.4-forberedelse`; the round stays off in the game until S-016.6 |
| S-016.5 | How the bots play `förberedelserundan`, per level, test first | `done` — backend; branch `backend/S-016.5-bot-forberedelse` |
| S-016.6 | The UI, from the approved prototype and art | `done` — frontend; branch `frontend/S-016.6-forberedelse`; tried and approved by the product owner on the branch preview, 2026-12-29 |
| S-016.7 | Acceptance, exploratory and regression testing | `done` — qa, without a browser (O-005): of 53 criteria, 44 hold, 7 more hold in code and tests but their look needs a browser, C-8 does not hold in part (B-022), A-5 not checked; 3,420 scripted rounds with the real bots all ended with no rule broken; `docs/qa/S-016.7.md`. The product owner played the round on the branch preview, which is the human check |
| S-016.8 | Q-29 in the rules text, `functions/ask.js` and `index.html`, Swedish and English | `done` — techlead; wording approved by the product owner on the branch preview, 2026-12-29 |
| S-016.9 | Q-29 in the engine: a lay on your own `plats` draws up to 3 | `done` — backend; branch `backend/S-016.9-own-lay-draws` |
| S-016.10 | Q-30 in the engine: every player acts freely during `förberedelserundan`, not one at a time | `done` — backend; branch `backend/S-016.10-simultaneous` |
| S-016.11 | Q-31 in the rules text | `done` — techlead; wording approved by the product owner 2026-12-29, including that a card put on an empty `plats` refills the hand to 3 |
| S-016.12 | Q-31 in the engine: take up the last card, any card on an empty own `plats` (refilling to 3), no Klar with an empty `plats` | `done` — backend; branch `backend/S-016.12-empty-plats` |
| B-005.1 | A regression test that reproduces the livelock, then the fix in the bots | `done` — backend |
| B-006.1 | A test for finishing on `fyra lika` with the last `dolt bordskort`, then the fix in the engine | `done` — backend |
| S-024.1 | Tests for the display order, then a pure `sortHandForDisplay` used where the hand is drawn | `done` — frontend |

Each S-022 task ticks the criteria that hold, with the test or file that proves it, and files a bug for each one that does not. A criterion that can only be checked by hand on a phone is marked so, for the product owner to check.

**Dependency check:**

| Dependency | State | Unblocks |
|---|---|---|
| The game builds and its tests run | verified 2026-12-24 | S-022 |
| The game's test suite | verified 2026-12-24: 58 tests, all pass | S-022 |
| game.skitgubbe.nu and skitgubbe.nu reachable | verified 2026-12-24: both return 200 | S-022 |
| The GitHub issues, read-only | verified 2026-09-27: public API, no token needed | S-021 |
| Branch previews and production builds on Cloudflare, for both projects | failed 2026-12-28 (O-006); verified working again 2026-12-29: the branch `techlead/O-006-cloudflare-access` built on both projects, with previews at `techlead-o-006-cloudflare-ac.skitgubbe-game.pages.dev` and `techlead-o-006-cloudflare-ac.skitgubbe.pages.dev`. The alias is the branch name lower-cased, non-alphanumerics as `-`, cut to 28 characters | S-016.2, S-016.3, S-016.7, and every deploy |
| The rules text may change | approved by the product owner 2026-09-27 (Q-11) | S-016.1 |
| House rules for `förberedelserundan` | decided 2026-09-27 (Q-8 to Q-10) and 2026-12-27/28 (Q-15 to Q-24) | S-016.1 to S-016.6 |
| Write access to GitHub issues | not available (O-003 deferred); not needed, the issues stay closed as history | — |
| The Cloudflare dashboard | not reachable by agents, by design; S-022 checks the build result from outside only | — |
| A browser `qa` can drive (Playwright) | not available, checked 2026-12-24; getting it may need an operator task (O-005) | S-022 in the browser; without it, S-022 checks code and tests only and marks browser criteria "not checked" |

**Code review:**

- **S-021.1 to S-021.4**, branch `techlead/S-021-backlog-and-way-of-working`. Documentation only: `BACKLOG.md`, `CLAUDE.md`, `README.md`, `docs/agents/`, `.claude/agents/`. No code or tests changed; the suite still passes (58 tests).
  - Checked: every story in the backlog against its GitHub issue and every sprint against git history; every decision against the product owner's own words; that no file describes the machines or names a person; that `index.html` and `functions/ask.js` are untouched.
  - `guard`, first pass: BLOCK. Details of the machine in the dependency check and operator tasks; a restated rules-text-precedence rule the product owner had left out; inconsistent S-016 status; a commit without an ID not recorded. All fixed before the second pass.
  - `guard`, second pass: PASS on all ten hard rules.
  - `guard`, third pass, on the squashed commit: PASS on all ten hard rules.
  - History: the work was first done on three branches, `backlog/S-021-backlog-from-history`, `techlead/S-021.3-hard-rules-and-roles` and `techlead/S-021.4-backlog-replaces-issues`. At the product owner's request they were squashed into one commit on the branch above, so that the wording `guard` blocked never reaches `master`'s history, and then deleted. The old branches were public on GitHub until then.
  - At the product owner's request (2026-09-28), every commit in the repository was rewritten to the product owner's anonymous GitHub address and account name, and every commit hash in this file was updated to the rewritten history.
  - Verdict: ready to merge.

- **S-022**, branch `qa/S-022-verify-v1`. Documentation only: `docs/qa/S-022.md`. Checked: the verdicts against the code for the three most serious findings (B-006 in `vändDoltBordskort`, B-009 `plansEndgame` never read, B-005 reproduced at 75 of 1,000 games); that "not checked" is never reported as passing; that the report says nothing about the environment beyond the missing browser. `guard`: PASS. Verdict: merge.
- **S-016.0**, branch `game-designer/S-016.0-forberedelse`. A design note and a simulation script outside `game/src`, not part of the build or the suite. Checked: the script gives bots only a `PlayerView` and a view of what is public at the table; renaming changed no output on the same seeds; the decisions table matches the product owner's answers. `guard`: first pass BLOCK on terms (hard rule 9), fixed; second pass BLOCK only pending confirmation that Q-22 to Q-24 are the product owner's own decisions, which the techlead confirmed: the product owner answered them in their own chat on 2026-12-28. Verdict: merge.
- **S-022, backlog**, branch `techlead/S-022-results-and-decisions`. `guard`: BLOCK on a stray S-021 commit (dropped; the worktree path is excluded locally instead), on terms (fixed), and on the confirmation above. The ticks cite `docs/qa/S-022.md`, so that branch is merged first.
- **B-006.1**, branch `backend/B-006.1-fyra-lika-dolt`. Tests first (`43acc63`), approved by the techlead after confirming that the two new failing tests fail only because of the bug; three more guard the fix against overreach. Fix (`04f75a2`): `vändDoltBordskort` now also refuses a last card that completes `fyra lika`, with the same `makesFyraLika` check as the hand path. Test file unchanged by the fix. `guard` flagged "the pile" in test names (hard rule 9); the techlead renamed three test names to `högen` in a separate, listed commit with no assertion changes. Suite: 63 tests pass. Note: comments in `moves.ts` and `bot.ts` and one bot test name still say "the pile"; filed as B-018. Verdict: merge.

- **B-005.1**, branch `backend/B-005.1-livelock`. Tests first (`ff28d3e`): 22 seeded bots-only games that stalled, with a 1,500-move cap and every card accounted for, plus `PlayerView` fixtures for the cycle-breaking rule and three controls. Approved by the techlead after confirming that exactly the 24 new tests failed and the thirty games passed unchanged (`playOut` gained an optional cap whose default keeps every existing call identical). Fix (`ce4cb26`), 32 lines in `bot.ts`: once `dragstapeln` is empty and the ranks in `sedda kort` repeat over at least 16 cards, a bot lays every card of a randomly chosen playable rank. It never declines a legal play and reads only `sedda kort` and `dragstapelnCount`, both `PlayerView` fields, so ADR 0002 holds. Test files unchanged by the fix. Suite: 85 tests pass. Found on the way: B-016 and B-017, filed separately. Verdict: merge.

- **O-006**, branch `techlead/O-006-cloudflare-access`. Backlog only: why Cloudflare stopped building, and that it builds again. Checked: the branch's push produced successful Cloudflare checks on both projects and working previews, which is the evidence for striking O-006 through. `guard`: PASS (two commits, both `O-006:`). Verdict: merge; the merge is also the first production build since September.

- **S-016.1**, branch `techlead/S-016.1-rules-text`. The rules text in `functions/ask.js`, `index.html` (Swedish and English) and `CONTEXT.md` (`plats` defined; `chansa` corrected). Checked: each sentence against Q-8, Q-9, Q-14, Q-16 to Q-21; the Swedish and English page texts against each other and against `ask.js`; that the page's inline script still parses. `guard`: three passes. It blocked on missing product-owner approval of the wording, on `place` in CONTEXT.md, on the dropped "en gång per tur", on disagreements between the page and `ask.js`, and finally on the missing single-card condition for swapping (Q-17). All fixed. The product owner approved the wording, Swedish and English, after viewing the branch preview, on 2026-12-29. Not in the text by design: Q-15, Q-22 and Q-23, which are app procedure. Verdict: merge.

- **S-016 (Q-26)**, branch `techlead/S-016-q26-klar`. Backlog only: the product owner's Klar rule, and the techlead's termination guarantee kept apart from it. `guard`: BLOCK on the guarantee reading as a product-owner decision, fixed; then PASS. Verdict: merge.

- **S-024.1**, branch `frontend/S-024.1-sorted-hand`. Tests first (`3b3ec2e`): 15 tests for the rank order with 2 and 10 last, same-rank grouping, the suit order ♠ ♥ ♣ ♦, stability, no mutation, and that `GameTable` draws the hand in that order with selection still by card id; approved after confirming that exactly 12 of the 15 failed; the other 3 (no mutation, empty and single-card hands, the engine's hand left alone) already held with the stub, as intended. Implementation (`e32ac7d`), 9 lines: display only, the engine's hand untouched. Test files unchanged since approval. Suite 105 and build pass. `guard`: PASS after seeing the per-commit evidence. Verdict: merge.
  - Breach of hard rule 4: the backlog record `f6c9b35` was committed and pushed directly to master by a script that did not stop when checking out the branch failed; `guard` reviewed it after the fact (content PASS), and the script now has to stop on any failed checkout.

- **S-016.4**, branch `backend/S-016.4-forberedelse`. The engine side of `förberedelserundan`: `platsOfÖppna`/`platsOfDolda` alongside the flat lists (so the UI and play rules are unchanged), a phase, a separate move and event vocabulary, the Klar rule (Q-26), the refill (Q-28), the caps above, a `PlayerView` with public `platser` and the round's record, and migration of v1 saves. Off by default until S-016.6.
  - Tests first (`03c61f1`), approved after confirming that 74 failed for the right reasons and every existing test passed; existing test setups changed by fields only. Listed test changes since: take up the top card only (`d7abcb5`, at the techlead's request, to match the approved rules text); Q-28 refill tests (`2bda01b`, additions only); a 120 s timeout on the termination test (`fc74038`; about 22 s spent on its own per-step checks, the engine itself about 0.4 s). The implementation (`83aae14`) changes no approved test.
  - `storage.test.ts` came in the implementation commit, not before it. The techlead asked for it, and reviewed it after the fact: five tests with an in-memory `localStorage`, covering v1 migration, a round-trip during the round, and three null cases. Approved; recorded as a departure from tests-first.
  - Also accepted: `loadGame` now ignores a saved `level` outside 1–5.
  - `guard`: PASS on rules 6–10 (no hidden card reaches a view; no DOM in the engine; the thirty games untouched; Swedish terms). BLOCK on recording, fixed here: both caps written as techlead guarantees, Q-28 recorded, and the `storage.test.ts` approval above.
  - Suite: 178 tests on the branch before master was merged in, 193 after (with S-024's tests), about 24 s; build passes. Verdict: merge.

- **S-016.5**, branch `backend/S-016.5-bot-forberedelse`. `decideFörberedelseMove` for levels 1–5 per Q-24: take up extras (not 2s or 10s), swap the strongest hand card onto the weakest single-card `plats`, lay only 3–9 (level 1 anything, missing half its chances), levels 4–5 never make three on one `plats`, Klar when nothing useful is left. Caps: 1 or 2 cards on the human (Q-24); 3 on other bots (techlead guarantee, not Q-24). Level 1's choice to skip arranging holds within a turn; if its Klar is lifted later it may choose again. Public addition: `OpponentView.isBot`, since everyone at the table knows who is a person. Tests first (`fa8a088`, 33 tests), approved after confirming 29 failed only because of the stub; the same commit gives two existing `bot.test.ts` fixtures the new `isBot` field, with no assertion changed; implementation (`27299b3`) changes no test. The seeded whole-round test shows no bot ever reaching the engine's 20-action cap. Suite 226 tests; build passes. Left out and filed as S-025: levels 2–3 playing a rank's `öppna bordskort` together during play.

- **S-016.8**, branch `techlead/S-016.8-rules-own-lay`. Q-29 in rule 1 of the rules page (Swedish and English) and in `functions/ask.js`. The product owner approved the wording on the branch preview on 2026-12-29. Also records Q-30 and S-016.10. The page's inline script still parses.

- **S-016.9**, branch `backend/S-016.9-own-lay-draws`. Q-29 in the engine: a lay on your own `plats` draws up to 3 and emits `lade-på` with `to` equal to the player; it is still not recorded in `lays`, does not use up the cap and lifts nobody's Klar. Tests first (`9c503f1`): three tests changed because of Q-29, each listed in the commit, and new tests for the draw; approved after confirming that 9 failed for the right reason. Implementation (`f382d8f`), `forberedelse.ts` only, changes no test. Taking the laid card up again keeps the drawn cards, as at a real table; bounded, because with 3 or more in hand a lay draws nothing. Suite 235; build passes. Verdict: merge.

- **S-016.11**, branch `techlead/S-016.11-rules-empty-plats`. Q-31 in rules 1 and 3 of the rules page (Swedish and English) and in `functions/ask.js`: a `plats` may be emptied during `förberedelserundan`, any card may go on an empty own `plats` and refills the hand to 3, and every `plats` must hold a card at Klar. The product owner approved the wording, which the techlead showed with the preview link, on 2026-12-29. The page's inline script still parses.

- **S-016.12**, branch `backend/S-016.12-empty-plats`. Q-31 in the engine: the last card of a `plats` may be taken up; any hand card goes on an empty own `plats` and refills to 3; Klar is not offered while a `plats` is empty; nobody can lay on an empty `plats`. Techlead guarantees, recorded above: the forced Klar fills a bot's empty `platser`, and no lay may leave fewer hand cards than empty `platser`. Tests first (`4cdf5fa`): the test changes listed in its commit, all because of Q-31, including the termination test's invariant (no empty `plats` while its owner is Klar or in play) and a check that the run really empties `platser`; approved after confirming that 19 failed only because the feature was missing. Implementation (`1b84d36`), `forberedelse.ts` and `viewMoves.ts` only, changes no test. Suite 255; build passes. For `frontend`: a lay refused by the guarantee is simply not offered, so the UI must explain it from the hand, the empty `platser` and `dragstapelnCount`. Verdict: merge.

- **S-016.2**, branch `ux/S-016.2-forberedelse`. A self-contained prototype in `game/public/design/S-016.2/` with sample data and no external calls, plus `criteria.md` mapping every criterion to a decision. Revised for Q-26, Q-28 to Q-31. A blank page in browsers came from a top-level `const top` clashing with `window.top`; the techlead fixed it (`3bcb4b6`) and the prototype now declares no browser-global names. `guard`: PASS on each revision. Approved by the product owner (Q-32). Verdict: merge.
- **S-016.3**, branch `game-artist/S-016.3-platser`. Art as code in `game/src/ui/art/` (CSS, one self-made SVG, `LICENSES.md`) and a preview page. Not yet wired into the UI; that is S-016.6. `guard`: PASS. Chosen by the techlead under Q-32. Verdict: merge.

- **S-016.10**, branch `backend/S-016.10-simultaneous`. Q-30 in the engine: any player who is not Klar may act at any time; `applyFörberedelseMove(state, player, move)` names the actor; Klar passes no turn and the round ends on whichever Klar makes everyone Klar; the per-bot action cap counts since that bot's own Klar (`actionsSinceKlar`); `isMyTurn` means "not Klar" during the round; `restoreGame` migrates turn-based saves. Tests first (`90e08ac`), with every changed test listed in the commit, including the simulations now picking a seeded actor among those not Klar, and a one-line change to `storage.test.ts` approved explicitly; approved after confirming 24 failed for the right reasons. Implementation (`b2ca966`) changes no test. Interleaving made no bot reach the action cap or the lay cap. Suite 270; build passes. Verdict: merge.

- **S-016.6**, branch `frontend/S-016.6-forberedelse`. `förberedelserundan` in the game, from the approved prototype and the S-016.3 art: `ForberedelseTable`, `PlatsView`, `OpponentPanel`, `HandCount`, the `useForberedelse` controller with one bot timer and the prototype's pacing and clash rules, every text in Swedish and English, new games starting in the round, and B-019 fixed in play too. Bots decide only from their own `PlayerView`. Tests first (`f3d0975`, 194 tests), approved after confirming 188 failed for the right reasons. Listed test changes since: the fixtures' `actionsSinceKlar` (`dca2307`), and in `5e6b41c` the eight calls to S-016.10's new signature, the pacing expectation where the 1.2 s gap meets the 3.5 s start (with the clock advance that reaches it), and a 30 s timeout. Suite 464; build passes. `guard`: PASS. The product owner played it on the branch preview and wrote "Det var bra!" on 2026-12-29. Verdict: merge.

- **S-016.7**, branch `qa/S-016.7-forberedelse`. `docs/qa/S-016.7.md` only. Checked that nothing describes the environment beyond the missing browser, that "not checked" is never counted as holding, and that the product owner's "Det var bra!" is recorded as their own check. `guard`: PASS. Verdict: merge.
- **B-020.1**, branch `frontend/B-020.1-bots-on-start-screen`. The bots, in `förberedelserundan` and in play, act and the game is saved only while the game table shows; the play-phase flaw had existed since v1. Tests first (`788d18d`): 13 tests through two seams, `startPrepBots` and `scheduleBotTurn`, which the hooks now call; approved after confirming that 6 failed because of the bug. Fix (`1f74b05`), four UI files, no test changed. The wiring of the hooks themselves has no test without a DOM harness, so a browser check remains. Suite 477; build passes. `guard`: PASS. Verdict: merge.

- **Sprint close**, branch `techlead/sprint-6-close`. The statistics, the review and the sprint 7 proposal below. `guard`: BLOCK on Q-27 counted as answered and on an overstated list of rules text, both fixed; then PASS. Verdict: merge.

**Statistics:** from this project's own session logs, from 2026-12-24, reading only timestamps, token counts, agent types and the task ID at the start of each agent's prompt. Active time is the sum of gaps between events of at most 5 minutes; the product owner's time is not measured.

| Role | Agents | Active time | Input | Cache read | Cache write | Output |
|---|---|---|---|---|---|---|
| techlead | 1 | 155 min | 1,472 | 258,390,619 | 6,330,044 | 446,905 |
| backend | 7 | 70 min | 1,052 | 48,331,693 | 1,746,016 | 776,230 |
| frontend | 3 | 42 min | 698 | 61,142,147 | 1,148,792 | 690,865 |
| game-designer | 1 | 35 min | 374 | 22,403,556 | 880,638 | 407,153 |
| ux | 1 | 26 min | 408 | 27,579,071 | 1,179,903 | 378,908 |
| guard | 22 | 19 min | 650 | 8,961,429 | 2,305,962 | 239,838 |
| qa | 2 | 17 min | 282 | 13,700,473 | 616,774 | 217,025 |
| game-artist | 1 | 5 min | 98 | 2,428,149 | 123,986 | 68,935 |

Known gaps: S-021's work in September is not included; a resumed agent counts once; the active-time rule undercounts long silent steps such as simulations, and counts the techlead's waiting between messages as idle.

**Review:**
- **Goal met.** The product owner sees all past and planned work in `BACKLOG.md`; every v1 criterion was checked (S-022); and `förberedelserundan` is live on game.skitgubbe.nu, played against the real bots, simultaneous, at a calm pace.
- **Delivered:** S-021, S-022, S-016 (.0–.12), S-024 (sorted hand), B-005 (bot livelock), B-006 (finishing on `fyra lika`), B-019 (bots' rows), B-020 (bots behind the start screen), O-006, and the rules text on skitgubbe.nu for Q-8, Q-9, Q-14, Q-16 to Q-21, Q-29 and Q-31.
- **What review caught:** `guard` blocked machine details and a rule the product owner had left out in the backlog; English synonyms for domain terms; rules page and AI text disagreeing; the dropped "en gång per tur"; product-owner attributions for techlead choices; a commit that reached `master` without a branch (recorded as a breach of hard rule 4). Test approval caught tests that could pass for the wrong reason.
- **What reality caught:** Cloudflare had stopped building because its GitHub app lost access to the repository (O-006); a prototype that was blank in every browser because of a global name clash; bots playing behind the start screen (B-020), found only by `qa` reading the merged code; the product owner's own play changing three rules (Q-29, Q-30, Q-31). No agent had a browser (O-005), so every look-and-feel check rested on the product owner's phone.
- **Decisions along the way:** Q-13 to Q-32 except Q-27, which is still open; all recorded under S-016 or with their items.

### Sprint 5 — `done` (2026-09-27)

**Goal:** a push to `master` deploys the game, and the game has its own domain.

| ID | Story | Epic | Role | Status |
|---|---|---|---|---|
| O-001 | Recreate the `skitgubbe-game` Pages project Git-connected, root directory `game` | E-2 | operator | `done` |
| O-002 | Custom domain game.skitgubbe.nu | E-2 | operator | `done` |
| S-005b | Links between the rules page and the game; docs and setup script name the new domain | E-2 | techlead | `done` — `16db540`, `e8ce769` |
| B-003 | The rules page's Play link pointed to a domain that does not exist | E-1 | techlead | `done` — `16db540` |

**Dependency check:** not written; reconstructed sprint.

**Code review:** not recorded. Two one-line-per-occurrence changes, each confirmed by a grep that no reference to the old domain remains.

**Statistics:** not recorded.

**Review:**
- Goal met. game.skitgubbe.nu serves the game; the rules page's Play link points to it, and the game's start screen links back.
- The product owner chose game.skitgubbe.nu over the planned spel.skitgubbe.nu.
- What reality caught: a Pages project created by direct upload cannot be converted to a Git-connected one; it had to be deleted and recreated.

### Sprint 4 — `done` (2026-09-05, reconstructed)

**Goal:** the game is worth playing again: real opponents, readable pacing, and it survives a reload.

| ID | Story | Epic | Status |
|---|---|---|---|
| S-012 | Bot difficulty ladder, levels 1–5 (GH #8) | E-4 | `done` — `6e1f545` |
| S-013 | Turn pacing and the status line (GH #9) | E-5 | `done` — `6e1f545` |
| S-014 | Resume an interrupted game (GH #10) | E-5 | `done` — `6e1f545` |
| S-015 | English translation and language toggle (GH #11) | E-5 | `done` — `6e1f545` |
| B-002 | The hand was clipped off both screen edges on a phone past about six cards | E-3 | `done` — `03609fa` |

**Code review:** not recorded. **Statistics:** not available. The work predates sprint statistics.

**Review:**
- Delivered in the same commit as sprints 2 and 3; the GitHub issues were closed the same day with "Delivered in 6e1f545". Their acceptance criteria were never ticked, which is why S-022 exists.
- What reality caught:
  - **The bots could livelock the game.** A bot that saves its `specialkort` can play down to a hand it may not finish on, take `högen`, and repeat forever. The fix is in the bot (`wouldStrandThePlayer` in `game/src/bots/bot.ts`), not the engine. Thirty full bot-vs-bot games in `game/src/engine/game.test.ts` guard against it and must be kept.
  - **B-002** was invisible to every test, because the tests covered rules and bot decisions. The overlap is now computed by a pure, tested function in `game/src/ui/handLayout.ts`.

### Sprint 3 — `done` (2026-09-05, reconstructed)

**Goal:** a full game can be played by the rules, from the first turn to a crowned `skitgubbe`.

| ID | Story | Epic | Status |
|---|---|---|---|
| S-007 | Take a turn: lay cards or take `högen` (GH #3) | E-3 | `done` — `6e1f545` |
| S-008 | `Chansa` (GH #4) | E-3 | `done` — `6e1f545` |
| S-009 | `Specialkort` and `fyra lika` (GH #5) | E-3 | `done` — `6e1f545` |
| S-010 | `Öppna` and `dolda bordskort` (GH #6) | E-3 | `done` — `6e1f545` |
| S-011 | Finish the game and crown a `skitgubbe` (GH #7) | E-3 | `done` — `6e1f545` |

**Code review:** not recorded. **Statistics:** not available.

**Review:** the engine implements the rules as written in the `RULES` constant at the top of `functions/ask.js`.

### Sprint 2 — `done` (2026-09-05, reconstructed)

**Goal:** the game has a foundation: its language and decisions written down, a package that builds and tests in CI, and a correctly dealt table.

| ID | Story | Epic | Status |
|---|---|---|---|
| B-001 | AI rule Q&A answered every question with a generic error | E-1 | `done` — `c31fd25` |
| S-004 | Domain glossary and ADRs 0001–0003 | E-2 | `done` — `52a4ea3` |
| S-005a | `game/` package, Vitest, CI (GH #1, first part) | E-2 | `done` — `6e1f545` |
| S-006 | Deal a game and see the table (GH #2) | E-3 | `done` — `6e1f545` |

**Code review:** not recorded. **Statistics:** not available.

**Review:**
- GH #1 was closed with its deployment still undone; it was finished as S-005b in sprint 5.
- What reality caught: **B-001** had been live for months. The Workers AI model was retired on 2026-05-30, and the error was swallowed into a generic message. The error is now logged. If AI answers break again, check whether the model has been retired before anything else.

### Sprint 1 — `done` (2026-03-30, reconstructed)

**Goal:** a rules reference that teaches a new player the game.

| ID | Story | Epic | Status |
|---|---|---|---|
| S-001 | The rules page (`d5c782b` → `803919a`) | E-1 | `done` |
| S-002 | AI rule Q&A via Workers AI (`51e021c` → `ac6d00d`) | E-1 | `done` |
| S-003 | Swedish and English, Swedish by default (`50c9082`, `ec5988f`) | E-1 | `done` |

**Code review:** not recorded. **Statistics:** not available.

**Review:** the page has real visitors. It is left as it is unless the product owner decides otherwise.

## Waiting on the operator

- ~~**O-001** Recreate the `skitgubbe-game` Pages project Git-connected, root directory `game`, build `npm run build`, output `dist`.~~ Done 2026-09-27. Unblocked S-005b.
- ~~**O-002** Custom domain game.skitgubbe.nu.~~ Done 2026-09-27. Unblocked S-005b.
- **O-003** A fine-grained GitHub token with issue access, so agents can write issues. Deferred by the product owner 2026-09-27. Unblocks nothing while the backlog lives in this file.
- **O-004** Isolate frontend builds from the agents. Proposed; see Q-5.
- ~~**O-006** Cloudflare stopped building the repository, for production and previews alike: from 2026-12-28 pushes got no Cloudflare check on GitHub, game.skitgubbe.nu kept serving the September build, and branches got no preview.~~ Cause found 2026-12-29: the Cloudflare GitHub app's repository access did not include this repository. The product owner added it on 2026-12-29, and the next push built on both projects with previews. Done 2026-12-29.
- **O-005** Whatever a headless browser for `qa` needs that agents cannot set up themselves. To be confirmed when Playwright is first tried. Deferred by the product owner 2026-12-29: it needs setup agents cannot do themselves; the product owner chose to wait.

## Open questions for the product owner

1. ~~**Q-1** Do the ground rules above apply to skitgubbe?~~ Answered 2026-09-27: yes, with two proposed hard rules left out: a rule against deploying with wrangler, and a rule that the rules text in `functions/ask.js` takes precedence over the code.
2. ~~**Q-2** Does `BACKLOG.md` replace GitHub issues?~~ Answered 2026-09-27: yes. `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md` now point here (S-021.4).
3. ~~**Q-3** Which roles, defined in `.claude/agents/`?~~ Answered 2026-09-27: seven roles.
   - `game-designer`: rules interpretation, bot behaviour per level, balance measured by bot-vs-bot simulation, game feel. Proposes; the product owner decides. Writes no game code except the simulation script.
   - `game-artist`: the look of the game: cards, card backs, table, `högen` and `dragstapeln`, icons, motion. Works in SVG and CSS, in the rules page's visual language. Only self-made or openly licensed assets.
   - `ux`: screens and interaction, as clickable prototypes the product owner approves.
   - `backend`: the rules engine and bots, `game/src/engine/` and `game/src/bots/`. Called `backend`, not `engine`, by the product owner's choice.
   - `frontend`: the React UI, `game/src/ui/`, built from approved prototypes and art.
   - `qa`: plays the game in a real browser on the branch preview, at phone and desktop size; acceptance, exploratory and regression testing; reports bugs with steps to reproduce. Owns S-022 and, later, S-019. Added 2026-09-27.
   - `guard`: read-only rule reviewer; no git, no shell.
4. **Q-4** Ask the project this way of working comes from to share its templates (the backlog skeleton, the guard definition, the statistics script), or write our own?
5. **Q-5** Should frontend builds be isolated from the agents (O-004)?
6. **Q-6** Sprint statistics would be public in this repository. Acceptable?
7. **Q-7** "Godkänner du sprint 6?"
8. ~~**Q-8** May any card be placed on an opponent's `öppet bordskort`, or only the same rank?~~ Answered 2026-09-27: **only the same rank.** Moved into S-016. The rules text does not say so yet; see Q-11.
9. ~~**Q-9** How are several cards on the same `öppet bordskort` played?~~ Answered 2026-09-27: they are all the same rank (Q-8), and the player may play one or all of them. Moved into S-016.
10. ~~**Q-10** Do bots place cards on the human player's `öppna bordskort` during `förberedelserundan`, and from which level?~~ Answered 2026-09-27: yes, on every level. Moved into S-016.
11. ~~**Q-11** The same-rank rule is not in the rules text in `functions/ask.js` or on the rules page. May it be added?~~ Answered 2026-09-27: yes. Moved into S-016 as S-016.1.
12. **Q-12** B-004: should the rules site serve only its own files? It needs the rules project in the Cloudflare dashboard to publish a folder instead of the repo root, and the rules page's files moved into it. It matters before the repository is made private.

13. ~~**Q-13** Do B-005 (livelock) and B-006 (finishing on `fyra lika`) join sprint 6?~~ Answered 2026-12-24: yes, both.
14. ~~**Q-14** After a successful `chansa`, does the player play again or does the turn pass?~~ Answered 2026-12-24: the turn passes, as the game does today; the rules text must say so clearly (S-016.1). S-008's criterion is corrected.
15. ~~**Q-15** to **Q-24**: the procedure of `förberedelserundan`, what a player may do with their `platser`, drawing, who starts, `sedda kort`, undo, and how the bots play `förberedelserundan`.~~ Answered 2026-12-27 and 2026-12-28. Moved into S-016.
25. ~~**Q-25** Must a saved game be exportable as JSON (S-014)?~~ Answered 2026-12-24: yes, but later: S-023.
26. ~~**Q-26** G-1: when the human answers after the bots' moves, may they lay cards on the bots, or only handle their own cards?~~ Answered 2026-12-29 with a different rule, which replaces "answer once" in Q-15: Klar holds only until someone touches your cards. Moved into S-016.
27. ~~**Q-27** B-016: what happens when every remaining player can only stand over?~~ Answered 2026-12-29: C, shared `skitgubbe`. When every remaining player has stood over a full round in a row with `högen` empty, the game ends and all of them are `skitgubbe` together. The techlead's wording of the trigger; the product owner approved the rules text, a third line under "Förbjudna sista drag" and the matching sentence in `functions/ask.js`, on 2026-12-29 (B-016.3).
28. ~~**Q-28** Does every player refill to 3 when `förberedelserundan` ends?~~ Answered 2026-12-29: yes. Moved into S-016.
29. ~~**Q-29** Does a lay on your own `plats` draw up to 3 at once, or only at the end of the round?~~ Answered 2026-12-29: at once. Moved into S-016.
30. ~~**Q-30** Do the bots act after the human's Klar, or at the same time?~~ Answered 2026-12-29: at the same time, at a calm and realistic pace. Moved into S-016.
31. ~~**Q-31** May the last card of a `plats` be taken up?~~ Answered 2026-12-29: yes, during `förberedelserundan`, but every `plats` must hold a card when the player presses Klar. Replaces Q-16. Moved into S-016.
32. ~~**Q-32** Is the prototype approved, and how are several cards on one `plats` drawn?~~ Answered 2026-12-29: approved; the drawing left to the techlead, who chose the S-016.3 art. Moved into S-016.

## Later

| ID | Story | Epic | Blocked by |
|---|---|---|---|
| S-017 | Sound | E-5 | Needs a decision on which moments deserve it |
| S-025 | Levels 2 and 3 play every `öppet bordskort` of a rank together during play, as the design note proposes for S-016.5; not part of Q-24, so not built | E-4 | Needs the product owner's decision |
| S-019 | End-to-end tests with Playwright, with delays skipped | E-2 | Waits until the UI stops moving; flaky tests are worse than none |
| S-023 | Export a saved game as JSON, to turn it into a test fixture (from S-014) | E-5 | Deferred by the product owner 2026-12-24 (Q-25) |
| S-020 | Score across several games | E-5 | Deliberately out of v1 |
| S-018 | Online multiplayer | E-4 | Deliberately out of v1; `PlayerView` is shaped so it becomes a transport problem |

## Bugs

| ID | Bug | Found | Status |
|---|---|---|---|
| B-019 | Opponents' `dolda bordskort` are drawn beside their `öppna bordskort`, not beneath them, and an opponent's hand is drawn as one face-down card with a count. Together it looks as if the bots hold many hidden cards. Belongs with S-016.6, where opponents' `platser` must show several cards anyway | The product owner, playing on a phone | `done` — fixed by S-016.6 |
| B-022 | A card drawn in `förberedelserundan` does not slide in from above as in the prototype; only the "Ny" tag fades in (criterion C-8) | S-016.7 | `open` |
| B-021 | After a reload, a lifted Klar is forgotten: no "Du är inte klar längre" banner or glow, and the button reads "Klar" instead of "Klar igen" | S-016.7 | `open` |
| B-020 | The bots play a hidden game behind the start screen: the round's bot runner starts whenever the state is in `förberedelserundan`, whatever screen shows, and every action is saved. A new visitor later sees "Fortsätt" for a game they never started; a saved game in the round goes on being played behind the start screen | S-016.7; confirmed by the techlead in the code | `done` — sprint 6 |
| B-018 | Comments in `moves.ts` and `bot.ts` and one bot test name say "the pile" where the domain term is `högen` (hard rule 9) | `guard`, sprint 6 | `open` |
| B-017 | A player whose only cards of a rank are forbidden finishers may not lay even one of them: with `2 2` and nothing else, laying one 2 would not finish the player, but `legalPlays` and `legalMovesForView` drop the whole rank | B-005.1 | `done` — sprint 7 |
| B-016 | Dead end: two players left, one holding only an A, the other only a 10, `högen` empty, no bordskort. Neither may finish, so both stand over forever. Reached by turning the last `dolt bordskort`, so a human can hit it too. Needs a rule from the product owner (Q-27) | B-005.1 | `open` |
| B-015 | The engine accepts six players, but 6 × 9 = 54 cards cannot be dealt from 52; the app offers at most four, so nothing breaks today | S-016.0 | `open` |
| B-014 | The test "is unavailable twice in one turn" (`engine.test.ts:206`) can never fail | S-022 | `open` |
| B-013 | Level 3 becomes `skitgubbe` more often than level 2 in simulation; likely its `chansa` rule of thumb | S-016.0 | `open` |
| B-012 | English UI says "stand over" and "face-down card"; the rules page says "skip your turn" and "hidden table cards" | S-022 | `open` |
| B-011 | The game's page title and description are Swedish only, even in English | S-022 | `open` |
| B-010 | After a game ends, the start screen still offers to continue it until the page is reloaded | S-022 | `open` |
| B-009 | Level 5 (Hajen) plays exactly like level 4: `plansEndgame` is never read | S-022, S-016.0 | `open` |
| B-008 | Why `chansa` is disabled is shown only as a tooltip, which phones never show | S-022 | `open` |
| B-007 | CI runs on pushes to `master` and on pull requests only, not on task branches | S-022 | `open` |
| B-006 | A player can finish on `fyra lika` by turning their last `dolt bordskort` (`moves.ts`, `vändDoltBordskort`) | S-022 | `done` — sprint 6 |
| B-005 | With only bots left, levels 2 to 5 livelock in 2 to 9 % of games: the last players repeat the same moves forever. The thirty bot-vs-bot games miss it | S-016.0; reproduced by the techlead | `done` — sprint 6 |
| B-004 | The rules site serves every file in the repository, for example `skitgubbe.nu/CONTEXT.md` and `skitgubbe.nu/game/package.json`, because its Pages project deploys the repo root with no build. Harmless while the repository is public; it would expose everything if the repository were made private | Sprint 6, while checking the domain | `open`, see Q-12 |
| B-003 | The rules page's Play link pointed to spel.skitgubbe.nu, which does not exist | Sprint 5, while updating the domain | `done` — `16db540` |
| B-002 | The hand was clipped off both screen edges on a phone past about six cards | In play, on a phone | `done` — `03609fa` |
| B-001 | AI rule Q&A answered every question with a generic error; the Workers AI model had been retired | In production | `done` — `c31fd25` |

## Done

- **Sprint 5** (2026-09-27): O-001, O-002, S-005b, B-003
- **Sprint 4** (2026-09-05): S-012, S-013, S-014, S-015, B-002
- **Sprint 3** (2026-09-05): S-007, S-008, S-009, S-010, S-011
- **Sprint 2** (2026-09-05): B-001, S-004, S-005a, S-006
- **Sprint 1** (2026-03-30): S-001, S-002, S-003
