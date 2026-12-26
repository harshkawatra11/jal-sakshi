# JAL SAKSHI

**Warns before a desert village runs out of water, sends a tanker around the storm, then phones the village to check that the water came.**

Built by Team IdeaForge for Dunesday (IGDTUW), Track 2, Arrakis Pulse.

- Live app: https://jalsakshi.vercel.app
- Demo video, three minutes: https://jalsakshi.vercel.app/video
- Research dossier, 45 pages, 76 sources: https://jalsakshi.vercel.app/research

![Control room with the Lanela bill held after a resident said no tanker came](docs/control-room.png)

## Try it in 90 seconds

1. Open the [control room](https://jalsakshi.vercel.app/control). It is 29 May 2026, 17:00, in Jaisalmer. Lanela has about 19 hours of water left.
2. Press **Plan tanker trips**. Trips are placed around the windy hours. Read a reason and approve one.
3. Open **Bills**. A motorcycle billed as a tanker is already held, with the reason.
4. Open bill **B-15**, Baramsar to Lanela. On paper it is fine: vehicle, road, time and well meter all pass.
5. Press **Call the village** and scan the code with a phone. Answer in Hindi, or press the pictures.
6. Say the tanker did not come and the tank has little water. The bill turns to **Held for a check**, and Lanela's estimate drops from 19 hours to about 14.

One answer did two jobs. It stopped a payment and corrected a water level that nobody measures.

![The village call on a phone: answering, speaking, picture keys, lost connection and microphone off](docs/village-call.png)

## The loop

| Step | Who acts | What happens |
|---|---|---|
| Warn | System | Estimates the water left in each village and when it runs out |
| Plan | System | Picks well, tanker, road and hour around storms and pumping limits |
| Approve | District engineer | Reads the reason, then approves or holds back |
| Deliver | Driver | Fills, drives, empties. The trip is logged |
| Ask | Voice agent and a resident | Did it come, how full is the tank, is it clean |
| Pay or hold | District engineer | Matching trips are cleared, others held with the reason |

Models listen and suggest, arithmetic decides, a person approves.

## How it answers Track 2

| The brief asks for | In the story | In JAL SAKSHI |
|---|---|---|
| Resource extraction | Spice | Which tubewell to pump, never above its daily limit |
| Environmental threat prediction | Sandworm | Windy hours by road, and storm warnings the engineer marks |
| Smart water management | Water reserves | Hours of water left in each village, and the tanker plan |
| Fraud detection | Sabotaged ledgers | Eight checks on every trip bill, two of them by asking the village |

The **Arrakis names** switch in the header relabels the whole app for the theme. The data and the engine stay the same.

## What is real and what is simulated

| Real | Simulated |
|---|---|
| Village, well and road positions (OpenStreetMap) | Tank levels, daily demand, people in two villages with no census figure |
| Modelled weather for a week when storms were reported (Open-Meteo) | The tankers, the drivers and every trip bill |
| Dust reports from Jaisalmer airport | The false trips, which we planted |
| Tanker prices, as reported by Down To Earth, 12 December 2026 | Safe pumping limits for the three wells |
| Hindi speech in and out, by live calls to Sarvam | The phone line: the call runs in a browser, not over a telephone network |

This is a student prototype. No department uses it, and we claim no tanker fraud in Jaisalmer.

## Results

All of these come from a simulated district with false trips we planted, measured on 26 December 2026. They do not show what would happen in a real district.

| Question | Result |
|---|---|
| Village-days without water, 14 days, 20 seeds, out of 308 | Fixed rota 46, our planner without calls 43, JAL SAKSHI 27 |
| False trips caught | Paper checks 34%, with roads and time 67%, with the well meter 83%, with the village call 95% |
| A false trip with perfect paper | 12% caught without the call, 78% with it |
| Honest trips made to wait | 13%. About 13 bills a day need the engineer |
| Typed Hindi replies, 40 cases | 30 right, 0 wrong, 10 asked again. Two word rules were changed after seeing these cases |
| Time to plan 22 villages | 0.2 seconds at the 95th percentile |

What did not work:

- Our first rules held 37% of honest trips. We found three wrong rules and corrected them.
- A small model for dust days beat a plain gust rule in only one of two years, so the gust rule ships.
- A village where nobody answers is our weak point. At 30% of calls completed, the perfect paper trips caught fall to 58%.
- No recorded human voices have been scored yet.

## How it is built

```mermaid
flowchart LR
  V[Resident's phone] --> W[Next.js web app on Vercel]
  E[Engineer's laptop] --> W
  W <--> S[FastAPI service on Cloud Run]
  S --> T[Tank estimate, Kalman filter]
  S --> D[Storm level by hour, gust rule]
  S --> R[A* on 3,002 km of real road]
  S --> P[Tanker plan, HiGHS integer solver]
  S --> C[Eight checks on each bill]
  S --> L[Hash-chained ledger]
  S <--> A[Sarvam: Saaras, Prism, Bulbul]
```

With no microphone, the picture keys work. With no Sarvam, a word list decides. With no map server, the map still draws, because the roads are in this repository.

Each demo session lives in the memory of one server process. A restart ends the session and the app starts a new one.

## Run it

You need Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node 22 or later. The Sarvam key is optional.

```bash
cd backend
cp .env.example .env        # add SARVAM_API_KEY if you have one
uv sync
uv run --env-file .env uvicorn app.main:app --port 8000
```

```bash
cd web
npm install
npm run dev                 # http://localhost:3000
```

Checks:

```bash
cd backend && uv run ruff check . && uv run pytest -q -n 4
cd web && npm run lint && npm run typecheck && npm test && npm run e2e
```

Repeat the results from `backend`: `uv run python evals/eval_checks.py`, and the same for `eval_lab`, `eval_dust` and `eval_voice`. They write to `backend/data/eval.json`. `eval_sensitivity` moves one assumption at a time and writes `backend/data/sensitivity.json`.

## Limits

- The estimate is only as good as the demand figures and the calls behind it.
- A contact can lie. Contacts are picked at random and a "no" is checked with a second resident, but two people can agree on a lie.
- Someone who can rewrite the whole ledger can recompute it. A real rollout must publish the last hash each day.
- Marwari is untested.
- A real service needs a telephone line, written consent and a rule for how fast a held bill is settled.

## Credits

All code in this repository was written during the event, starting 26 December 2026. We used lessons from earlier projects, not their code.

Place and road data © OpenStreetMap contributors (ODbL). Weather from Open-Meteo.com (CC BY 4.0). Airport reports from the Iowa Environmental Mesonet. Code under the MIT licence.
