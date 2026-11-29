# Invasion — game design and mechanics

Presentation: the **Command graphics pack v1** is integrated into both game
versions. Artwork, symbols, renderer hooks and analysis are documented in
[`graphics/README.md`](graphics/README.md). `/invasion-graphics` is the review
gallery. The pack changes presentation only; the mechanics below are unchanged.

The playable build is `site/invasion.html`, with optional shared presentation
assets under `site/invasion-assets/command-v1/`, served at
`staldex.com/invasion` and listed under Games on the homepage (old path `/lead-time` and short forms redirect there). There is no
build step, no Worker and no server state; the best score is kept in the player's browser.

This document is the source of truth for how the game works. When a number in the code
changes, change it here too.

## Premise

Earth confirms a hostile signal from 100 light-years away: an advanced fleet arrives in a
century. The player is the single Director of Planetary Preparedness. The score is how long
humanity lasts once the invasion begins. Winning is possible but hard (see Victory).

- Phone only, portrait, about 10 minutes a run at 1× (4.5 s per year; 2× and 4× available).
- The invasion is watched, not played, apart from three war council calls.
- The enemy stays a mystery: you only learn what it brought in the debrief.
- Serious tone, written as briefings, council minutes and dispatches; dry, never jokey.

## Run structure

| Stage | What happens |
|---|---|
| Detection, Year 0 | Briefing; enemy profile rolled in secret |
| The century, Years 1–100 | Real time with pause. Programs, projects, intel every decade, events |
| Vanguard, Year 90 | Their scouts skirmish in orbit: a second capability is revealed and each lane's result is shown |
| Arrival, Year 100 | Time stops: final purchases, mothball or reactivate with every tab open, one enemy capability confirmed, then the war council at Year 100 (reactivations, leftovers to a lane) |
| Invasion | Three waves in four lanes, with turning points, lane chatter and a war council call after each wave; a long war if any fleet survives |
| Debrief | Win grade or time survived, the war chart, lanes per wave, manpower spent, calls, intel vs reality |

## Screen (one screen, no scrolling)

- Top bar: Year and T-minus, Effort, Research, Population with change per year; pause and speed.
- Earth view (150px, switches per tab) with a side screen of 2–3 tiles.
- Meters as one row of chips (Stability, Industry, Knowledge, Resolve, Traitors); tap for drivers and what each feeds.
- Tabs: **Society · Economy · Projects · War Room**. Empire is gone: its projection, match-up and
  "rests on" moved to the War Room, the Effort ledger to Economy.
- Ticker at the bottom carries the log, plus the vanguard and spend-down warnings.
- **Tap any number** (side tiles, meter chips, project output, crew bars, lanes) for a sheet with the full calculation.

| Tab | Side screen | Content |
|---|---|---|
| Society | Manpower, Traitors, Growth | People programs (Welfare, Unity, Family, National Service, Basic Training, Internal Security) and Purge |
| Economy | Effort, Income, Research | Economy programs and the upkeep ledger |
| Projects | Selected project's readiness chain | Subtabs (tap the active one for branch scores). Cards: Level pips (Effort), Mk pips (Research), output as "+41 of 52" (actual vs fully crewed), crew bar (regulars, conscripts, unfilled), buttons showing the gain and crew change ("frees 0.13bn · conscripts out"), mothball / reactivate |
| War Room | Manning, Intel, their supply | Match-up per lane: your Year 100 readiness vs their likely range from intel, predicted result; battle estimate from 24 sampled enemies (fleet destroyed, Repel and Outlast chance, weakest lane and fixes); what readiness rests on; intel reports and readiness by type behind taps. No days |

## Currencies and meters

### Effort (base currency)

```
gross  = workforce × Industry × 0.011 × (0.7 + Stability/200) × Infrastructure × (0.9 if Dispersed Society)
net    = gross − upkeep of every built project
workforce = Population − crew in service
```

Starts at 30. Can go negative from events (debt). In debt you cannot buy anything with Effort;
income pays it down. If net income is negative and there is nothing left to pay with, projects
run underfunded (funding % = what can be paid ÷ upkeep) and lose that share of their strength.

### Research (secondary currency)

```
research/yr = (Knowledge × 0.035 + 0.5 × (size of Signal Analysis + size of Xenobiology Lab)) × Universities
```

Starts at 3. Never called "RP" in the UI. Can go negative from events (research debt), which
blocks tech improvements until cleared.

### Population

Starts at 8.0bn. Growth per year = Population × (0.4% × Stability/50 + 0.1% per Xenobiology size).
Family Policy adds +0.05% to the base rate. Population is the workforce, the crew pool, a
Resistance multiplier and the survivor count.

