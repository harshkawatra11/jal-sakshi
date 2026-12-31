<div align="center">

# JAL SAKSHI

*जल साक्षी: the water witness. An operations console for a district that sends drinking water to its villages by tanker. It forecasts who runs short, plans three days of trips, changes the plan when something breaks, and asks the village whether the water came.*

[![Live app](https://img.shields.io/badge/LIVE_APP-jalsakshi.vercel.app-2B4A9B?style=for-the-badge)](https://jalsakshi.vercel.app)
[![Demo video](https://img.shields.io/badge/DEMO_VIDEO-3_min_20_s-A62B32?style=for-the-badge)](https://jalsakshi.vercel.app/video)
[![Research](https://img.shields.io/badge/RESEARCH-130_pages,_106_sources-0F7C86?style=for-the-badge)](https://jalsakshi.vercel.app/research)

![Saaras](https://img.shields.io/badge/Sarvam-Saaras_v4-141E3C)
![Prism](https://img.shields.io/badge/Sarvam-Prism-141E3C)
![Bulbul](https://img.shields.io/badge/Sarvam-Bulbul_v4_Flash-141E3C)
![105B](https://img.shields.io/badge/Sarvam-105B-141E3C)
![Python](https://img.shields.io/badge/Python-3.12-2B4A9B)
![Next.js](https://img.shields.io/badge/Next.js-16-2B4A9B)
![PostGIS](https://img.shields.io/badge/PostgreSQL_+_PostGIS-tested-2B4A9B)
![Backend tests](https://img.shields.io/badge/backend_tests-372_passing-0F7C86)
![Web tests](https://img.shields.io/badge/web_tests-31_unit,_13_end_to_end-0F7C86)
[![Licence](https://img.shields.io/badge/licence-MIT-D9A441)](LICENSE)

[Try it](#try-it-in-90-seconds) &middot;
[The problem](#the-problem-in-numbers) &middot;
[The loop](#the-loop) &middot;
[Six screens](#six-screens) &middot;
[Results](#results) &middot;
[Architecture](#architecture) &middot;
[The engine](#the-engine-part-by-part) &middot;
[Eight checks](#the-eight-checks) &middot;
[Voice](#the-village-call) &middot;
[Cost](#what-it-costs) &middot;
[Run it](#run-it) &middot;
[Limits](#limits)

</div>

---

It is 29 May 2026, five in the evening, near Jaisalmer. One engineer has eight tankers, three wells with a daily limit each, and 22 villages. Nine of those villages will probably be dry within two days if nothing is sent. Lanela has about 19 hours of water left.

JAL SAKSHI puts that on one screen and proposes 131 trips over three days, each with a reason. The engineer approves them. Then the Baramsar well drops to 40% of its limit:

1. The console finds the 16 trips that can no longer run and leaves the other 115 alone.
2. It offers a new plan that closes a gap of 2,953 litres, and waits for the engineer.
3. After a delivery it phones a resident. If the resident says no tanker came, the bill is held and the forecast for that village starts again from the lower level.

![District overview: villages short of a day of water, the map, what needs a decision, the wells and the next 48 hours](docs/screens/overview.png)

> **Simulated data.** The tankers, drivers, bills, tank levels and false trips in this app are made up, and the call runs in a phone browser. Places, roads, airport dust reports and tanker prices are real. No department uses this, and we claim no tanker fraud in Jaisalmer. The [full list](#what-is-real-and-what-is-simulated) is below.

Built by Team IdeaForge for Dunesday (IGDTUW), Track 2, Arrakis Pulse.

## Try it in 90 seconds

1. Open the [console](https://jalsakshi.vercel.app/control). It is 29 May 2026, 17:00. Lanela is at the top of the list with about 19 hours of water.
2. Open its recommendation. It shows the trigger, the effect on risk, the limits checked and the other options. Approve it, then approve the plan.
3. Go to [Live operations](https://jalsakshi.vercel.app/live) and report that the Baramsar well gives less. Read what changes and what stays, then approve the new plan.
4. Go to [Outcomes and audit](https://jalsakshi.vercel.app/outcomes) and open bill **B-15**, Baramsar to Lanela. Vehicle, road, time and well meter all pass.
5. Press **Call the village** and scan the code with a phone. Answer in Hindi, or press the pictures. Say the tanker did not come and the tank has little water.
6. The laptop shows the bill held, and the forecast for Lanela falls.

The first load can take several seconds, because the server sleeps when nobody is using it.

![One call in four screens: answer, did the tanker come, how much water is left, is that right](docs/screens/call-four-steps.png)

## A map of the project

```mermaid
%%{init: {"themeVariables": {"cScale0": "#2B4A9B", "cScaleLabel0": "#FFFFFF", "cScaleInv0": "#2B4A9B", "cScale1": "#0F7C86", "cScaleLabel1": "#FFFFFF", "cScaleInv1": "#0F7C86", "cScale2": "#8A5A12", "cScaleLabel2": "#FFFFFF", "cScaleInv2": "#8A5A12", "cScale3": "#A62B32", "cScaleLabel3": "#FFFFFF", "cScaleInv3": "#A62B32", "cScale4": "#5A6478", "cScaleLabel4": "#FFFFFF", "cScaleInv4": "#5A6478", "cScale5": "#22315E", "cScaleLabel5": "#FFFFFF", "cScaleInv5": "#22315E", "cScale6": "#2B4A9B", "cScaleLabel6": "#FFFFFF", "cScaleInv6": "#2B4A9B", "cScale7": "#0F7C86", "cScaleLabel7": "#FFFFFF", "cScaleInv7": "#0F7C86", "cScale8": "#8A5A12", "cScaleLabel8": "#FFFFFF", "cScaleInv8": "#8A5A12", "cScale9": "#A62B32", "cScaleLabel9": "#FFFFFF", "cScaleInv9": "#A62B32", "cScale10": "#5A6478", "cScaleLabel10": "#FFFFFF", "cScaleInv10": "#5A6478", "cScale11": "#22315E", "cScaleLabel11": "#FFFFFF", "cScaleInv11": "#22315E", "git0": "#141E3C", "gitBranchLabel0": "#FFFFFF"}}}%%
mindmap
  root((JAL SAKSHI))
    Sense
      Sensor, field, resident and trip record
      Each with its own error
      One versioned state
    Predict
      22 villages for 72 hours
      A range on every forecast
      Chance of running dry
    Allocate
      3 wells, 8 tankers, 3 days
      Drinking reserve before cost
      A cause for every litre not sent
    Approve
      Trigger, effect, limits, options
      Three levels of autonomy
    Adapt
      Well, road, tanker, demand, delay
      Only affected trips change
      Played forward 20 times
    Learn
      Hindi call to a resident
      Eight checks on each bill
      Daily use corrected by village
      Hash chained ledger
```

## The problem in numbers

Tanker water is dear, the groundwater it comes from is shrinking, and a delivery record can look right when no water came.

| What we found | Figure | Source |
|---|---|---|
| Price households pay for one tanker near Jaisalmer | ₹1,000 to ₹2,500 | [Down To Earth, 12 Dec 2026][dte] |
| Jaisalmer villages where every home has a tap connection | 172 of 647, with work not started in 221 | [Down To Earth, 12 Dec 2026][dte] |
| Groundwater taken in Jaisalmer, against the yearly limit | 321.84%, the highest of the 33 Rajasthan districts listed | [CGWB, 2025][cgwb] |
| Paid for tanker water in Theog, Himachal Pradesh, without proper verification, according to the vigilance FIR | ₹1,13,10,470 | [The Tribune, 6 Feb 2025][trib1] |
| Delhi's own water tankers with GPS, in the national auditor's sample | 0 of about 143 | [CAG, Report 3 of 2025][cag] |
| Delhi's hired tankers with GPS | 21% to 38% of about 335 | [CAG, Report 3 of 2025][cag] |

The Theog matter is a case that no court has decided, in another state from our district. We use it because it shows what a paper trail can miss. [Reports][trib2] say some vehicle numbers on the records belonged to motorcycles and cars.

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "Rajasthan groundwater, billion cubic metres a year (CGWB 2025)"
  x-axis ["Recharge", "Safe to take", "Taken"]
  y-axis "Billion cubic metres" 0 --> 20
  bar [12.87, 11.62, 17.10]
```

**Why it goes wrong.** Four separate failures end in the same place, a village without water or a bill for water that never came.

![Fishbone diagram: late warning, storm blind routes, pumping past limits and unconfirmed delivery](docs/figures/fishbone.svg)

### Why a phone call

| Record | What it can show | What it cannot show | What it needs in the village |
|---|---|---|---|
| Paper slip | That someone wrote a trip down | That the trip happened | Nothing |
| GPS on the tanker | Where the vehicle went, when it is fitted and read | That water was poured | Nothing |
| Level sensor in the tank | That the level rose | Who brought the water | A device, power, a signal and repairs |
| One-time code from a resident | That someone with the phone agreed | How much water is left | A phone and a person who can read the code |
| **A call to a resident** | **Whether water came, and roughly how full the tank is** | **An exact level, or the truth if the person lies** | **Any phone** |

There is evidence that checking by phone works. In Telangana, officials were told that farmers would be phoned about a payment. Delivery rose by 1.3 percentage points on a base of 83%, and 47.8% of calls were completed ([Muralidharan and others, 2021][aej]). Those calls were made by people, and the payment was cash. The same study dropped its automated calls because the answers were captured badly. Whether a voice agent does as well with water is the first thing a pilot has to find out.

## The loop

```mermaid
flowchart TB
  S["1 Sense<br/>readings with source and error"] --> P["2 Predict<br/>72 hours, every village"]
  P --> A["3 Allocate<br/>well, village, tanker, hour"]
  A --> V["4 Approve<br/>engineer reads the reason"]
  V --> D["5 Adapt<br/>a failure changes only what it touches"]
  D --> L["6 Learn<br/>what arrived, against what was planned"]
  D -. "new plan waits for approval" .-> V
  L -. "level and daily use corrected" .-> S
  classDef sys fill:#E9EEFA,stroke:#2B4A9B,color:#141E3C
  classDef person fill:#FBF0D6,stroke:#D9A441,color:#141E3C
  classDef voice fill:#DDF1F2,stroke:#0F7C86,color:#141E3C
  class S,P,A,D sys
  class V person
  class L voice
```

Blue steps are done by the system and yellow by a person. The teal step needs the village.

| Step | Who acts | What happens |
|---|---|---|
| Sense | Sensor, field staff, resident or trip record | A level arrives with its source, its time and how far to trust it |
| Predict | System | Every tank is carried 72 hours ahead with a range |
| Allocate | System | Loads go from wells to villages over three days, drinking reserve first |
| Approve | District engineer | Reads the reason, the limits and the options, then approves or refuses |
| Adapt | System, then the engineer | A failure changes only the trips it touches, and the new plan waits |
| Learn | Resident, trip record and system | What arrived corrects the forecast, and clears or holds the bill |

### What the system decides and what it only suggests

Models listen and suggest, arithmetic decides, a person approves.

| Question | Arithmetic in code | Language or speech model | Person |
|---|---|---|---|
| How much water is left, and for how long | Decides | Never | Can add a reading |
| Which well, tanker, road and hour | Decides | Never | Approves the plan |
| Is a storm hour closed | Decides, by a gust rule | Never | Can mark a warning |
| What did the resident say | Sets the confidence bar at 0.7 | Turns speech into words and words into a choice | Confirms the summary on the call |
| Is this bill cleared or held | Decides, by eight checks | Never | Can overrule, with a note |
| What does the engineer hear back | Writes the sentence from data | Picks the lookup, if word matching cannot | |

### How much it may do alone

| Level | What it covers | Who acts |
|---|---|---|
| **L1 Recommend** | Trips from an approved well, village calls, second readings | The engineer |
| **L2 Act and tell** | A late tanker leaves later: same load, same well, same day, 60 minutes in total at most | The console, and it is recorded |
| **L3 Engineer decides** | Any bill that is held, disputed or unanswered, priorities, any change of well, tanker or village, any refusal | The engineer. Nothing moves until then |

## Six screens

Each screen answers one question and fits a laptop without scrolling, from 1366 by 768 up. Lists turn pages, and detail opens in a drawer.

| Screen | Question | What is on it |
|---|---|---|
| [District overview](https://jalsakshi.vercel.app/control) | What needs me now | Villages short of a day of water, map, decisions that can be approved in place, wells, 48 hours of wind and trips |
| [Resource intelligence](https://jalsakshi.vercel.app/intelligence) | Who runs short, and why | Risk by village and hour, one village's forecast with its range, what makes up its demand, readings with source and error |
| [Operations planner](https://jalsakshi.vercel.app/planner) | What do we send, and from where | Decisions from proposed to done, three days of each tanker, loads from each well to each village, the cause of any litre not sent |
| [Scenario lab](https://jalsakshi.vercel.app/lab) | What happens when something fails | A well, road, fleet or demand shock, four plans, 20 runs each. Also 14 days against a rota |
| [Live operations](https://jalsakshi.vercel.app/live) | What changed, and what do we do | Trips planned and actual, reported events, the new plan with before and after |
| [Outcomes and audit](https://jalsakshi.vercel.app/outcomes) | Did it arrive, and what did we learn | Bills against eight checks, forecast error by source, tanker hours, decisions, the ledger |

<table>
<tr>
<td width="50%"><img src="docs/screens/intelligence.png" alt="Resource intelligence"></td>
<td width="50%"><img src="docs/screens/planner.png" alt="Operations planner"></td>
</tr>
<tr>
<td><sub><b>Resource intelligence.</b> Every village for 72 hours, and one of them in detail.</sub></td>
<td><sub><b>Operations planner.</b> Three days of trips with wells, tankers and decisions.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/lab.png" alt="Scenario lab"></td>
<td><img src="docs/screens/live.png" alt="Live operations after the Baramsar well drops"></td>
</tr>
<tr>
<td><sub><b>Scenario lab.</b> Four plans on the same 20 runs of luck.</sub></td>
<td><sub><b>Live operations.</b> The well has dropped. 16 trips change and 115 stay.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/outcomes.png" alt="Outcomes and audit"></td>
<td><img src="docs/screens/recommendation.png" alt="One recommendation with its trigger, effect, limits and options"></td>
</tr>
<tr>
<td><sub><b>Outcomes and audit.</b> From trips billed to trips a village confirmed.</sub></td>
<td><sub><b>One recommendation.</b> Trigger, effect, limits checked and other options.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/held.png" alt="The Lanela bill held after a resident said no tanker came"></td>
<td><img src="docs/screens/method.png" alt="Method page"></td>
</tr>
<tr>
<td><sub><b>Held for a check.</b> The paper was perfect. The village said no.</sub></td>
<td><sub><b>Method.</b> What is real, the results and every assumption.</sub></td>
</tr>
</table>

Other pages: [`/`](https://jalsakshi.vercel.app) home, `/call/...` the resident's phone, [`/method`](https://jalsakshi.vercel.app/method) results and assumptions, [`/video`](https://jalsakshi.vercel.app/video) the film, [`/research`](https://jalsakshi.vercel.app/research) the dossier. The first release's `/ledger` and `/storm` links open the screens that now hold them.

## How it answers Track 2

| The brief asks for | In the story | In JAL SAKSHI | Code |
|---|---|---|---|
| Resource extraction | Spice | Which tubewell fills which tanker over three days, never above a daily limit | [`allocate.py`](backend/app/engine/allocate.py) |
| Environmental threat prediction | Sandworm | Windy hours by road, and storm warnings the engineer marks | [`dust.py`](backend/app/engine/dust.py) |
| Smart water management | Water reserves | A 72 hour forecast for each village, and a plan that repairs itself | [`forecast.py`](backend/app/engine/forecast.py), [`replan.py`](backend/app/engine/replan.py) |
| Fraud detection | Sabotaged ledgers | Eight checks on every trip bill, two of them by asking the village | [`checks.py`](backend/app/engine/checks.py) |

The **Arrakis names** switch renames the whole app for the theme. Villages become sietches, wells become spice fields and dust storms become sandworms. The data and the engine stay the same.

## Results

These numbers come from a simulated district with false trips we planted, measured between 26 and 31 December 2026. They do not show what would happen in a real one. The raw files are [`eval.json`](backend/data/eval.json) and [`sensitivity.json`](backend/data/sensitivity.json).

### Village-days without water

22 villages over 14 days make 308 village-days. We ran 20 random seeds, with 8 tankers, 2 storm days and 1 false trip in 10. A **fixed rota** visits each village in turn and pays every bill.

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "Village-days without water, out of 308 (mean of 20 seeds)"
  x-axis ["Fixed rota", "Rota that avoids storms", "Our planner, no calls", "JAL SAKSHI"]
  y-axis "Village-days dry" 0 --> 60
  bar [46.0, 46.55, 27.55, 11.2]
```

| Over 14 days | Fixed rota | JAL SAKSHI |
|---|---|---|
| Village-days dry, mean | 46.0 | 11.2 |
| Village-days dry, 5th to 95th percentile | 35.7 to 58.2 | 1.0 to 22.2 |
| Litres delivered per tanker-hour | 1,450 | 2,042 |
| Paid for trips that brought no water | ₹1,29,372 | ₹5,280 |
| Litres pumped above the safe limits | 1,23,750 | 0 |
| Honest money waiting for the engineer | ₹0 | ₹1,32,610 |

The last row is the price of the other rows. The money held on honest trips is about as much as the rota pays for nothing, so held bills have to be settled quickly.

Two things produce the gain. Planning on a forecast takes the dry days from 46.0 to 27.6, even when every bill is believed. Checking what arrived takes them to 11.2, because a planner that trusts a false bill thinks the village is full.

### Three versions of the planner

| Planner | Every bill believed | With checks and calls |
|---|:---:|:---:|
| First release, two days ahead | 42.9 | 27.0 |
| Three days ahead, exact whole loads | 42.0 | 14.1 |
| **Three days ahead, rounded, in use** | **27.6** | **11.2** |

The exact version solves its own problem better and still does worse over two weeks. We think rounding up sends slightly fuller tanks ahead of storm days, but we have not isolated the cause. On 20 more seeds that were not used while building, the version in use had 8.3 dry days, the exact one 11.6 and the first release 23.2.

### Is the forecast any good

We made 2,200 forecasts and let the simulated district run on without looking.

| Hours ahead | 6 | 48 |
|---|:---:|:---:|
| Mean error, share of the tank | 3.4% | 5.8% |

The band should hold 80% of outcomes and held 99.5%, so it is wider than this tidy district needs. Whether a village would be under its reserve was called right at least 98% of the time. The simulator shares our demand formula, so a real district will be harder.

### Which check catches what

Each of 20 seeds has 250 trips, 24 of them false, in six equal kinds. About half of the calls are completed, as in the Telangana study, and 11% of completed answers are wrong.

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "False trips flagged, percent, as checks are added"
  x-axis ["Paper only", "Road and time", "Well meter", "Village call"]
  y-axis "Percent flagged" 0 --> 100
  bar [34, 67, 83, 95]
```

| Kind of false trip | Paper only | + road and time | + well meter | + village call |
|---|:---:|:---:|:---:|:---:|
| Vehicle is not a tanker | 🟩 100% | 🟩 100% | 🟩 100% | 🟩 100% |
| Same tanker in two places | 🟩 100% | 🟩 100% | 🟩 100% | 🟩 100% |
| No road to the village | 🟥 0% | 🟩 100% | 🟩 100% | 🟩 100% |
| Too fast for the road | 🟥 1% | 🟩 100% | 🟩 100% | 🟩 100% |
| Water never pumped | 🟥 1% | 🟥 1% | 🟨 85% | 🟩 90% |
| **Perfect paper, no water** | 🟥 0% | 🟥 0% | 🟥 12% | 🟨 **78%** |
| Honest trips made to wait | 2% | 2% | 15% | 13% |

The perfect paper row is the reason this project exists. A trip like that passes every check an office can make at a desk.

### If one assumption is wrong

We moved one assumption at a time and ran all 20 seeds again on the live planner. The dashed lines mark our base case.

![Village-days dry for the rota and JAL SAKSHI as six assumptions change](docs/figures/sens.svg)

| Change | Rota | JAL SAKSHI | Village-days saved (95% interval) |
|---|---|---|---|
| Base case | 46.0 | 11.2 | 34.8 (31.8 to 37.8) |
| 4 tankers | 152.9 | 84.7 | 68.3 (63.1 to 73.4) |
| 12 tankers | 10.5 | 0.0 | 10.5 (7.6 to 13.5) |
| No storm days | 36.8 | 0.3 | 36.5 (32.5 to 40.4) |
| 5 storm days in 14 | 67.8 | 37.0 | 30.9 (27.1 to 34.6) |
| No false trips at all | 34.8 | 1.0 | 33.8 (30.6 to 36.9) |
| 30 false trips in 100 | 84.2 | 54.0 | 30.1 (26.4 to 33.8) |
| 15% of calls completed | 46.0 | 14.4 | 31.6 (28.7 to 34.4) |
| Nobody ever answers | 46.0 | 24.5 | 21.5 (17.8 to 25.2) |

JAL SAKSHI did better on all 20 seeds in every row. Storms still set the floor: with five storm days in fourteen, 37 village-days stay dry whatever the plan. Those weeks need water stored in the village before the storm.

### If residents lie

![False trips flagged and honest trips held as more contacts answer falsely](docs/figures/lying.svg)

| Contacts who answer falsely | False trips flagged | Honest trips made to wait |
|---|---|---|
| 0% | 95% | 13% |
| 10% | 93% | 20% |
| 20% | 90% | 28% |
| 30% | 88% | 36% |

A lying contact mostly hurts honest drivers. That is why a "no" can be checked with a second resident, and why a hold never becomes a refusal without the engineer.

### Speed

| Task | Median |
|---|---|
| Forecast 22 villages for 72 hours | 4 ms |
| Plan three days for 22 villages | 86 ms, and 119 ms at the 95th percentile |
| Replan after a failure | 29 ms |
| Play four plans forward 72 hours, 20 times each | 0.52 s |
| Find one route across 4,016 road junctions | 0.95 ms |
| First plan for 100 villages and 36 tankers | 1.7 s, then 0.5 s once the routes are in memory |
| First plan for 300 villages and 109 tankers | 7.8 s, then 4.3 s |

### Hindi replies

| Test | Right | Wrong | Asked again |
|---|:---:|:---:|:---:|
| 40 typed replies, Hindi and Hinglish | 30 | 0 | 10 |
| 20 spoken replies, recorded on a phone | 18 | 0 | 2 |
| 42 difficult typed replies: angry, worried, indirect, misleading | 34 | 0 | 8 |
| 30 more difficult ones, written after the rules were set | 21 | 0 | 9 |

Of the 29 replies asked again, 28 were unclear ones, where asking again is correct. One was a real "no" that nobody could settle. We wrote every typed reply ourselves, and we changed rules after seeing the first and third sets, so these are tests of our own cases and not an accuracy rate for villagers.

The spoken test is small. One team member read lines we wrote, and the recordings did not pass through a telephone line. In the first test our word list alone took "I can't say for sure" as "no". That is fixed.

#### Who should read the reply first?

We let Prism, our own parser and Sarvam 105B each read all 132 replies, then played every order.

| Order | Wrong | Asked again without need |
|---|:---:|:---:|
| **Prism, parser, 105B. 105B counts only if another reader agrees** | **0** | **1** |
| Prism, 105B, parser, same rule | 0 | 1 |
| Prism alone | 0 | 6 |
| Parser, Prism, 105B | 1 | 1 |
| 105B, Prism, parser, same rule | 1 | 1 |
| Parser alone | 1 | 12 |

All rows include our guard for greetings ("yes, go ahead") and other days ("it came yesterday"). Without the guard, Prism alone gets 6 wrong. The first two rows tie, and the parser needs no network, so it goes second.

The table was measured before we fixed the parser's one mistake, where "the electricity bill also came to a lot" was read as a tanker. After that fix, starting with the parser also gives 0 wrong and is a little faster. We still start with Prism, because the parser is the reader that slips on wording it has not met. Run it with `python -m evals.eval_orders`.

## What did not work

| What we tried | What happened | What we did |
|---|---|---|
| First version of the check rules | Held 37% of honest trips | Found three wrong rules and fixed them. It is 13% now |
| A small model to predict dust days | Beat a plain gust rule in one year and lost in the other | Shipped the gust rule |
| Open-Meteo's dust reading as a measurement | Read far too high at Jaisalmer on most days | Used it only as a rank, and scored against airport reports |
| Letting the well meter hold a bill | It cannot say which trip from that well is false, so honest bills were held | It now only adds weight to the call |
| Our first planner, two days ahead with a weighted sum | 27.0 dry village-days, and no clear gain when storms were frequent | Replaced by three days in strict order: 11.2 |
| Solving for whole loads exactly | Better on paper, worse over two weeks: 14.1 dry days | Kept it as a test and shipped the rounded plan |
| Matching the word for "came" | The Hindi for "did not come" contains the word for "came" | Checked "no" first, and sent mixed answers back to be asked again |

## Architecture

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 340}}}%%
flowchart TB
  ENG["Engineer's laptop"] --> WEB
  VIL["Resident's phone"] --> WEB
  WEB["<b>Next.js app on Vercel</b><br/>six screens, village call, method<br/>18 recorded Hindi prompts"]
  WEB <-->|"JSON"| API
  subgraph RUN["Google Cloud Run, Mumbai, one instance"]
    API["<b>FastAPI routes</b>"] --> STATE["<b>One versioned state of the district</b><br/>snapshot.py, ops.py"]
    STATE --> PLAN["<b>Predict and allocate</b><br/>tank.py, forecast.py: levels and ranges<br/>dust.py, roads.py: storm hours, A* search<br/>allocate.py: HiGHS, three stages"]
    STATE --> ACT["<b>Decide and adapt</b><br/>decisions.py: recommendations, L1 to L3<br/>replan.py: only what is affected<br/>simulate.py: 72 hours, 20 seeds"]
    STATE --> PROOF["<b>Prove and learn</b><br/>checks.py: eight checks<br/>outcomes.py: planned against actual<br/>ledger.py: hash chain"]
    API --> VOICE["<b>Voice</b><br/>call.py: fixed script<br/>turn.py: one reply<br/>keywords.py: our parser<br/>assistant.py: engineer's questions"]
    STATE <--> DB[("<b>15 tables</b><br/>SQLite here<br/>PostgreSQL and PostGIS tested")]
  end
  VOICE --> SAR["<b>Sarvam AI</b><br/>Saaras: speech to text<br/>Prism: reply to a choice<br/>105B: replies Prism and our parser<br/>cannot settle, and lookups<br/>Bulbul: text to speech"]
  DATA[("<b>Files in this repository</b><br/>OpenStreetMap roads and places<br/>Open-Meteo weather<br/>airport dust reports<br/>Census 2011")] --> STATE
  classDef web fill:#E9EEFA,stroke:#2B4A9B,color:#141E3C
  classDef eng fill:#DDF1F2,stroke:#0F7C86,color:#141E3C
  classDef ext fill:#FBF0D6,stroke:#D9A441,color:#141E3C
  class ENG,VIL,WEB,API web
  class STATE,PLAN,ACT,PROOF,VOICE eng
  class SAR,DATA,DB ext
```

Three choices shape everything else.

**One state.** The planner, the simulator and all six screens read the same versioned picture of the district, so two screens cannot disagree about a tank.

**Every command is an event.** Each approval, reading, failure and call is stored in order with its inputs and a fingerprint of the state it produced. A district is rebuilt by running its events again, and a rebuild that differs is noticed.

**Data is in the repository.** Roads, places, weather and airport reports were fetched once by the scripts in [`scripts`](scripts) and committed. The map draws its own roads, so it needs no tile server.

### The database

![Fifteen tables grouped by what exists, what was read and expected, what was planned and done, and what was decided and proved](docs/figures/tables.svg)

The same code runs on SQLite and on PostgreSQL with PostGIS shapes for villages, wells and roads. Both pass the same tests, with [Alembic migrations](backend/migrations). **The public site uses a temporary SQLite file**, because a hosted database costs money. A restart of the server ends a visitor's demo and loses nothing else.

### One call, from the button to the held bill

```mermaid
sequenceDiagram
  autonumber
  actor E as Engineer
  participant W as Console
  participant S as Service
  participant V as Sarvam
  actor R as Resident
  E->>W: Call the village (bill B-15)
  W->>S: Start a call
  S-->>W: Link and QR code
  R->>S: Opens the link and answers
  S-->>R: "Did a water tanker come today?" (recorded Hindi)
  R->>S: Speaks, or presses a picture
  opt The resident spoke
    S->>V: Audio to Saaras
    V-->>S: Hindi words
    S->>V: Question and reply to Prism, options in both orders
    V-->>S: Choice and probability
    opt Below 0.7, or Prism is down
      S->>S: Our parser looks for known words
      S->>V: Still not settled: the whole reply to 105B
      V-->>S: yes, no or unsure
    end
  end
  Note over S: Still in doubt, the question is asked again,<br/>then the picture keys are read out
  S-->>R: "How much water is in the tank?"
  R->>S: A little
  S-->>R: "You said the tanker did not come. Is that right?"
  R->>S: Right
  S->>S: Correct the estimate, run eight checks, write the ledger
  W->>S: Anything new?
  S-->>W: Bill held, forecast for Lanela falls
  E->>W: Clears it, holds it or asks a second resident
```

### A map of the stack

```mermaid
%%{init: {"themeVariables": {"cScale0": "#2B4A9B", "cScaleLabel0": "#FFFFFF", "cScaleInv0": "#2B4A9B", "cScale1": "#0F7C86", "cScaleLabel1": "#FFFFFF", "cScaleInv1": "#0F7C86", "cScale2": "#8A5A12", "cScaleLabel2": "#FFFFFF", "cScaleInv2": "#8A5A12", "cScale3": "#A62B32", "cScaleLabel3": "#FFFFFF", "cScaleInv3": "#A62B32", "cScale4": "#5A6478", "cScaleLabel4": "#FFFFFF", "cScaleInv4": "#5A6478", "cScale5": "#22315E", "cScaleLabel5": "#FFFFFF", "cScaleInv5": "#22315E", "cScale6": "#2B4A9B", "cScaleLabel6": "#FFFFFF", "cScaleInv6": "#2B4A9B", "cScale7": "#0F7C86", "cScaleLabel7": "#FFFFFF", "cScaleInv7": "#0F7C86", "cScale8": "#8A5A12", "cScaleLabel8": "#FFFFFF", "cScaleInv8": "#8A5A12", "cScale9": "#A62B32", "cScaleLabel9": "#FFFFFF", "cScaleInv9": "#A62B32", "cScale10": "#5A6478", "cScaleLabel10": "#FFFFFF", "cScaleInv10": "#5A6478", "cScale11": "#22315E", "cScaleLabel11": "#FFFFFF", "cScaleInv11": "#22315E", "git0": "#141E3C", "gitBranchLabel0": "#FFFFFF"}}}%%
mindmap
  root((Stack))
    Web
      Next.js 16
      React 19
      TypeScript
      Tailwind CSS 4
      MapLibre GL
        own map style
        no tile server
      IBM Plex Sans and Devanagari
      Charts drawn as SVG
      AudioWorklet
        16 kHz mono WAV
    Service
      Python 3.12
      FastAPI
      NumPy
      SciPy HiGHS
      SQLAlchemy and Alembic
      SQLite or PostGIS
      OpenTelemetry
    Voice
      Saaras v4, then v3
      Prism
      Bulbul v4 Flash
      Sarvam 105B
    Open data
      OpenStreetMap
      Open-Meteo
      Iowa Environmental Mesonet
      Census 2011
    Hosting
      Vercel
      Google Cloud Run
      Secret Manager
    Tests
      pytest
      Ruff
      Vitest
      Playwright
```

| Technology | What it does here | Where |
|---|---|---|
| FastAPI | 37 routes, one service, plain error messages | [`backend/app/api`](backend/app/api) |
| SciPy HiGHS, NumPy | Three days of loads from each well to each village, in three stages | [`allocate.py`](backend/app/engine/allocate.py) |
| SQLAlchemy, Alembic | Fifteen tables, and a district rebuilt from its events | [`backend/app/db`](backend/app/db) |
| PostgreSQL, PostGIS | The lasting database for a real rollout, tested in Docker | [`docker-compose.yml`](docker-compose.yml) |
| OpenTelemetry | Traces on forecast, plan, replan and simulate. Off unless an address is set | [`telemetry.py`](backend/app/engine/telemetry.py) |
| scikit-learn | Trains the dust model offline. The running service does not load it | [`train_dust.py`](scripts/train_dust.py) |
| Next.js 16, React 19 | Every page, including the resident's phone screen | [`web/src/app`](web/src/app) |
| MapLibre GL | Map, tank levels, wells, routes and the storm layer | [`web/src/components/map`](web/src/components/map) |
| AudioWorklet | Records a reply and makes a 16 kHz WAV on any phone browser | [`mic.ts`](web/src/lib/mic.ts), [`wav.ts`](web/src/lib/wav.ts) |
| Cloud Run, Secret Manager | Hosts the service in Mumbai and keeps the Sarvam key off the image | [`Dockerfile`](backend/Dockerfile) |

## The engine, part by part

The places are real: 22 villages, 3 wells and the roads between them, from OpenStreetMap.

<table>
<tr>
<td width="50%"><img src="docs/figures/map.png" alt="Map of 22 villages, three wells and the district office at Jaisalmer"></td>
<td width="50%"><img src="docs/figures/routes.png" alt="Calm and storm routes from the Baramsar well to Deega"></td>
</tr>
<tr>
<td><sub>The district the app works on. Jaisalmer town is the office.</sub></td>
<td><sub>The same trip on a calm day and in rising wind. The storm route is 24 km longer and uses less exposed roads.</sub></td>
</tr>
</table>

### Readings, and how far to trust them

[`forecast.py`](backend/app/engine/forecast.py) and [`ops.py`](backend/app/engine/ops.py). A level can come from four kinds of source. Each has its own error, a share of the tank, which is our assumption:

| Source | Error | In this prototype |
|---|:---:|---|
| Level sensor | 3% | Typed in. No sensor is connected |
| Field report | 6% | Typed in |
| Resident on a call | 12% | From the village call, or simulated |
| Trip record | 20% | Simulated |

A reading that sits more than 2.5 standard deviations from the estimate is kept and not used until a second one agrees. The engineer is told that two sources conflict.

### Water left in a village

[`tank.py`](backend/app/engine/tank.py). Nobody measures the level, so we keep an estimate and how far off it may be. Daily use depends on people, animals, heat, and the share of demand met by pipes and local sources:

$$\text{use} = (55 \times \text{people} + 30 \times \text{animals}) \times (1 - \text{local share}) \times (1 + 0.02 \times \max(0,\ T_{max} - 35))$$

The error grows as time passes. When a resident says "half", a one-number Kalman filter moves the estimate toward half a tank and narrows the error:

$$K = \frac{\sigma^2}{\sigma^2 + r^2} \qquad \text{level} \leftarrow \text{level} + K\,(z - \text{level}) \qquad \sigma^2 \leftarrow (1 - K)\,\sigma^2$$

Here `z` is what the resident said and `r` is 12% of the tank, our guess at how rough a spoken answer is.

![Estimated water over 48 hours with and without a call at hour 24](docs/figures/kalman.svg)

With no trips at all, this is how the 22 villages would run dry over three days:

![Hours of water left in each village over 72 hours with no delivery](docs/figures/water_heat.svg)

Water from an unconfirmed bill is not added to the estimate. A bill nobody has confirmed must not make a village look safe.

### The 72 hour forecast

[`forecast.py`](backend/app/engine/forecast.py) carries each estimate forward hour by hour with the approved trips added when they are due. The range widens with doubt about daily use and about each planned load, because one load in ten is assumed not to arrive.

![Lanela for 72 hours with no trip approved and with the proposed plan](docs/figures/fan.svg)

Each village gets the hours until it falls below its reserve, the chance of that within 24 hours, the chance of an empty tank within 48, and a risk score from 0 to 100. The reserve is one day of use. There is no term for the season, because we have no data for one.

Every reading also corrects the village's daily use, between 0.7 and 1.4 times the formula. A village that keeps drawing more than expected is then planned for as it behaves.

### Storm hours

[`dust.py`](backend/app/engine/dust.py). Each day gets a storm level from 0 to 1, its rank against 397 days with airport reports in 2023 and 2024. The level is spread over the hours by gust strength squared. From 0.6 up, unpaved roads count as closed and no trip is planned.

![Storm risk by hour for 27 May to 2 June 2026](docs/figures/risk_heat.svg)

The airport at Jaisalmer reported dust on only 31 of those 397 days, which is little to learn from:

![Calendar of airport dust reports at Jaisalmer in 2023 and 2024](docs/figures/calendar.svg)

| Average precision, higher is better | Tested on 2023 | Tested on 2024 |
|---|:---:|:---:|
| **Gust rule, in use** | 0.48 (0.26 to 0.72) | **0.56** (0.30 to 0.78) |
| Small trained model | **0.63** (0.41 to 0.83) | 0.39 (0.20 to 0.68) |
| Month of the year only | 0.26 (0.13 to 0.44) | 0.16 (0.07 to 0.29) |

The hourly weather can be wrong about timing. On 30 May 2026 the model put the strongest gust at 10:00, and the press reported a storm at Ramdevra at 18:40. So the engineer can mark a storm warning by hand, and no trip is planned in those hours.

![Modelled gusts on 30 May 2026 against the reported storm time](docs/figures/gust_vs_press.svg)

### Roads

[`roads.py`](backend/app/engine/roads.py). Our own A* search runs on 4,016 junctions and 5,391 road pieces. The cost of a piece is its minutes, raised by the storm level and by how exposed that class of road is.

```mermaid
%%{init: {"themeVariables": {"pie1": "#2B4A9B", "pie2": "#0F7C86", "pie3": "#A62B32", "pie4": "#8A5A12", "pie5": "#5A6478", "pie6": "#141E3C", "pieSectionTextColor": "#FFFFFF", "pieStrokeColor": "#FFFFFF", "pieOuterStrokeWidth": "0px", "pieOpacity": "1"}}}%%
pie showData
  title Kilometres of road by class
  "Track" : 871
  "Tertiary" : 667
  "Unclassified" : 638
  "Trunk" : 405
  "Residential" : 287
  "Secondary" : 136
```

Half of the network is track or unclassified road, the two classes that close in a storm.

### Tanker plan

[`allocate.py`](backend/app/engine/allocate.py) decides how many loads go from each well to each village on each of three days. A linear programme is solved three times in strict order, so a cheap trip can never outvote a thirsty village.

```mermaid
flowchart LR
  F["Forecast<br/>level less one standard deviation"] --> A
  L["Daily limit of each well"] --> A
  T["Minutes by road<br/>closed roads left out"] --> A
  A["<b>1</b> Fewest hours below<br/>the drinking reserve"] --> B["<b>2</b> Then fewest hours<br/>short of full, by risk"]
  B --> C["<b>3</b> Then fewest<br/>tanker minutes"]
  C --> G["Round to whole loads<br/>give each a tanker and an hour"]
  R["Storm hours, 05:00 to 20:00 shift,<br/>two filling points a well"] --> G
  G --> O["Trips with a written reason"]
  G --> X["Litres not sent,<br/>each with one cause"]
```

The first stage counts hours, so a hamlet weighs as much as a large village. Every litre that cannot be sent has one of four causes: the well limit, tanker hours, no open road, or no start time that fits. This is the first plan of the demo:

![Loads from each well to each village in the first three day plan](docs/figures/alloc.svg)

![Litres planned from each well against its daily limit, for three days](docs/figures/wells.svg)

### When something breaks

[`replan.py`](backend/app/engine/replan.py) handles five events: a tanker breaks down, a road closes, a well gives less, demand rises, or a trip is late.

1. Walk the trips in time order and list the ones that can no longer run, each with its cause.
2. Leave every other trip alone and plan again only for the villages that lost one.
3. If more than one load is still missing, try again with trips that are not approved yet. Use that wider plan only if it halves the gap.
4. Show the difference and wait for the engineer.

![Villages below their reserve for 72 hours after the Baramsar well drops, with the old plan and the new one](docs/figures/replan.svg)

### Playing a plan forward

[`simulate.py`](backend/app/engine/simulate.py). A forecast assumes that trips run on time. The simulation does not. It plays 72 hours event by event on a copy of the district: tankers queue for a filling point, start late when the last trip was late, wait out storm hours, and one load in ten never arrives. Four plans meet the same luck 20 times.

![Villages below reserve and litres people went without, for four plans after the well drops](docs/figures/simcurves.svg)

It runs as a background job. The page gets a job number at once and asks for progress. It never reads the simulator's true levels.

### Ledger

[`ledger.py`](backend/app/engine/ledger.py). Each bill, call, verdict and decision is stored with a SHA-256 fingerprint of the entry before it. Change an old entry and every fingerprint after it stops matching. You can try this in [Outcomes and audit](https://jalsakshi.vercel.app/outcomes), on a copy.

## The eight checks

| | Check | The question | Fails when | Can hold a bill alone |
|---|---|---|---|:---:|
| C1 | Is it a tanker | What is the registration recorded as | It is a motorcycle, a car or anything else | Yes |
| C2 | Can a road reach it | Is there a mapped road | None joins them, or the nearest is over 1 km away | Yes |
| C3 | Is the time possible | Was there time to fill, drive and empty | It took under 80% of the time needed | Yes |
| C4 | One place at a time | Is this tanker on another trip | Two trips overlap | Yes |
| C5 | Did the well give it | Do the day's bills match the well meter | Bills exceed the meter by over 5% | No |
| C6 | Was the road open | Was a storm closure in force | The trip claims those hours | Yes |
| C7 | What the village says | Did a resident see the tanker | A clear "no" | Yes |
| C8 | Does the level fit | Does the tank look like it was filled | "A little" water within 6 hours of a big load | Yes |

C8 stays silent when one load is under 40% of the tank, because the level could not show it. The code is in [`checks.py`](backend/app/engine/checks.py).

```mermaid
stateDiagram-v2
  [*] --> Filed: trip billed
  Filed --> Held: C1, C2, C3, C4 or C6 fails
  Filed --> Waiting: paper is possible
  Waiting --> Waiting: missed call or unclear answer
  Waiting --> Cleared: resident says yes and the level fits
  Waiting --> Held: resident says no, or the level does not fit
  Waiting --> Engineer: no clear answer after three tries
  Held --> Engineer: every held bill
  Engineer --> Cleared: clears it, with a note
  Engineer --> Held: keeps it for a check
  Cleared --> [*]
```

- A missed call never holds a payment. After three tries the engineer decides.
- An answer below 0.7 confidence counts as unclear, so a mumble leads to another call.
- If two residents disagree, the bill goes to the engineer.
- The words on screen are "Held for a check". A hold asks someone to look and accuses nobody.

The demo opens with 15 bills: 7 cleared, 3 waiting and 5 held. One of the held bills belongs to an honest trip, whose tanker was also billed somewhere else at the same time. We left it in, because that will happen.

## The village call

The script is fixed in [`call.py`](backend/app/voice/call.py). No model writes anything the resident hears.

| Step | Hindi | English | Keys |
|---|---|---|---|
| Arrived | नमस्ते, जल साक्षी से बोल रहे हैं। क्या आज आपके गाँव में पानी का टैंकर आया? | Hello, this is JAL SAKSHI. Did a water tanker come to your village today? | 1 yes, 2 no |
| Level | अभी गाँव की टंकी में कितना पानी है: पूरा, आधा, या थोड़ा? | How much water is in the village tank now: full, half or a little? | 1, 2, 3 |
| Clean, only if it came | क्या पानी पीने लायक साफ़ है? | Is the water clean enough to drink? | 1 yes, 2 no |
| Confirm | आपने कहा: टैंकर नहीं आया, और टंकी में थोड़ा पानी है. सही है? | You said: the tanker did not come, and the tank has a little water. Is that right? | 1 yes, 2 no |
| End | धन्यवाद। आपका जवाब दर्ज हो गया। | Thank you. Your answer is recorded. | |

### What Sarvam does here

| Product | What it does | Why this one | Code |
|---|---|---|---|
| Saaras v4, v3 as backup | Turns a spoken Hindi reply into text | Built for Indian languages and accents | [`sarvam.py`](backend/app/voice/sarvam.py) |
| Prism | Reads every reply first: yes, no or unsure, with a probability | Returns a choice and a number, and handled angry and Marwari style wording best | [`turn.py`](backend/app/voice/turn.py) |
| Bulbul v4 Flash | Recorded the 18 call prompts, and speaks the engineer's answers | The prompts are saved as files, so a call starts at once | [`render_prompts.py`](scripts/render_prompts.py) |
| 105B | Reads a reply that Prism and our own parser could not settle | It weighs the whole sentence, which helps with angry or indirect replies | [`turn.py`](backend/app/voice/turn.py) |
| 105B | Also works out which lookup an engineer's question needs, when word matching cannot tell | Engineers mix Hindi and English in one question | [`assistant.py`](backend/app/voice/assistant.py) |

A villager may say yes or no in many ways: "the driver emptied it and left", "we are still watching the road", "are you joking?". So three readers stand behind each answer:

1. **Prism** reads the reply. If it is at least 70 percent sure, its answer stands.
2. **Our own parser** looks for the words we know: 69 forms of yes, 23 of no and 76 that mean doubt, a question or another day, in Hindi, Hinglish and some Marwari. The Marwari forms are not yet tested with speakers.
3. **Sarvam 105B** reads what is still open. Its answer counts only when Prism or the parser points the same way, or when Prism could not be reached and the parser had no view.

If a doubt remains, the question is asked again. The app reads the words, not the tone of voice.

Four details took the most work:

- **People answer the phone with "yes".** "हाँ जी, बोलिए" means "yes, go ahead". Prism was 84 percent sure it meant that the tanker came. A small guard now catches greetings, and "it came yesterday".
- **Prism prefers what it sees first.** The order of the options shifts its answer. We ask twice, with the options in both orders, and average the probabilities.
- **"No" is the expensive mistake.** A wrong "no" holds an honest driver's pay. Mixed or doubtful replies are asked again, and the resident confirms a summary before anything counts.
- **Many people cannot read the screen.** Each question has large picture keys, a full tank, a half tank and a nearly empty one, and every line can be played again.

The engineer can also hold a button and ask things like "Lanela mein kitna paani hai?" or "Why is B-02 held?". Code looks up the facts and writes the answer. If asked to approve or pay, it says that a person has to press the button.

Recordings are sent to Sarvam to become text, and we do not keep them. Contact numbers in the demo are masked and made up.

### If something fails

| What fails | What happens |
|---|---|
| Microphone refused or missing | The picture keys finish the call |
| Speech to text is down | The keys are offered at once, and it does not count as a failed try |
| Prism is down | Our parser decides, then 105B, and anything doubtful is asked again |
| Every Sarvam service is down | The prompts are recorded files, so the call still works by keys |
| 105B is down | A reply that only 105B could settle is asked again. For the engineer's questions, word matching picks the lookup |
| The phone loses its connection | The page says so and carries on from the same question |
| Today's weather cannot be fetched | The app says so and uses the recorded week |
| No map server | Nothing changes, because the roads are in this repository |
| The server restarts | The app starts a new demo session |

## What it costs

This is a model with stated assumptions. No customer has paid for it. The sheet behind it is chapter 13 of the [dossier](https://jalsakshi.vercel.app/research).

We would charge ₹20 for each checked trip. In the base case ₹9.22 goes on calls:

```mermaid
%%{init: {"themeVariables": {"pie1": "#2B4A9B", "pie2": "#0F7C86", "pie3": "#A62B32", "pie4": "#8A5A12", "pie5": "#5A6478", "pie6": "#141E3C", "pieSectionTextColor": "#FFFFFF", "pieStrokeColor": "#FFFFFF", "pieOuterStrokeWidth": "0px", "pieOpacity": "1"}}}%%
pie showData
  title Where ₹20 goes on one checked trip
  "Left for team, cloud and support" : 10.78
  "Voice agent, answered calls" : 6.13
  "Phone line and failed attempts" : 3.09
```

| | Bear | Base | Bull |
|---|---|---|---|
| Calls answered, per attempt | 30% | 40% | 50% |
| Call cost of a trip | ₹11.72 | ₹9.22 | ₹6.73 |
| Contribution of a trip | ₹8.28 | ₹10.78 | ₹13.27 |
| Team | 3 people | 2 people | 2 people |
| Checked trips a year to cover the team | 2.29 lakh | 1.20 lakh | 0.98 lakh |
| Clusters like this one to cover the team | 48 | 25 | 20 |

A cluster is about 4,800 trips a season. One district does not pay for a team.

A department breaks even when the checks stop this many false trips in every 100:

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "False trips to stop in every 100 to cover ₹20 a check"
  x-axis "Price of one tanker trip, ₹" ["500", "1,000", "1,500", "2,000", "2,500"]
  y-axis "Trips in 100" 0 --> 5
  bar [4.0, 2.0, 1.3, 1.0, 0.8]
```

This is a break-even and says nothing about how many false trips exist. Talk time moves the cost most:

![Call cost of one confirmed trip as four inputs change](docs/figures/tornado.svg)

## What is real and what is simulated

| Real | Simulated |
|---|---|
| Village, well and road positions (OpenStreetMap) | Tank levels, daily demand, people in two villages with no census figure |
| Modelled weather for a week when storms were reported (Open-Meteo) | The tankers, the drivers, every trip bill and every sensor or field reading |
| Dust reports from Jaisalmer airport | The false trips, which we planted |
| Tanker prices, as reported by Down To Earth, 12 December 2026 | Safe pumping limits for the three wells |
| Hindi speech in and out, by live calls to Sarvam | The phone line: the call runs in a browser, not over a telephone network |

### State of each part

🟢 works and is tested &nbsp; 🟡 partly &nbsp; 🔴 a known gap

| Part | Built | Automatic tests | Live | Tested with real people or data |
|---|:---:|:---:|:---:|---|
| Water estimate and 72 hour forecast | 🟢 | 🟢 | 🟢 | 🔴 No real tank to compare with |
| Storm hours | 🟢 | 🟢 | 🟢 | 🟡 31 airport dust days |
| Road search | 🟢 | 🟢 | 🟢 | 🟡 Real map, assumed speeds |
| Three day plan, replanning, simulation | 🟢 | 🟢 | 🟢 | 🔴 Simulated district |
| Recommendations and approvals | 🟢 | 🟢 | 🟢 | 🔴 No engineer has used them |
| Database with replay | 🟢 | 🟢 SQLite and PostGIS | 🟡 A temporary file | 🔴 No lasting data |
| Sensor, meter or GPS feed | 🔴 | 🔴 | 🔴 | 🔴 Readings are typed in or simulated |
| Eight checks | 🟢 | 🟢 | 🟢 | 🔴 False trips we planted |
| Village call, picture keys | 🟢 | 🟢 | 🟢 | 🔴 No resident has used it |
| Village call, voice | 🟢 | 🟡 40 typed, 20 spoken replies | 🟢 | 🔴 One speaker, no resident yet |
| Telephone line | 🔴 | 🔴 | 🔴 | 🔴 The call runs in a browser |

## Run it

You need Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node 22 or later. The Sarvam key is optional. Without it, calls work by picture keys.

```bash
git clone https://github.com/harshkawatra11/jal-sakshi.git
cd jal-sakshi/backend
cp .env.example .env        # add SARVAM_API_KEY if you have one
uv sync
uv run --env-file .env uvicorn app.main:app --port 8000
```

In a second terminal:

```bash
cd jal-sakshi/web
npm install
npm run dev                 # http://localhost:3000
```

### Settings

| Variable | Where | Needed | What it does |
|---|---|---|---|
| `SARVAM_API_KEY` | `backend/.env`, or Secret Manager when hosted | No | Turns on speech |
| `WEB_ORIGIN` | Backend | When hosted | The web addresses allowed to call the service |
| `DATABASE_URL` | Backend | No | A SQLite file or PostgreSQL. Kept in memory if empty |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Backend | No | Where to send traces |
| `VOICE_DAILY_MAX` | Backend | No | Voice turns a day across all visitors, 600 by default |
| `NEXT_PUBLIC_API_URL` | Web | For a build | The address of the service |
| `BASE_URL` | End-to-end tests | No | Runs the tests against a hosted site |

### What is in the repository

```text
jal-sakshi/
├── backend/
│   ├── app/
│   │   ├── engine/     state, forecast, allocation, replanning, simulation, decisions, checks, ledger
│   │   ├── db/         fifteen tables, and rebuilding a district from its events
│   │   ├── voice/      call script, one turn, word list, Sarvam, assistant
│   │   ├── api/        routes, sessions, limits
│   │   └── main.py
│   ├── migrations/     Alembic
│   ├── data/           roads, places, census, weather, airport reports, results
│   ├── evals/          the scripts behind every number in Results
│   └── tests/          373 tests
├── web/
│   ├── src/app/        pages
│   ├── src/components/ six screens, map, charts, phone call
│   ├── src/lib/        API client, microphone, WAV, words
│   ├── e2e/            13 browser tests
│   └── DESIGN.md       colours, type and layout rules
├── scripts/            fetch the data, train the dust model, record the prompts
├── docs/               images in this file
└── docker-compose.yml  PostgreSQL with PostGIS
```

<details>
<summary><b>API routes</b></summary>

| Method and path | What it does |
|---|---|
| `GET /api/health` | Is the service up, and is voice on |
| `POST /api/sessions` | Start a demo, on the recorded week or on today's forecast |
| `GET /api/s/{sid}` | The whole state, or "no change" if you already have it |
| `POST /api/s/{sid}/tick` | Move the clock 1 to 24 hours |
| `POST /api/s/{sid}/plan` | Plan trips |
| `POST /api/s/{sid}/plan/{trip}/approve` | Approve one trip |
| `POST /api/s/{sid}/plan/approve` | Approve the trips on screen |
| `POST` and `DELETE /api/s/{sid}/warnings` | Mark or clear a storm warning |
| `POST /api/s/{sid}/wells/{well}/power` | Switch a well's power |
| `GET /api/s/{sid}/bills/{bill}` | One bill with its eight checks |
| `POST /api/s/{sid}/bills/{bill}/decide` | Clear or hold, with a note |
| `POST /api/s/{sid}/bills/{bill}/missed` | Record that nobody answered |
| `POST /api/s/{sid}/calls` | Start a village call |
| `GET /api/s/{sid}/calls/{call}` | The current question |
| `POST /api/s/{sid}/calls/{call}/say` | A reply: audio, text or a key |
| `POST /api/s/{sid}/ask` | The engineer's question |
| `GET /api/s/{sid}/ledger` | The chain, and where it breaks |
| `POST /api/s/{sid}/ledger/tamper` | Change an entry in a copy |
| `POST /api/lab` | Run 14 days both ways |
| `GET /api/roads`, `GET /api/method` | Roads for the map, assumptions and results |

The console adds these, under `/api/s/{sid}`:

| Method and path | What it does |
|---|---|
| `GET /district/state` | The versioned picture of the district |
| `GET /villages/{village}/forecast` | One village for 72 hours, with its demand and readings |
| `POST /observations` | Add a reading with its source |
| `POST /plans/generate` | Make a new version of the plan |
| `GET /plans/{version}` | Read any version |
| `POST /plans/{version}/approve` and `/reject` | Decide on a plan |
| `POST /recommendations/{rec}` | Approve or refuse one recommendation |
| `POST /operations/events` and `/{event}/resolve` | Report a failure, or say it is over |
| `POST /operations/replan` | Plan again for what is affected |
| `GET /operations/exceptions` | Open problems |
| `POST /simulations` | Start a 72 hour simulation, returns a job number |
| `GET /simulations/{run}` | Progress and result |
| `GET /stream` | Changes as server sent events. Our own screens ask at intervals instead |

Replies never include the simulator's answer key, that is, which bills are false and how much water a tank truly holds. A test checks this. Audio is limited to 1 MB and 25 seconds, and a session to 30 voice turns.

</details>

### Tests

```bash
cd backend && uv run ruff check . && uv run pytest -q -n 4
cd web && npm run lint && npm run typecheck && npm test && npm run e2e
```

| Suite | Count | What it covers |
|---|:---:|---|
| pytest | 373 | Engine, planner, replanning, simulation, database replay, API, call script, assistant. No test calls Sarvam. One needs PostgreSQL and is skipped without it |
| Vitest | 31 | WAV writing, call screen states, chart maths, wording |
| Playwright | 13 | The whole demo path with a second browser as the phone, all six screens, and no scrolling or cut text at four screen sizes |

The database tests also run on PostGIS:

```bash
docker compose up -d db
cd backend && TEST_DATABASE_URL=postgresql+psycopg://jal:local-only@localhost:55432/jal_sakshi uv run pytest -q tests/ops/test_store.py
```

### Repeat the results

Run these from `backend`:

```bash
uv run python evals/eval_checks.py        # which check catches what
uv run python evals/eval_lab.py           # 14 days, rota against ours, three planners, and timing
uv run python evals/eval_forecast.py      # 2,200 forecasts against the simulator's levels
uv run python evals/eval_dust.py          # gust rule against the model
uv run python evals/eval_sensitivity.py   # one assumption at a time
uv run python -m evals.eval_voice         # typed Hindi replies, needs a Sarvam key
uv run python -m evals.eval_voice --cases evals/voice_spoken.json   # what Sarvam heard in the 20 recordings
```

### Deploy

The service runs on Cloud Run and the web app on Vercel. Keep one instance, because open sessions live in its memory.

```bash
gcloud run deploy jal-sakshi-api --source backend --region asia-south1 \
  --allow-unauthenticated --max-instances 1 \
  --set-secrets SARVAM_API_KEY=<secret>:latest \
  --set-env-vars WEB_ORIGIN=https://<your-web-address>
```

On Vercel, set the root folder to `web` and `NEXT_PUBLIC_API_URL` to the address Cloud Run prints. Each push to `main` then builds and publishes the web app.

## Limits

- The estimate is only as good as the demand figures and the calls behind it.
- A village where nobody answers is our weak point. If 30% of calls are completed, the perfect paper trips we catch fall from 78% to 58%.
- No sensor, meter or tanker sends data to the console. Readings are typed in, spoken on a call, or simulated.
- The forecast is tested against our own simulator, which shares its demand formula. Real error will be larger.
- The public site keeps its records in a temporary file. There is no login.
- About 13 bills a day need the engineer, for 8 tankers. That is real work, and a held bill hurts an honest driver.
- Two people can agree on a lie. Contacts are picked at random, which makes it harder but not impossible.
- Someone who can rewrite the whole ledger can recompute it. A real rollout must publish the last hash each day.
- A resident can taste salt and see mud. Nobody can taste fluoride or nitrate, so "clean" is an opinion and a well still needs a laboratory test.
- Marwari is untested, and many people in this district speak it.
- Keeping a well under a daily limit protects that village's source. Irrigation takes most of Jaisalmer's groundwater, and this does nothing about that.

### What a real pilot needs

```mermaid
flowchart LR
  A["Telephone line<br/>registered caller, consent list"] --> B["Marwari and real voices<br/>tested before any bill is held"]
  B --> C["Listen only<br/>calls made, every bill still paid"]
  C --> D{"Do people answer,<br/>and correctly?"}
  D -- no --> E["Stop"]
  D -- yes --> F["Holds switched on<br/>with a time limit to settle each one"]
  F --> G["Last ledger hash<br/>published every day"]
  G ~~~ Z["........................"]
  classDef gap fill:transparent,stroke:transparent,color:transparent
  class Z gap
```

## Further reading

- [Research dossier](https://jalsakshi.vercel.app/research), 130 pages with 106 sources: the need, how tanker water goes missing, evidence for phone checks, the console, method, results, privacy and call rules, money and rollout.
- [Demo video](https://jalsakshi.vercel.app/video), three minutes and twenty seconds with captions.
- [Method page](https://jalsakshi.vercel.app/method), every assumption with its value.

## Credits

All code in this repository was written during the event, starting 26 December 2026. We used lessons from earlier projects, not their code.

Place and road data © OpenStreetMap contributors (ODbL). Weather from Open-Meteo.com (CC BY 4.0). Airport reports from the Iowa Environmental Mesonet. Speech and language by Sarvam AI. Arrakis, sietch, spice and sandworm come from Frank Herbert's Dune. Code under the [MIT licence](LICENSE).

[dte]: https://www.downtoearth.org.in/water/in-rajasthans-thar-drought-comes-with-a-steep-price-for-water
[cgwb]: https://cgwb.gov.in/GWRA/GWRA_2025.pdf
[trib1]: https://www.tribuneindia.com/news/himachal/vigilance-registers-fir-in-theog-water-supply-scam
[trib2]: https://www.tribuneindia.com/news/himachal/scam-unearthed-in-shimlas-theog-on-papers-tankers-fetched-water-with-govt-cars-bikes-number
[cag]: https://cag.gov.in/uploads/download_audit_report/2025/Chapter-3-069c286e6181ab8.10276853.pdf
[aej]: https://econweb.ucsd.edu/~pniehaus/papers/HFM.pdf
