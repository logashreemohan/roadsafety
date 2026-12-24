# 🚑 RightTrauma

**The right hospital, the first time.**

Software-only Golden-Hour dispatch and rural triage for ambulance crews, built to work on 2G and offline.

Road Safety Hackathon 2027 (PanIIT Odisha Summit, IIT Madras CoERS) · Theme 3: Emergency Care that Saves Crash Victims

> **Proof of concept.** Not a certified medical device. Hospital data is simulated, and government scheme outputs are schema-ready exports, not live integrations.

---

## The problem

In 2024, Odisha recorded 6,142 deaths in 12,375 road crashes. A crash victim taken to the *nearest* clinic may find no CT scanner, surgeon or blood there. The second transfer can cost the Golden Hour.

## Our solution

1. **Triage** the victim with a few simple questions.
2. **Route** to the best *capable* hospital, considering CT, blood, ICU, ER wait, rain, night and data age. If the trauma centre is over 40 minutes away, stabilise first.
3. **Alert** the hospital by SMS before arrival, and divert if its status changes.

```
EffectiveScore = DriveTime(rain, night) + ERWait + StalenessPenalty + DiversionRisk
```

Lower is better. The routing is deterministic and explainable.

## Features

| Feature | What it does |
|---|---|
| Two-way SMS | Sends alerts, waits for an ACK, escalates if none arrives, queues in dead zones |
| Freshness decay | Penalises old hospital data and warns the crew |
| Surge mode | Spreads multiple victims across hospitals |
| Golden-Hour waterfall | Compares nearest-clinic routing with RightTrauma |
| Policy packet | TPL badge, PM-RAHAT notice, Rah-Veer receipt, eDAR JSON |
| Seeded benchmarks | Replayable scenarios with 95% confidence intervals and failure cases |
| English / Odia pictograms | Triage with minimal reading |
| EMT clinical mode | Extra risk flags and Shock Index (HR ÷ SBP) |
| Coverage gap map | Shows weak stretches of NH-16 on monsoon nights |

## Tech stack

- **Frontend:** HTML, CSS, JavaScript (no build step)
- **Maps and routing:** Leaflet, OpenStreetMap, OSRM, Overpass
- **Backend:** Python REST API
- **Benchmarking:** Python

## Getting started

```bash
git clone <your-repo-url>
cd righttrauma
python server.py
```

Then open the address shown in the terminal, or open `index.html` directly to use the offline fallback.

## Try the demo

1. Run a dispatch and note the chosen hospital.
2. Send this heartbeat from the Hospital Control Board to report that its CT is down (change `AIIMS` if needed):
   ```
   HB|AIIMS|CT0|NS1|BLD2|ICU1|W35
   ```
3. Watch the ambulance divert.
4. Switch to **Dead Zone**, send an alert, then switch back to **2G** to see the queue flush.

Replay a scenario by adding this to the app URL:

```
?seed=20261226&rain=1&night=1&stale=0.25
```

## SMS formats

| Message | Example |
|---|---|
| Dispatch alert | `RT1\|L1\|20.23,85.81\|28m\|TO\|CT,BLD\|#482` |
| Hospital heartbeat | `HB\|AIIMS\|CT0\|NS1\|BLD2\|ICU1\|W35` |
| Hospital reply | `ACK\|AIIMS\|BAY2\|CT-OK\|#482` |

## Project structure

```
├── index.html        # UI
├── styles.css
├── app.js            # UI, triage, SMS and surge controls
├── engine.js         # routing and surge allocation
├── policy.js         # policy packets
├── coverage.js       # coverage gap map
├── server.py         # REST API
└── benchmark.py      # simulation and metrics
```

## Benchmarks

```bash
python benchmark.py
```

Compares Nearest, Always-L1 and RightTrauma routing on delay, Golden-Hour rate and over-triage.

## Limitations

- Hospital capability and availability data are simulated.
- Intake and transfer delays are modelled assumptions.
- Results depend on fresh hospital updates.
- SMS behaviour is simulated in the demo.
- Clinical rules need review by medical professionals before real use.

## Team

| Member | Role |
|---|---|
| Logashree | Core engine, routing and SMS |
| Naresh | Frontend, triage and accessibility |
| Lokesh | Policy, analytics and QA |
| Jana | Pitch deck, video and submission |