### Manpower

```
military-able = Population × (25% + Resolve/1000 + 3% per National Service)
trained       starts at 0.12bn; grows each year by military-able × 0.3% (+0.3% per Basic Training)
crew needed   = Σ project crew × (1 + 0.4 × (size − 1)) × Mk crew factor × Counter-AI factor
Mk crew factor: Mk I 1.00 · Mk II 0.65 · Mk III 0.40 · Mk IV 0.30
deployed      = trained first (regulars), then untrained military-able (conscripts)
crew strength = (regulars + 0.5 × conscripts) ÷ crew needed
reserves      = trained − regulars deployed
```

Crewed projects run at crew strength. Conscripts fight at half strength. Real-world check: 35–45%
of a population is typically fit for service, but only around 1% serves, so trained starts small.

**Mothballing:** any built project with crew or upkeep can be mothballed: 0 crew, upkeep −70%,
readiness 0, and experience or maturity fades (counted age falls 0.5 years each year, about −1%/yr).
Reactivating is immediate, except at Year 100, where a reactivated project starts the war at 50%.

### Meters (0–100)

| Meter | Start | Trend per year | Feeds |
|---|---|---|---|
| Stability | 60 | Moves 2% of the gap toward its settle point (50, +2 per Welfare); −0.5 extra if Resolve < 30 | Effort multiplier, population growth, Occupation length, Traitors readiness, Traitors trend |
| Industry | 45 | +0.10, +0.05 per Industrial Mobilisation | Effort, Siege and Orbital readiness |
| Knowledge | 25 | +0.15, +0.05 per Research Grants | Research, intel reliability, Bio and Swarm readiness, Traitors via the signal |
| Resolve | 55 | −0.35, +0.10 per Unity Campaign | Crew pool, Resistance length, Ground and Traitors readiness, Traitors trend |
| Traitors | 5 | see below | Enemy Traitors strength at the invasion |

Riots: Stability < 20 gives a 25% yearly chance of Industry −4 (blocked by Strategic Reserves).
Surrender movements: Resolve < 20 gives a 25% yearly chance of Stability −4.

### Traitors

Humans working for the enemy: believers and defectors, armed with code hidden in the signal.

```
trend/yr = +0.30 base
         + Knowledge × 0.005   (signal decoding; zero once Counter-AI Network is built)
         + (50 − Stability) × 0.02 + (50 − Resolve) × 0.01   (loyalty gap; negative when high)
         − Internal Security
```

Also moved by Research Grants (+2 each) and event choices. Log lines at 25, 50 and 75.
At the invasion: if the enemy brought Traitors, its strength gains Traitors × 0.8. If not, a
level above 20 still tests the Occupation phase at strength Traitors × 1.2.

## Programs (Economy and People tabs)

Each costs Effort: 10, then +5 more each time it is funded. Each gives a small effect now and a
permanent effect every year after, so early funding compounds. The side screen beside Earth shows how the
tab's numbers add up, so the tabs themselves hold only the program cards.

| Tab | Program | Now | Permanent |
|---|---|---|---|
| Economy | Industrial Mobilisation | +3 Industry, −2 Stability | +0.05 Industry/yr |
| Economy | Infrastructure Program | — | Effort income ×1.05 (stacks) |
| Economy | Research Grants | +3 Knowledge, +2 Traitors | +0.05 Knowledge/yr |
| Economy | University Expansion | — | Research output ×1.06 (stacks) |
| People | Public Welfare | +4 Stability | Stability settle point +2 |
| People | Unity Campaign | +4 Resolve | +0.10 Resolve/yr |
| People | Family Policy | +1 Stability | +0.05% population growth |
| People | National Service | −1 Stability | +3% of Population military-able |
| People | Basic Training | +2% of military-able trained | +0.3% of military-able trained per year |
| People | Internal Security | −8 Traitors, −3 Stability | −0.15 Traitors/yr |

Previews show only the effect on income, research, growth, crew and readiness. Survival is
shown only in the Empire tab.

## Projects

Three branches of four tiers plus three emergent projects. A tier needs the previous tier in its
branch built. Emergent projects appear once both of their requirements are built.

- **Effort builds and expands size** (1–4): +35% strength per size, +40% crew and upkeep.
  Price = Effort cost × (1 + 0.8 × current size).
- **Research improves tech** (Mk I–IV): +25% strength per level, crew ×0.65 / 0.40 / 0.30 (Mk II–IV), upkeep −10% per level.
  Price = Research cost × (1 + 0.8 × current tech). Only once built.
