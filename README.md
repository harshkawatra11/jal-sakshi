<div align="center">

# JAL SAKSHI

*जल साक्षी: the water witness. It warns before a desert village runs out of water, sends a tanker around the storm, then phones the village to check that the water came.*

[![Live app](https://img.shields.io/badge/LIVE_APP-jalsakshi.vercel.app-2B4A9B?style=for-the-badge)](https://jalsakshi.vercel.app)
[![Demo video](https://img.shields.io/badge/DEMO_VIDEO-3_minutes-A62B32?style=for-the-badge)](https://jalsakshi.vercel.app/video)
[![Research](https://img.shields.io/badge/RESEARCH-45_pages,_76_sources-0F7C86?style=for-the-badge)](https://jalsakshi.vercel.app/research)

![Saaras](https://img.shields.io/badge/Sarvam-Saaras_v4-141E3C)
![Prism](https://img.shields.io/badge/Sarvam-Prism-141E3C)
![Bulbul](https://img.shields.io/badge/Sarvam-Bulbul_v4_Flash-141E3C)
![105B](https://img.shields.io/badge/Sarvam-105B-141E3C)
![Python](https://img.shields.io/badge/Python-3.12-2B4A9B)
![Next.js](https://img.shields.io/badge/Next.js-16-2B4A9B)
![Backend tests](https://img.shields.io/badge/backend_tests-301_passing-0F7C86)
![Web tests](https://img.shields.io/badge/web_tests-24_unit,_6_end_to_end-0F7C86)
[![Licence](https://img.shields.io/badge/licence-MIT-D9A441)](LICENSE)

[Try it](#try-it-in-90-seconds) &middot;
[The problem](#the-problem-in-numbers) &middot;
[The loop](#the-loop) &middot;
[Results](#results) &middot;
[Architecture](#architecture) &middot;
[The engine](#the-engine-part-by-part) &middot;
[Eight checks](#the-eight-checks) &middot;
[Voice](#the-village-call) &middot;
[Every page](#every-page) &middot;
[Cost](#what-it-costs) &middot;
[Run it](#run-it) &middot;
[Limits](#limits)

</div>

---

It is 29 May 2026, five in the evening, near Jaisalmer. The village of Lanela has about 19 hours of water left. A bill on the engineer's screen says a tanker brought 5,000 litres there at two o'clock.

The bill looks right. The vehicle is a tanker, a road joins the well to the village, the trip took long enough, and the well meter agrees. An office has no reason to refuse it.

JAL SAKSHI calls a resident of Lanela and asks in Hindi whether the tanker came. The resident says no, and that there is only a little water in the tank. Two things change on the engineer's screen:

1. The bill moves to **Held for a check**, so ₹1,700 is not paid yet.
2. The estimate for Lanela drops from 19 hours to about 14, so the next plan starts from a level closer to the truth.

No village here has a water level sensor. The phone call confirms the delivery and also corrects the water estimate.

![The Lanela bill held after a resident said no tanker came. The estimate for Lanela now reads 14 hours.](docs/screens/held.png)

> **Simulated data.** The tankers, drivers, bills, tank levels and false trips in this app are made up, and the call runs in a phone browser. Places, roads, airport dust reports and tanker prices are real. No department uses this, and we claim no tanker fraud in Jaisalmer. The [full list](#what-is-real-and-what-is-simulated) is below.

Built by Team IdeaForge for Dunesday (IGDTUW), Track 2, Arrakis Pulse.

## Try it in 90 seconds

1. Open the [control room](https://jalsakshi.vercel.app/control). It is 29 May 2026, 17:00. Lanela has about 19 hours of water.
2. Press **Plan tanker trips**. Trips are placed around the windy hours. Read a reason and approve one.
3. Open **Bills**. A motorcycle billed as a tanker is already held, with the reason.
4. Open bill **B-15**, Baramsar to Lanela. Vehicle, road, time and well meter all pass.
5. Press **Call the village** and scan the code with a phone. Answer in Hindi, or press the pictures.
6. Say the tanker did not come and the tank has little water. The laptop shows the bill held and the estimate drop.

The first load can take several seconds, because the server sleeps when nobody is using it.

![One call in four screens: answer, did the tanker come, how much water is left, is that right](docs/screens/call-four-steps.png)

## A map of the project

```mermaid
%%{init: {"themeVariables": {"cScale0": "#2B4A9B", "cScaleLabel0": "#FFFFFF", "cScaleInv0": "#2B4A9B", "cScale1": "#0F7C86", "cScaleLabel1": "#FFFFFF", "cScaleInv1": "#0F7C86", "cScale2": "#8A5A12", "cScaleLabel2": "#FFFFFF", "cScaleInv2": "#8A5A12", "cScale3": "#A62B32", "cScaleLabel3": "#FFFFFF", "cScaleInv3": "#A62B32", "cScale4": "#5A6478", "cScaleLabel4": "#FFFFFF", "cScaleInv4": "#5A6478", "cScale5": "#22315E", "cScaleLabel5": "#FFFFFF", "cScaleInv5": "#22315E", "cScale6": "#2B4A9B", "cScaleLabel6": "#FFFFFF", "cScaleInv6": "#2B4A9B", "cScale7": "#0F7C86", "cScaleLabel7": "#FFFFFF", "cScaleInv7": "#0F7C86", "cScale8": "#8A5A12", "cScaleLabel8": "#FFFFFF", "cScaleInv8": "#8A5A12", "cScale9": "#A62B32", "cScaleLabel9": "#FFFFFF", "cScaleInv9": "#A62B32", "cScale10": "#5A6478", "cScaleLabel10": "#FFFFFF", "cScaleInv10": "#5A6478", "cScale11": "#22315E", "cScaleLabel11": "#FFFFFF", "cScaleInv11": "#22315E", "git0": "#141E3C", "gitBranchLabel0": "#FFFFFF"}}}%%
mindmap
  root((JAL SAKSHI))
    Warn
      Water left in 22 villages
      Error band on every estimate
      Chance of running dry in 48 hours
    Plan
      3 wells, each with a daily limit
      8 tankers
      3,002 km of real roads
      Windy hours avoided
    Approve
      A written reason for every trip
      Engineer approves or holds back
    Deliver
      Trip record
      Well meter reading
    Ask
      Hindi call
      Picture keys for people who cannot read
      Did it come
      How full is the tank
      Is it clean
    Pay or hold
      Eight checks
      A person decides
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
  W["1 Warn<br/>water left, by village"] --> P["2 Plan<br/>well, tanker, road, hour"]
  P --> A["3 Approve<br/>engineer reads the reason"]
  A --> D["4 Deliver<br/>trip is logged"]
  D --> K["5 Ask<br/>resident answers a call"]
  K --> H["6 Pay or hold<br/>engineer has the last word"]
  K -. "tank level heard on the call" .-> W
  H -. "held water is not counted" .-> W
  classDef sys fill:#E9EEFA,stroke:#2B4A9B,color:#141E3C
  classDef person fill:#FBF0D6,stroke:#D9A441,color:#141E3C
  classDef voice fill:#DDF1F2,stroke:#0F7C86,color:#141E3C
  class W,P sys
  class A,D,H person
  class K voice
```

Blue steps are done by the system, yellow by a person, and teal by the voice agent and a resident together.

| Step | Who acts | What happens |
|---|---|---|
| Warn | System | Estimates the water left in each village and when it runs out |
| Plan | System | Picks well, tanker, road and hour around storms and pumping limits |
| Approve | District engineer | Reads the reason, then approves or holds back |
| Deliver | Driver | Fills, drives, empties. The trip is logged |
| Ask | Voice agent and a resident | Did it come, how full is the tank, is it clean |
| Pay or hold | District engineer | Matching trips are cleared, others held with the reason |

### What the system decides and what it only suggests

Models listen and suggest, arithmetic decides, a person approves.

| Question | Arithmetic in code | Language or speech model | Person |
|---|---|---|---|
| How much water is left | Decides | Never | |
| Which well, tanker, road and hour | Decides | Never | Approves each trip |
| Is a storm hour closed | Decides, by a gust rule | Never | Can mark a warning |
| What did the resident say | Sets the confidence bar at 0.7 | Turns speech into words and words into a choice | Confirms the summary on the call |
| Is this bill cleared or held | Decides, by eight checks | Never | Can overrule, with a note |
| What does the engineer hear back | Writes the sentence from data | Picks the lookup, if word matching cannot | |

## How it answers Track 2

| The brief asks for | In the story | In JAL SAKSHI | Code |
|---|---|---|---|
| Resource extraction | Spice | Which tubewell to pump, never above its daily limit | [`plan.py`](backend/app/engine/plan.py) |
| Environmental threat prediction | Sandworm | Windy hours by road, and storm warnings the engineer marks | [`dust.py`](backend/app/engine/dust.py) |
| Smart water management | Water reserves | Hours of water left in each village, and the tanker plan | [`tank.py`](backend/app/engine/tank.py) |
| Fraud detection | Sabotaged ledgers | Eight checks on every trip bill, two of them by asking the village | [`checks.py`](backend/app/engine/checks.py) |

The **Arrakis names** switch in the header renames the whole app for the theme. Villages become sietches, wells become spice fields and dust storms become sandworms. The data and the engine stay the same.

## Results

These numbers come from a simulated district with false trips we planted, measured on 26 and 27 December 2026. They do not show what would happen in a real one. The raw files are [`eval.json`](backend/data/eval.json) and [`sensitivity.json`](backend/data/sensitivity.json).

### Village-days without water

22 villages over 14 days make 308 village-days. We ran 20 random seeds, with 8 tankers, 2 storm days and 1 false trip in 10. A **fixed rota** visits each village in turn and pays every bill.

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "Village-days without water, out of 308 (mean of 20 seeds)"
  x-axis ["Fixed rota", "Rota that avoids storms", "Our planner, no calls", "JAL SAKSHI"]
  y-axis "Village-days dry" 0 --> 60
  bar [46.0, 46.55, 42.6, 26.65]
```

| Over 14 days | Fixed rota | JAL SAKSHI |
|---|---|---|
| Village-days dry, mean | 46.0 | 26.65 |
| Village-days dry, 5th to 95th percentile | 35.65 to 58.2 | 11.45 to 43.3 |
| Litres delivered per tanker-hour | 1,450 | 2,067 |
| Paid for trips that brought no water | ₹1,29,373 | ₹5,030 |
| Litres pumped above the safe limits | 1,23,750 | 0 |
| Honest money waiting for the engineer | ₹0 | ₹1,30,048 |

The last row is the price of the other rows. The money held on honest trips is about as much as the rota pays for nothing, so held bills have to be settled quickly.

A better planner that believes every bill does little better than the rota. The gain comes from doubting the paper and then asking:

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#8FA8DE", "dataLabelColor": "#0A0A0A"}}, "xyChart": {"showDataLabel": true, "height": 380}}}%%
xychart-beta
  title "Where the gain comes from: village-days dry"
  x-axis ["Fixed rota", "Believes all bills", "Checks, no answers", "Checks and calls"]
  y-axis "Village-days dry" 0 --> 50
  bar [46.0, 45.35, 35.4, 24.5]
```

This second chart uses the faster planner that the app's scenario lab uses, which rounds part loads. That is why its last bar is 24.5 and not 26.65.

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

We moved one assumption at a time and ran all 20 seeds again. The dashed lines mark our base case. The lab's faster planner is used here too.

![Village-days dry for the rota and JAL SAKSHI as six assumptions change](docs/figures/sens.svg)

| Change | Rota | JAL SAKSHI | Village-days saved (95% interval) |
|---|---|---|---|
| Base case | 46.0 | 24.5 | 21.5 (17.4 to 25.6) |
| 4 tankers | 152.9 | 112.8 | 40.2 (34.8 to 45.5) |
| 12 tankers | 10.5 | 4.7 | 5.8 (2.6 to 9.0) |
| No storm days | 36.8 | 3.6 | 33.1 (29.5 to 36.7) |
| **5 storm days in 14** | 67.8 | 63.8 | **4.1 (-1.0 to 9.2), no clear gain** |
| No false trips at all | 34.8 | 9.4 | 25.3 (21.2 to 29.4) |
| 30 false trips in 100 | 84.2 | 69.9 | 14.3 (10.7 to 17.8) |
| 15% of calls completed | 46.0 | 26.4 | 19.7 (15.9 to 23.4) |
| Nobody ever answers | 46.0 | 35.4 | 10.7 (6.6 to 14.7) |

When storms close the roads for five days in fourteen, no plan helps much. Those weeks need water stored in the village before the storm.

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

| Task | Result |
|---|---|
| Plan 22 villages | 0.08 s median, 0.17 s at the 95th percentile |
| Find one route across 4,016 road junctions | 3.7 ms median |
| First plan for 100 villages and 36 tankers | 3.5 s |
| First plan for 300 villages and 109 tankers | 10.5 s, then 0.7 s once the routes are in memory |

### Hindi replies

| Test | Right | Wrong | Asked again |
|---|:---:|:---:|:---:|
| 40 typed replies, Hindi and Hinglish | 30 | 0 | 10 |
| 20 spoken replies, recorded on a phone | 18 | 0 | 2 |

In both sets, every reply that was asked again was an unclear one, where asking again is correct. We changed two word rules after seeing the typed cases. Nothing was changed for the spoken ones.

The spoken test is small. One team member read lines we wrote, and the recordings did not pass through a telephone line. When Prism is switched off and the backup word list decides alone, the same 20 give 17 right, 1 wrong and 2 asked again. The wrong one is serious: "I can't say for sure" was taken as "no".

## What did not work

| What we tried | What happened | What we did |
|---|---|---|
| First version of the check rules | Held 37% of honest trips | Found three wrong rules and fixed them. It is 13% now |
| A small model to predict dust days | Beat a plain gust rule in one year and lost in the other | Shipped the gust rule |
| Open-Meteo's dust reading as a measurement | Read far too high at Jaisalmer on most days | Used it only as a rank, and scored against airport reports |
| Letting the well meter hold a bill | It cannot say which trip from that well is false, so honest bills were held | It now only adds weight to the call |
| Matching the word for "came" | The Hindi for "did not come" contains the word for "came" | Checked "no" first, and sent mixed answers back to be asked again |

## Architecture

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 340}}}%%
flowchart TB
  ENG["Engineer's laptop"] --> WEB
  VIL["Resident's phone"] --> WEB
  WEB["<b>Next.js app on Vercel</b><br/>control room, call, lab, ledger, storm, method<br/>18 recorded Hindi prompts"]
  WEB <-->|"JSON, asked for every 1.5 s"| API
  subgraph RUN["Google Cloud Run, Mumbai, one instance"]
    API["<b>FastAPI routes</b><br/>300 demo sessions at most, in memory"]
    API --> WORLD["<b>Engine, no language model</b><br/>tank.py: water estimate<br/>dust.py: storm level<br/>roads.py: A* search<br/>plan.py: HiGHS solver<br/>checks.py: eight checks<br/>ledger.py: hash chain<br/>lab.py: 14-day comparison"]
    API --> VOICE["<b>Voice</b><br/>call.py: fixed script<br/>turn.py: one reply<br/>keywords.py: word list fallback<br/>assistant.py: engineer's questions"]
  end
  VOICE --> SAR["<b>Sarvam AI</b><br/>Saaras: speech to text<br/>Prism: reply to a choice<br/>105B: picks a lookup<br/>Bulbul: text to speech"]
  DATA[("<b>Files in this repository</b><br/>OpenStreetMap roads and places<br/>Open-Meteo weather<br/>airport dust reports<br/>Census 2011")] --> WORLD
  classDef web fill:#E9EEFA,stroke:#2B4A9B,color:#141E3C
  classDef eng fill:#DDF1F2,stroke:#0F7C86,color:#141E3C
  classDef ext fill:#FBF0D6,stroke:#D9A441,color:#141E3C
  class ENG,VIL,WEB,API web
  class WORLD,VOICE eng
  class SAR,DATA ext
```

Two choices shape everything else.

**One process.** Sessions live in memory, so the service runs as a single instance and the phone and the laptop always reach the same one. There is no database. A restart ends a demo session and the app starts a new one.

**Data is in the repository.** Roads, places, weather and airport reports were fetched once by the scripts in [`scripts`](scripts) and committed. The map draws its own roads, so it needs no tile server.

### One call, from the button to the held bill

```mermaid
sequenceDiagram
  autonumber
  actor E as Engineer
  participant W as Control room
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
  end
  Note over S: Below 0.7 the question is asked again,<br/>then the picture keys are read out
  S-->>R: "How much water is in the tank?"
  R->>S: A little
  S-->>R: "You said the tanker did not come. Is that right?"
  R->>S: Right
  S->>S: Correct the estimate, run eight checks, write the ledger
  W->>S: Anything new?
  S-->>W: Bill held, Lanela 19 h to about 14 h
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
      Anek Latin and Devanagari
      AudioWorklet
        16 kHz mono WAV
    Service
      Python 3.12
      FastAPI
      NumPy
      SciPy HiGHS
      httpx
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
| FastAPI | 22 routes, one service, plain error messages | [`backend/app/api`](backend/app/api) |
| SciPy HiGHS | Decides how many loads each well sends to each village | [`plan.py`](backend/app/engine/plan.py) |
| NumPy | Builds the solver's matrices | [`plan.py`](backend/app/engine/plan.py) |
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

### Water left in a village

[`tank.py`](backend/app/engine/tank.py). Nobody measures the level, so we keep an estimate and how far off it may be. Daily use depends on people, animals, heat, and the share of demand met by pipes and local sources:

$$\text{use} = (55 \times \text{people} + 30 \times \text{animals}) \times (1 - \text{local share}) \times (1 + 0.02 \times \max(0,\ T_{max} - 35))$$

The error grows as time passes. When a resident says "half", a one-number Kalman filter moves the estimate toward half a tank and narrows the error:

$$K = \frac{\sigma^2}{\sigma^2 + r^2} \qquad \text{level} \leftarrow \text{level} + K\,(z - \text{level}) \qquad \sigma^2 \leftarrow (1 - K)\,\sigma^2$$

Here `z` is what the resident said and `r` is 12% of the tank, our guess at how rough a spoken answer is.

![Estimated water over 48 hours with and without a call at hour 24](docs/figures/kalman.svg)

With no deliveries at all, this is how the 22 villages would run dry over three days:

![Hours of water left in each village over 72 hours with no delivery](docs/figures/water_heat.svg)

Water from an unconfirmed bill is not added to the estimate. A bill nobody has confirmed must not make a village look safe.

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

[`plan.py`](backend/app/engine/plan.py) works in two steps.

```mermaid
flowchart LR
  N["Need of each village<br/>3 days of use, less what it has"] --> M
  U["Urgency 1, 2 or 3<br/>from the chance of running dry"] --> M
  L["Daily limit of each well"] --> M
  T["Round trip minutes<br/>from the road search"] --> M
  M["Integer programme, HiGHS<br/>fewest minutes, least unmet need"] --> G["Schedule<br/>driest village first"]
  R["Storm level by hour"] --> G
  F["Free tankers, 05:00 to 20:00"] --> G
  G --> O["Trips with a written reason"]
  G --> X["Loads that must wait,<br/>and what they wait for"]
```

The solver may never pump a well above its limit. If there is too little water or too few tankers, it records the gap instead of hiding it. Every trip then gets a sentence built from the numbers, such as "Lanela has 19 hours of water. Leaving at 17:25 returns before the windy hours in the model from 23:00."

![Litres planned from each well against its daily limit](docs/figures/wells.svg)

### Ledger

[`ledger.py`](backend/app/engine/ledger.py). Each bill, call, verdict and decision is stored with a SHA-256 fingerprint of the entry before it. Change an old entry and every fingerprint after it stops matching. You can try this on the [ledger page](https://jalsakshi.vercel.app/ledger), on a copy.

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
| Prism | Turns the text into yes, no or unsure, with a probability | Returns a choice and a number, so there is nothing to parse | [`turn.py`](backend/app/voice/turn.py) |
| Bulbul v4 Flash | Recorded the 18 call prompts, and speaks the engineer's answers | The prompts are saved as files, so a call starts at once | [`render_prompts.py`](scripts/render_prompts.py) |
| 105B | Works out which lookup an engineer's question needs, when word matching cannot tell | Engineers mix Hindi and English in one question | [`assistant.py`](backend/app/voice/assistant.py) |

Three details took the most work:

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
| Prism is down | A word list decides, and anything doubtful is asked again |
| Every Sarvam service is down | The prompts are recorded files, so the call still works by keys |
| 105B is down | Word matching picks the lookup, and the answer is written by code anyway |
| The phone loses its connection | The page says so and carries on from the same question |
| Today's weather cannot be fetched | The app says so and uses the recorded week |
| No map server | Nothing changes, because the roads are in this repository |
| The server restarts | The app starts a new demo session |

## Every page

| Page | What it is for |
|---|---|
| [`/`](https://jalsakshi.vercel.app) | What the product does, the loop and the sources |
| [`/control`](https://jalsakshi.vercel.app/control) | The engineer's screen: villages by water left, map, plan, bills, wells and a 48-hour strip |
| `/call/...` | The resident's phone, opened from the QR code |
| [`/lab`](https://jalsakshi.vercel.app/lab) | Two maps of the same 14 days, rota against JAL SAKSHI, with four sliders |
| [`/ledger`](https://jalsakshi.vercel.app/ledger) | The hash chain, and a button that breaks a copy of it |
| [`/storm`](https://jalsakshi.vercel.app/storm) | How the gust rule was tested against airport reports |
| [`/method`](https://jalsakshi.vercel.app/method) | What is real, every assumption with its value, results and limits |
| [`/video`](https://jalsakshi.vercel.app/video) | The three-minute film with captions |
| [`/research`](https://jalsakshi.vercel.app/research) | The research dossier, a PDF |

<table>
<tr>
<td width="50%"><img src="docs/screens/plan.png" alt="Control room with planned trips"></td>
<td width="50%"><img src="docs/screens/bills.png" alt="Bills waiting and held"></td>
</tr>
<tr>
<td><sub><b>Plan.</b> 53 trips placed between the windy hours, each with a reason.</sub></td>
<td><sub><b>Bills.</b> Three wait for a call. Five are held, each with a reason.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/bill.png" alt="Bill B-15 before the call"></td>
<td><img src="docs/screens/qr.png" alt="QR code to answer as the resident"></td>
</tr>
<tr>
<td><sub><b>Bill B-15 before the call.</b> Six checks pass and two are not known.</sub></td>
<td><sub><b>Call the village.</b> Any phone can scan and answer.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/wells.png" alt="Wells with litres pumped against the safe limit"></td>
<td><img src="docs/screens/lab.png" alt="Scenario lab on day 9 of 14"></td>
</tr>
<tr>
<td><sub><b>Wells.</b> Pumped and planned litres against each limit. Power can be switched off.</sub></td>
<td><sub><b>Lab.</b> Day 9 of 14 for one seed: 20 dry village-days with the rota, 11 with JAL SAKSHI.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/ledger.png" alt="Ledger with entry 3 changed"></td>
<td><img src="docs/screens/storm.png" alt="Storm page with the gust rule test"></td>
</tr>
<tr>
<td><sub><b>Ledger.</b> Entry 3 changed in a copy. Every later entry now rests on a broken one.</sub></td>
<td><sub><b>Storm.</b> The gust rule, the small model and the month, with ranges.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/method.png" alt="Method page with results and assumptions"></td>
<td><img src="docs/screens/arrakis.png" alt="Control room with Arrakis names"></td>
</tr>
<tr>
<td><sub><b>Method.</b> Results and the assumptions as the code uses them.</sub></td>
<td><sub><b>Arrakis names.</b> Sietches, spice fields and sandworms on the same data.</sub></td>
</tr>
</table>

![The resident's phone: answering, speaking, picture keys, lost connection and microphone off](docs/village-call.png)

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
| Modelled weather for a week when storms were reported (Open-Meteo) | The tankers, the drivers and every trip bill |
| Dust reports from Jaisalmer airport | The false trips, which we planted |
| Tanker prices, as reported by Down To Earth, 12 December 2026 | Safe pumping limits for the three wells |
| Hindi speech in and out, by live calls to Sarvam | The phone line: the call runs in a browser, not over a telephone network |

### State of each part

🟢 works and is tested &nbsp; 🟡 partly &nbsp; 🔴 a known gap

| Part | Built | Automatic tests | Live | Tested with real people or data |
|---|:---:|:---:|:---:|---|
| Water estimate | 🟢 | 🟢 | 🟢 | 🔴 No real tank to compare with |
| Storm hours | 🟢 | 🟢 | 🟢 | 🟡 31 airport dust days |
| Road search | 🟢 | 🟢 | 🟢 | 🟡 Real map, assumed speeds |
| Tanker plan | 🟢 | 🟢 | 🟢 | 🔴 Simulated district |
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
| `VOICE_DAILY_MAX` | Backend | No | Voice turns a day across all visitors, 600 by default |
| `NEXT_PUBLIC_API_URL` | Web | For a build | The address of the service |
| `BASE_URL` | End-to-end tests | No | Runs the tests against a hosted site |

### What is in the repository

```text
jal-sakshi/
├── backend/
│   ├── app/
│   │   ├── engine/     water, storm, roads, plan, checks, ledger, world, lab
│   │   ├── voice/      call script, one turn, word list, Sarvam, assistant
│   │   ├── api/        routes, sessions, limits
│   │   └── main.py
│   ├── data/           roads, places, census, weather, airport reports, results
│   ├── evals/          the scripts behind every number in Results
│   └── tests/          301 tests
├── web/
│   ├── src/app/        pages
│   ├── src/components/ control room, map, phone call
│   ├── src/lib/        API client, microphone, WAV, words
│   └── e2e/            6 browser tests
├── scripts/            fetch the data, train the dust model, record the prompts
└── docs/               images in this file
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

Replies never include the simulator's answer key, that is, which bills are false and how much water a tank truly holds. A test checks this. Audio is limited to 1 MB and 25 seconds, and a session to 30 voice turns.

</details>

### Tests

```bash
cd backend && uv run ruff check . && uv run pytest -q -n 4
cd web && npm run lint && npm run typecheck && npm test && npm run e2e
```

| Suite | Count | What it covers |
|---|:---:|---|
| pytest | 301 | Engine, API, call script, assistant and data files. No test calls Sarvam |
| Vitest | 24 | WAV writing, call screen states, wording |
| Playwright | 6 | Lanela bill to held with a second browser as the phone, plan and approve, lab, ledger, keyboard use, video page |

### Repeat the results

Run these from `backend`:

```bash
uv run python evals/eval_checks.py        # which check catches what
uv run python evals/eval_lab.py           # 14 days, rota against ours, and timing
uv run python evals/eval_dust.py          # gust rule against the model
uv run python evals/eval_sensitivity.py   # one assumption at a time
uv run python -m evals.eval_voice         # typed Hindi replies, needs a Sarvam key
uv run python -m evals.eval_voice --cases evals/voice_spoken.json   # what Sarvam heard in the 20 recordings
```

### Deploy

The service runs on Cloud Run and the web app on Vercel. Keep one instance, because sessions live in memory.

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

- [Research dossier](https://jalsakshi.vercel.app/research), 45 pages with 76 sources: the need, how tanker water goes missing, evidence for phone checks, method, results, privacy and call rules, money and rollout.
- [Demo video](https://jalsakshi.vercel.app/video), three minutes with captions.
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