- **Growth over time:** Defence projects gain experience (2%/yr compounding, max ×3); all others
  mature (1.5%/yr compounding, max ×2.5), counted from the year built.

```
project readiness = base × 1.35^(size−1) × 1.25^tech × experience or maturity × crew strength × funding %
```

| Branch | Project | Effort | Research | Crew bn | Upkeep/yr | Readiness | Other |
|---|---|---|---|---|---|---|---|
| Defence | Planetary Defence Grid | 15 | 10 | 0.10 | 0.3 | +10 Orbital, +10 Swarm | |
| Defence | Global Legion | 30 | 20 | 0.50 | 0.5 | +20 Ground, +5 Swarm | |
| Defence | Orbital Fleet | 50 | 35 | 0.20 | 0.8 | +25 Orbital, +10 Swarm | |
| Defence | Planetary Lance | 80 | 50 | 0.05 | 1.0 | +20 Orbital, +10 Ground | |
| Endurance | Strategic Reserves | 15 | 10 | — | 0.2 | +15 Siege, +5 Bio | Riots no longer cut Industry |
| Endurance | Hardened Cities | 30 | 20 | 0.05 | 0.3 | +10 Orbital, +10 Ground, +5 Siege | |
| Endurance | Deep Bunkers | 50 | 35 | 0.10 | 0.4 | +20 Siege, +10 Orbital, +10 Bio | |
| Endurance | Dispersed Society | 80 | 50 | — | — | +15 Bio, +10 Traitors, +10 Ground, +10 Siege | Effort ×0.9; 30% fewer invasion deaths |
| Science | Signal Analysis | 15 | 10 | 0.02 | 0.1 | — | +0.5 Research/yr per size; intel +15% (+5% per tech) |
| Science | Xenobiology Lab | 30 | 20 | 0.05 | 0.3 | +25 Bio | +0.5 Research/yr and +0.1% growth per size |
| Science | Counter-AI Network | 50 | 35 | 0.05 | 0.5 | +25 Traitors, +15 Swarm | Crew ×0.7 (−0.1 per tech, floor 0.4); blocks signal Traitors |
| Science | Shield Physics | 80 | 50 | 0.05 | 1.2 | +20 Orbital, +15 Swarm, +5 Ground | |
| Emergent | Ark Project (Fleet + Bunkers) | 60 | 40 | 0.10 | 0.5 | — | +20% score |
| Emergent | Deep Strike Deterrent (Lance + Shields) | 70 | 40 | 0.05 | 0.8 | — | Enemy strength ×0.75 |
| Emergent | The Undercity (Dispersed + Counter-AI) | 60 | 40 | — | 0.3 | — | Resistance ×1.8 |

## Readiness

Six types, each the sum of projects, meters and event bonuses:

| Type | From meters | Tested in |
|---|---|---|
| Orbital | Industry × 0.08 | Contact |
| Swarm | Knowledge × 0.08 | Contact, Landings |
| Ground | Resolve × 0.3 | Landings, Resistance |
| Traitors | Stability × 0.3 + Resolve × 0.15 | Occupation |
| Bio | Knowledge × 0.15 | Occupation, Resistance |
| Siege | Industry × 0.3 | Resistance |

## The enemy and intel

- The enemy brings 3 of the 6 types, each at a strength of 85–140 (typical 112). Hidden until the debrief.
- An intel report arrives in Year 5 of each decade. It is true with probability equal to source
  reliability: 50% + 0.4% per Knowledge, +15% with Signal Analysis, +5% per Signal Analysis tech, max 95%.
  A true report names one of their real types; a false one names a type they did not bring.
- Likelihood per type starts at 50% and each report multiplies its odds by reliability ÷ (1 − reliability),
  capped at 97%.
- The Intel tab shows likelihood, readiness now and projected to Year 100 against the 85–140 band,
  and Countered (≥ 1.2× typical), Contested (≥ 0.7×) or Exposed.

## Events

At the end of each decade (80% chance) and in Year 7 of each decade (45% chance), the council
must choose. Each of 14 events is used once per run. Options let the player choose where the
hit lands: Effort, Research, Population, meters, readiness or Traitors. Effort and Research may
go negative; the option says so first. Previews show the effect on income, research, growth,
crew and readiness.

Events: The Hoax Movement, Superpower Schism, Pandemic, Unverified Breakthrough, Doomsday Cult,
Global Recession, Conscription Debate, Generational Fatigue, Asteroid Impact, Refugee Wave,
Automation Boom, Rogue Lab, Fertility Collapse, Mutiny in the Ranks.

## The invasion

Three waves fight in four lanes. Each lane compares your readiness with their strength there.

| Lane | Readiness types |
|---|---|
| Orbit | Orbital |
| Sky | Swarm |
| Ground | Ground |
| Inside | Traitors, Bio |

Their lane strength is their value in those types (Traitors as above); a lane where they brought
nothing is 40 and counts half when weighing the wave. Year 100 leftovers add straight to a lane.

| Wave | Share of their fleet | Base days |
|---|---|---|
| Contact | 50% | 30 |
| Landings | 30% | 90 |
| Assault | 20% | 120 |

```
lane ratio  = your lane strength ÷ their lane strength × random 0.9–1.1
lane kill   = clamp((ratio − 0.6) ÷ 1.4, 0, 1)   (2× or better destroys the lane's full share)
destroyed   = wave share × weighted average lane kill
days        = base × (0.25 + min(average ratio, 2.5)^1.6)
your losses = clamp(0.25 ÷ ratio, 3%, 50%) × wave share ÷ 50% of each lane's crew
```

- **Momentum:** a lane won (≥1.2) gets +10% next wave; a lane lost (<0.8) −10% and Resolve −2.
- **Losses carry over:** lost crew refill from trained reserves (experience ×1.00), then conscripts
  (×0.50). A lane's experience is its crew mix: regulars bring the project's experience.
- **Turning points:** most waves draw one event from the situation, such as the Lance firing on the
  flagship, reserves arriving by rail, a garrison declaring for the signal, or a pathogen in the water.
  Each changes one lane for that wave.
- **Chatter:** each wave reports the best and worst lane in the voice of Fleet, Air Defence, Legion HQ
  or Security, plus refills and experience changes.
- **Long war:** if any fleet survives three waves, one more stage runs:

```
their strength = average enemy strength × (0.4 + 0.6 × fleet left)
your endurance = average of Siege, Bio, Ground, Traitors readiness × average lane momentum
days = 545 × (0.25 + min(ratio, 2.5)^1.6) × √((0.6 + Stab/125)(0.5 + Resolve/100)(0.6 + Pop/25)) × Undercity 1.8 × council
```

Survivors fall with lanes lost in Orbit and Ground during waves and with long-war progress (30% fewer
with Dispersed Society, 20% fewer with the Undercity).

### War council

After waves 1 and 2: **Press the attack** (45%, 60% if Orbit won: fleet −15%; fail: Orbit −30%) ·
**Reinforce the weakest lane** (×1.3 next wave, strongest ×0.85) · **Dig in** (their remaining supply
−20%, Resolve +2). The sheet shows lanes with crew mix, and losses and refills per lane.

Before the long war: Scorched earth (×1.4, lose 25% of the population) · Go underground (×1.2, or ×1.4
with Bunkers or Undercity) · Launch the Ark now (needs Ark) · Open a channel (25%: a one-year truce;
75%: ×0.6).

### Victory (hard)

- **Repel:** their fleet reaches 0% during the three waves.
- **Outlast:** their supply runs out first. Supply = 3,000 days − 2 × your Siege − your Endurance
  branch score (+3 × their Siege if they brought it), minimum 540.
- Wins are graded: (100 − days ÷ 21) + % of population kept (+10 with the Ark). S ≥ 170, A ≥ 130,
  B ≥ 100, C ≥ 70, else D. Losses score days survived × (1 + Ark bonus). Best loss and best win are
  both kept.
- In testing, automated players never won (1.7–4.5 years); all twelve projects at size 2 repel,
  and maxed builds win either way.

### Vanguard and spend-down

At Year 90 their vanguard skirmishes in orbit: the second-strongest capability is revealed and each
lane shows won, even or lost. A banner keeps this up until Year 95, when it switches to the spend-down
countdown with what your leftovers would convert to at 3 : 1.

### Year 100

Time stops and the run enters **final preparations**: the strongest capability is confirmed, every tab
still works, and projects can be bought, mothballed or reactivated (50% on day 1). The **War council**
button opens the Year 100 sheet: reactivate mothballed projects, then send leftovers (3 : 1) to one
lane or spread across four, with Back to return to the tabs.


## Round 3 changes (Nov 2026)

**Programs** cost 8 + 4 per repeat. Industrial Mobilisation +0.10 Industry/yr, Research Grants +0.10
Knowledge/yr, Family Policy +0.10% growth. Infrastructure (+5%) and University (+6%) count 80% of the
previous each repeat. Unity also takes 0.06/yr off Traitors. Internal Security −10 Traitors −2 Stability
now, −0.25/yr. Basic Training +0.2% trained/yr; base training 0.1% of military-able a year.

**Traitors trend** = 0.30 + signal (Knowledge × 0.005, none with Counter-AI) + loyalty
((50 − Stab) × 0.02 + (50 − Resolve) × 0.01) − Internal Security − Unity − (Resolve above 50) × 0.02 − 0.1 with Counter-AI.
**Purge** (Society): 25 Effort, Traitors −40%, Stability −6, Resolve −3, 10-year cooldown.

**Crew:** Mk crew factor Mk I 1.5 · Mk II 0.975 · Mk III 0.6 · Mk IV 0.45 (Mk II is −35% vs Mk I).
**Tiers** unlock by branch levels below: tier 2 needs 1, tier 3 needs 2, tier 4 needs 3 (any mix).
**Xenobiology** adds +10 Traitors readiness. **Signal Analysis** cuts their supply 5% and their lane
strength 3% per level. **Veterans:** once a Defence project has 20 years of service, reserves refill at
×1.20. **Field Hospitals** (Xenobiology + Hardened Cities): Inside +10, 30% fewer losses at home.

**Project events:** 13 one-off events unlocked by a project's Level or Mk (decode attempt, captured
sample with vaccine or weapon path, the generals want more, deep patrol, Lance test-fire, it answered
back, and others). Each choice locks the other. Checked most years with a 30% chance.

**Battle:** each wave opens with a card picked from the situation: Purge the garrisons (Inside ×1.5,
once), Emergency draft (+0.3bn conscripts to Ground), Martial law (Inside ×1.25, fewer losses at home,
Stability −6 for the long war), Surge the weakest lane (×1.3), or Hold. A situation report beside Earth
explains the worst lane and how much damage it costs.

**Balance check after the changes** (automated players, 16 runs each): cheapest-first median 1,631 days
with 2 wins in 16; no-programs 1,600 with 1; Science-first 1,424 (Inside 3.2×). Best value per cost:
Unity Campaign, Xenobiology, Counter-AI, Hardened Cities.


## Round 4 layout (Nov 2026)

Sized to a real phone's game area (about 390×742). Rule: nothing is cut off with "…"; it wraps or
moves into a tap sheet.

| Area | Now |
|---|---|
| Meters | A 2×2 of pills: Stability (shown as "64 → 60", where it is heading), Resolve, Industry, Traitors. Knowledge moved into the Research waterfall and sheet |
| Society | Side screen: Traitors/yr and Stability waterfalls by source (Unity LV, Security LV, Welfare LV), dashed ghost = what the next level adds. Programs are slim rows: name, LV, track pips, "+1 → …" (amber where it costs something; one-off effects carry no "now"), cost button. Purge only appears as a red strip once Traitors reach 25 |
| Economy | Effort/yr and Research/yr waterfalls by source with next-level ghosts; slim program rows; upkeep box |
| Projects | Full-width cards: LV and Mk pips, "+41 of 52" output, crew bar, wide cost-first buttons (one gain line, crew change). Locked projects are one line. Tap a card for its readiness chain, crew calculation and Mothball/Reactivate |
| War Room | Lane cards (your Y100 strength vs their likely range, prediction, fix on the weakest), Manning/Intel/Supply tiles, estimate box; reports and readiness by type behind taps |
| Meter sheets | Tap a pill: trend, what it feeds, **Raise it** (programs with level and a FUND button right there, plus linked projects and events), **Pulling it down** (inactive ones shown as "not active") |
| Year 100 | War council opens with "What we take into the war": one card per lane with the projects behind it, a summary line, reactivations, then leftovers with before → after per lane; Back to spend / Commit |
| Battle | Situation and each lane are tappable; the log shows the last 3 lines; a Wave summary button appears after each wave; the council has a full wave report |
| Debrief | One screen: result (grade if won), compact chart, ratio grid per wave (tap a wave), four tiles (Why it ended, Intel read, Manpower, Calls) and Empire at arrival, each opening a sheet |

Outlast wins are graded on 40 + 60 × (1 − days ÷ 3,000) for speed, so a slow Outlast is not an automatic D.


## Round 5 (Nov 2026)

- **Reservists bite.** A lane's losses grow with its share of non-veterans: losses × (1 + 0.6 × share
  of reserves and conscripts). Lane rows show "vets 79% · res 21% · con 0%" in green, amber (25%+)
  or red (50%+); wave summaries show vets before → after. Commentary fires as the share crosses
  25% and 50% ("Legion HQ: the reservists are brave. They just do not know the ground yet."), when
  conscripts reach the front, and when veterans hold. Two turning points: reservists break (greenest
  lane ×0.8) and veterans steady the line (most experienced lane ×1.2). The situation report names
  lanes that now lean on reservists.
- **27 project events**, about two per project, including the three emergent projects.
- **Meter sheet links** open the exact project and flash its card.
- **Vanguard (Year 90)** opens its own screen: each lane's skirmish result, what was revealed and the
  weakest lane to fix. No council event that year.
- **Tests:** `tests/invasion.test.mjs` loads the model out of `site/invasion.html` and checks wins,
  conscripts at half strength, reservists taking heavier losses, Unity wearing Traitors down, and
  that every project event uses known effects.
- **Art:** pill silos, domes over cities, outlined bunker nodes and ringed science nodes.
- **No clipping:** tile legends and the ticker wrap; on the small Earth, floating labels show in the
  ticker instead.

- **Roomier (5b):** bigger names (14.5px), effect lines 10.5px, larger cost buttons and pills, sized so
  Society's six programs fill one 742px screen. "+1 →" lines merge each meter's effects
  ("Resolve +4, +0.1/yr · Traitors −0.06/yr"). Tapping outside an info card (meter, tile, project, lane,
  wave, debrief, Year 100, vanguard, log) closes it; event, council and battle-card choices still need a pick.

- **No scrolling (5c):** checked at 393×742 for every tab and branch at Years 3, 60 and 89, with and
  without high Traitors. Projects: when a branch has 3+ open projects, only the selected card is full;
  the others are compact (name, pips, output, small cost buttons); tap one to expand it. Purge now sits
  on the Internal Security row (red, "PURGE −40%") instead of a separate strip. Upkeep shows the top 3.

## Empire tab (retired, see War Room)

- Year 100 survival on your current course (meters, maturity, population and Traitors projected
  forward), and survival if they arrived today, both against your intel read.
- What your readiness rests on: share from Defence, Endurance, Science, Emergent and Society.
- How the war plays out: each wave's lane ratios, fleet left and days, the long war, and both win conditions.
- The Empire side screen shows lanes against wave 1 and their supply.
- Readiness by type with its top contributors, and the Effort ledger.

## Balance notes (Nov 2026)

- An automated player that buys whatever is cheapest each year survives about 1.7–4.5 years and never wins.
- Research was too fast and Effort too slow; Effort was raised about 40% and Research cut about 40%.
- Ignoring Traitors reached about 66 by Year 100 in testing, adding about 53 to enemy strength.

## Decisions taken

- Phone only, 10-minute runs, invasion watched, threat stays a mystery, one director, free to play.
- War council calls during the invasion (idea 4 of 5).
- Events can push Effort and Research into debt.
- Bonuses compound: programs are permanent per-year effects; projects mature or gain experience.
- Effort and Research do different jobs for projects (size vs tech).
- Society comes first, split into Economy and People with formula bars.
- Projects tab with subtabs that fit one phone screen.
- Survival appears only in the Empire tab, not on cards or events.
- Infiltration became Traitors: collaborators plus code from the signal, a visible meter you can kill.
- The game is called Invasion.
- Winning is allowed but must be hard: Repel (fleet 0%) or Outlast (supply 0), graded.
- Manpower: military-able, trained reserves, deployed crew; conscripts at half strength; mothballing.
- End game: Year 100 stop, vanguard at T−10, four lanes, three waves, losses carry over, momentum,
  turning points and lane chatter; reserves fight at ×1.00 experience.
- Graphics: flat stylised planet with outlines, square city lights and chunkier ships.

## Open ideas

- The enemy adapts to what it sees of your build (idea 1).
- Three eras with posture choices (idea 2).
- Blocs on the map with their own stats, placement and defection (idea 3).
- The Archive across runs, and a daily seeded run with a leaderboard on Workers + D1 (idea 5).
- Should Research also gate the higher tiers?
- Interest on debt; whether intel's 97% cap settles threats too early; early Defence feeling weak.

## Round 6 · species, campaign, difficulty

- **Six species.** Each run secretly draws one: the Vaskari (the Hunt), the Ollun Choir, the Teth (the Gardeners), the Kel (the Harvest), the Meridan Exiles and the Auditors. A species sets which capabilities are likely, adds one rule and gives the battle its voice.
  - Hunt: waves 30% shorter, supply ×0.85; win 2+ lanes in Wave 1 and the kill threshold drops by 0.1.
  - Choir: positive Traitor drift ×1.5 (shown as "Unexplained").
  - Gardeners: supply ×1.3, population losses ×1.5.
  - Harvest: Ark 40% and Field Hospitals ×0.5 (instead of 20% and ×0.7).
  - Exiles: fleet kill ×0.75, supply ×0.75.
  - Auditors: every 20 years (and at the Vanguard) they move 10–15 points from the capability you counter best to the one you counter worst, capped at 25. At Signal Analysis Level 3, half their reads are random.
- **Clues** arrive in Years 8, 23, 38, 62 and 77, plus a strong one with the Year 50 artefact event. Reliability: 35% / 50% / 65% / 80% / 90% by Signal Analysis level, adjusted by difficulty and perks. False clues point to another species. Suspect odds are a simple Bayes update. They're in War Room → suspects.
- **Reveal:** their voice at the Vanguard; the codename in battle; the full dossier (name, motive, specialty, rule, clues marked true or false) at the debrief. At Year 100 you can name the enemy: right = +10% in their lanes (+5% to all lanes for the Exiles and the Auditors).
- **Difficulty** (per campaign or quick play):

  | Difficulty | Enemy strength | Supply | Clue accuracy | Traitors drift | Start Effort | Kill threshold |
  |---|---|---|---|---|---|---|
  | Easy | ×1.0 | ×1.0 | +0 | +0 | 100% | 0.60 |
  | Medium | ×1.2 | ×1.15 | −0.1 | +0.1 | 90% | 0.65 |
  | Hard | ×1.45 | ×1.3 | −0.2 | +0.25 | 75% | 0.70 |

- **Campaign:** six chapters. Chapters 1–5 are drawn at random from unbeaten species; chapter 6 is always the Auditors. A loss redraws the chapter. Each win keeps one of three legacy perks. Medal = lowest grade at the campaign's difficulty. Saved in localStorage (`invasion.campaign`).

## Round 7 · battle flow, named upgrades, Research in Society and Economy

- War councils wait for a pulsing button; the battle log keeps every line and scrolls, with day-stamped lane narration that names your upgrades.
- Standoff: if Ground and Inside are both won in Wave 3, there's no occupation; Orbit and Sky hunt down the remaining fleet. Infrastructure condition is shown per project.
- Programs cap at LV 4. A Mk track paid in Research (10/20/35) multiplies every level ×1.25/×1.5/×1.75. Mk II needs 1 Science level, Mk III needs 3 and removes the downside, Mk IV needs the linked science project. Society and Economy have a Levels / Mk switch.
- Every level and Mk of every program and project is named (`UPN`). Program LV 2, LV 4 and Mk III bring a decision (`MEV`, 30 events).
- Welfare raises the Stability target by 4 per level and Family Policy by 1. Strategic Reserves now need crew. Tap Pop for the growth breakdown.

## Round 8 · balance review, links, combos, events

A strategy bot (each turn it buys the most projected days per point spent) played 54+ runs per pass.
- **Before:** Traitors ended at 0, Resolve ~100, population 8 → 19bn, upkeep 2 vs income 18, 6 of 15 projects used.
- **Too high:** Resolve's pull on Traitors 0.02 → 0.01; Unity loyalty 0.06 → 0.04; war fatigue (−0.3/yr above Resolve 80); Industry gains halve above 75; Family Policy growth 0.10% → 0.08%; growth × (1 − Pop/50).
- **Too low:** upkeep ×1.5; trained growth 0.10% → 0.06%; Legion crew 0.8; level price growth 0.8 → 0.6; tier-4 cost 80 → 65; emergent −15%; Internal Security has no Stability cost at LV 1–2 and LV 3+ adds −0.1 Traitor drift; Signal Analysis clue reliability 55/75/90/95%.
- **Difficulty:** Easy enemy ×0.95; Medium ×1.1, supply ×1.1, kill threshold 0.62. Bot wins ≈ 73% / 39% / 22%.
- **Links:** Industry >60 cuts Defence prices 1%/pt · Knowledge >40 cuts Research costs 1%/pt · Resolve >70: conscripts ×0.6 · Stability <35: crew −10% · Traitors >30 leak the build (enemy shifts 5 points at Years 20/40/60/80, cap 10) · Pop scales their Siege in supply (×Pop/12, 0.7–1.6). Shown under "Links" in meter sheets.
- **Combos (`COMBOS`):** Welfare 3 + Hardened Cities, Basic Training 3 + Legion, Unity 4 + Counter-AI, Research Grants 4 + Xenobiology, Industrial Mobilisation 4 + Fleet. Shown on the selected project card and in program sheets.
- **Events:** sabotage (Traitors >30, 8%/yr; stopped by Internal Security LV 2), housing crisis (Pop >15bn, unless Welfare LV 3), boom (Year 33) and bust (Year 71), and one species event at Year 45 (`SPEV`). Events queue rather than overwrite each other.

## Round 9 · battle pacing, program rows

- The fixed pre-wave card and post-wave council are gone. After a wave, a decision appears only when something specific happened (`crisis()`), each at most once per battle: **the gates open** (Inside < 0.85×), **a lane is breaking** (a lost lane), **they are reeling** (≥28% of their fleet destroyed in one wave), **the lines are thinning** (reserves spent).
- Every wave end, and the end of the battle, waits for a tap (`WAVE n ▸`, `DEBRIEF ▸`), so the log can be read.
- Program rows show both Effort and Mk buttons; the Levels / Mk switch is gone. Project cards keep the LV and MK buttons at half width each, with a "MAX" placeholder.
- The Mk requirement now reads "build any Science project first" / "needs 3 levels across Science projects", with a link to the Science tab in the program sheet.

## Round 10 · Research scales with population · Invasion 2 prototype

- Research = (Knowledge × 0.035 × √(Pop/8) + labs) × University. Bot check: Easy 78%, Medium 22% (18 runs each, noisy).
- **`site/invasion2.html` (/invasion2):** a prototype with the same model and battle, on a new main screen.
  - **Map hub:** top bar, 2×2 meters, a large planet, a readiness strip (each lane's likely ratio, the top suspect, and the weakest lane with its best buy), ticker, and a dock (Society · Economy · Projects · War Room · Log). The dock opens half-sheets holding the original tabs.
  - **Raise a lane:** tap a lane for every project, Mk and program that raises it, ranked by lane gain per point spent (`laneOpts`).
  - **Field operations:** Effort and Research drops (tap to collect, expire after 4 years); 5 rim regions to scout (intel reliability +2% each up to +10%, plus a clue or intel report) and then claim (+10 to one lane, Western +4 to all, via `G.lb`); local crises with a 5-year timer (relief / crackdown; ignored = Stability −5, Traitors +3); alert bubbles (Traitors, Stability, weakest lane, new clue) that open the relevant sheet.
  - Campaign progress is shared with /invasion (the same localStorage key).

## Invasion 3 prototype (`site/invasion3.html`, /invasion3)

Built from /invasion2 (map hub, field operations, slide panels, graphics pack).
- **Dock:** Defence · Endurance · Science · Emergent · War Room. Each opens that project branch directly; the panel tab strip switches between them.
- **Home front through the meters:** tapping Stability, Resolve, Industry or Traitors, or Effort or Research in the top bar, opens a panel with the calculation, a now → Year 100 forecast, the programs that improve that meter (with buy and Mk buttons), programs that cost it as a side effect, Purge (Traitors ≥ 25), upkeep (Effort), combo progress and next steps. The panel's tab strip switches between the six numbers.
- **Planet glyphs are tappable:** tapping a built project's picture opens its card (rings by distance from the centre: Undercity, Bunkers, Silos, Grid rim, Lance, Shield and Fleet orbits, Signal arc; cities → Hardened Cities, Counter-AI, Xenobiology, Dispersal, Legion).
- **Battle damage on glyphs:** each project's picture fades with its infrastructure condition and flickers below 60%.
- Alert bubbles for Traitors and Stability open those meter panels.
- **Home-front sites (Invasion 3):** the planet shows the 10 Society and Economy programs as sites. Society sites are green, Economy sites orange; size and the badge show the level, a blue ring shows Mk, a dashed site isn't started, and a glowing site is affordable. Tapping a site opens its panel (buy level or Mk, level and Mk names, lock reason, combos). Project pictures are hidden on the planet until the invasion, when they appear and fight; projects live in the dock.
- **Tap outside to close** (Invasion 2 and 3): tapping anywhere outside an open panel or info card closes it. Dock, meters, top bar, map buttons, sites and the ticker still work as normal.
- **Bottom bar switch (Invasion 3):** HOME FRONT shows Population (bar to the 50bn room), Stability (bar with its target tick), Effort and Research, each with its one-line calculation; tap one for its panel. WAR READINESS is the lane strip.
- **No scrolling:** panels size to their content and every panel and info card fits at 393×742 (checked at Years 3, 60 and 89). Meter panels are slimmer (next steps and combos live on the sites); Population is its own meter panel; the suspect list shows the last 3 clues. Project panels have no top tab strip: the dock switches branches.
