# RightTrauma — The Right Hospital, The First Time

> **Software-only, offline-first Golden-Hour trauma dispatch and rural triage system** designed to stop fatal *secondary referral loops* on Indian highways — even over weak 2G or zero-signal stretches.

| Event | Track | Corridor (PoC) | Stack | Runtime |
| --- | --- | --- | --- | --- |
| Road Safety Hackathon 2027 (PanIIT Odisha Summit & CoERS, IIT Madras) | Theme 3 | NH-16 Khordha–Bhubaneswar–Cuttack, Odisha | Zero-build HTML/CSS/JS + Python 3 stdlib | Online or 100% Offline (`localStorage`) |

---

## Table of Contents

- [The Problem](#the-problem)
- [Our Solution](#our-solution)
- [Core Features](#core-features)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Quick Start](#quick-start)
- [30-Second Judge Walkthrough](#30-second-judge-walkthrough)
- [API Reference & SMS Wire Formats](#api-reference--sms-wire-formats)
- [Verified Benchmark Results](#verified-benchmark-results)
- [Team & Ownership](#team--ownership)
- [Assumptions & Honest Disclaimers](#assumptions--honest-disclaimers)

---

## The Problem

In Odisha (2024), **6,142 lives were lost in 12,375 road crashes (~49.6 deaths per 100 crashes)**, while India's overall fatality severity rose from **21.6 (2005)** to **36.3 (2024)** deaths per 100 accidents.

Many crash victims die inside the **60-minute Golden Hour** not because help never arrived, but because of **secondary referral loops**:

1. Panicked bystanders rush to the *nearest* clinic on the map.
2. Precious minutes are lost in intake and paperwork—only to hear: *"No CT scanner. No neurosurgeon. No blood bank."*
3. A second transfer pushes definitive care past 60 minutes.

**Other tools send crash victims to the nearest hospital. RightTrauma sends them to the *right* hospital—before a single minute is wasted.**

---

## Our Solution

RightTrauma is a **zero-hardware, deterministic, explainable** dispatch workflow built to run on ordinary phones and alongside existing **108 ambulances**:

1. **Plain-Language Triage (EN / ଓଡ଼ିଆ):** Three big picture taps (*Awake? Breathing? Heavy bleeding?*) plus an optional high-speed crash check—designed for high stress with zero app install and zero technical jargon.
2. **Capability- & Freshness-Aware Routing:** Ranks hospitals by live capability (CT, neurosurgery, blood bank, ICU, pediatric/maternity readiness), rain/night road speed, ER wait, heartbeat freshness, and backup risk. Automatically triggers a **Stabilize-First** stopover when the definitive trauma center is >40 minutes away.
3. **Resilient Two-Way 2G SMS:** Sends compact `≤160`-character alerts even without mobile internet, buffers messages locally in dead zones, auto-flushes in FIFO order when signal returns, parses inbound nurse status updates to divert en-route ambulances live, and escalates if a hospital fails to acknowledge.

---

## Core Features

| Priority | # | Feature | Plain-Language Summary |
| --- | :---: | --- | --- |
| **Tier 1** | 1 | **Two-Way SMS, ACK & Offline Queue** | Compact `RT1\|...` alerts (`≤160` ch), inbound `HB\|...` live diversion parser (full & partial formats), `ACK\|...` confirmation with `5s` demo / `90s` real escalation timer, and `localStorage` waiting-text queue. |
| **Tier 1** | 2 | **Hospital Info Freshness Penalty** | Transparent age tiers — **Recent** (`<2h`, `+0m`), **Older** (`2–6h`, `+6m`), **Out of date** (`>6h`, `+15m`) — priced directly into routing with explicit EMT warnings. |
| **Tier 1** | 3 | **CoERS & Odisha Policy Packet** | One-tap modal displaying hospital readiness (TPL rubric), **PM-RAHAT** cashless intake notice (up to ₹1.5L / 7 days), anonymous-first **Rah-Veer (§134A)** rescue receipt (₹25,000), and downloadable **eDAR** pre-fill JSON. |
| **Tier 1** | 4 | **Big Bus Crash (Surge Mode)** | Deterministic greedy load balancer for 5–20+ simultaneous victims (preset: `10` victims — `2` Very Urgent, `4` Serious, `4` Minor) preventing single-ER CT bottlenecks, with `All CT=0` & `All Stale` stress tests. |
| **Tier 1** | 5 | **60-Minute Golden-Hour Waterfall** | Zero-library stacked comparison bar proving *Nearest Clinic* vs. *RightTrauma* with live **Rain / Night** flip proof between *Straight There* and *Quick Stop First*. |
| **Tier 1** | 9 | **Reproducible Seed URLs & Benchmarks** | Shareable query-param links (`?seed=...&rain=1&night=1&lang=or`), **1,000-run Monte Carlo** with 95% confidence intervals, and honest degradation curves. |
| **Tier 2** | 6 | **EN / ଓଡ଼ିଆ Pictograms & Audio** | Inline traffic-light SVG pictograms, full English/Odia plain-language dictionary, 10-second panic safety timer (defaults safely to urgent care), and Web Speech API audio prompts. |
| **Tier 2** | 7 | **Ambulance Staff Details (Shock Index)** | Collapsible extra checks for bike/no-helmet, child (`<12 yr`), pregnant, and spine injury, plus live **Hidden Bleeding Check (`HR ÷ SBP > 0.9`)** auto-upgrading triage without new hardware. |
| **Tier 2** | 8 | **NH-16 Highway Safety Map** | Samples 35 road points under Rain/Night conditions (`Green ≤40m`, `Yellow ≤60m`, `Red >60m`), interactive *what-if* toggles (add 1 ambulance west / upgrade CHC Tangi), and dynamic policy guidance. |

---

## System Architecture

```mermaid
flowchart LR
    U["Bystander / 108 EMT<br/>(EN / Odia UI)"] --> UI["index.html · styles.css · app.js<br/>(5-Tab Plain-Language UX)"]
    UI --> T["triage.js<br/>Pictograms · EMT · Waterfall"]
    UI --> P["policy.js<br/>TPL · PM-RAHAT · Rah-Veer · eDAR"]
    UI --> G["coverage.js<br/>NH-16 Gap Map"]
    UI --> B["benchmarks_ui.js<br/>Replay URLs · Failure Charts"]
    UI --> E["engine.js + contract.js<br/>Routing · Freshness · Surge"]
    UI --> S["sms.js<br/>RT1/HB/ACK · Outbox Queue"]
    S <-->|Online API| PY["server.py<br/>(Python 3 stdlib)"]
    S <-->|Offline Fallback| LS["Browser localStorage"]
```

**Design principles:**
- **Zero build step** — runs directly without bundlers, external CDNs, or third-party chart/map libraries.
- **Zero-conflict modularity** — isolated JS modules consuming a single locked schema ([contract.js](contract.js)).
- **Offline resilience** — transparent fallback to `localStorage` and embedded seed data if `server.py` is stopped or opened via `file://`.
- **Plain-language UX** — everyday wording across all 5 tabs (`Quick Check`, `Map & Texts`, `Big Bus Crash`, `Highway Safety Map`, `Test Results`).

---

## Project Structure

```text
.
├── index.html                  # Unified 5-tab plain-language web interface
├── styles.css                  # Responsive navy / teal / safety-amber theme (mobile 360px + projector)
├── app.js                      # Application controller & window.RightTrauma integration API
├── contract.js                 # Locked shared data contract, constants, PRNG & seed hydrator
├── engine.js                   # Deterministic triage, Freshness Decay, routing & Surge Mode
├── sms.js                      # RT1 encoder (<=160 ch), HB/ACK parsers, ACK timer & OutboxQueue
├── triage.js                   # EN / Odia dictionary, SVG pictograms, audio, EMT mode & Waterfall Bar
├── policy.js                   # TPL readiness, PM-RAHAT card, Rah-Veer receipt & eDAR JSON export
├── coverage.js                 # 35-point NH-16 Coverage Gap Map & what-if recommendation engine
├── benchmarks_ui.js            # Replayable Seed URL helper & inline SVG failure-curve renderer
├── server.py                   # Zero-dependency Python 3 HTTP static & JSON API server
├── benchmark.py                # Deterministic 1,000-run Monte Carlo benchmark generator
├── data/
│   ├── hospitals.json          # 7 seeded NH-16 corridor hospitals (Fresh / Aging / Stale tiers)
│   ├── benchmark_results.json  # Generated benchmark & sweep data loaded by Tab 5
│   ├── benchmark_summary.md    # Slide-ready Markdown report with 95% CIs & assumptions
│   └── benchmark_runs.csv      # Exportable summary CSV
└── tests/
    ├── test_loga.js            # 9 automated tests for routing, freshness, SMS & Surge Mode
    ├── test_full.js            # 6 automated tests for Waterfall, Odia/EMT, Policy, Gap & Seeds
    └── test_server.py          # 5 automated end-to-end API tests for server.py
```

---

## Quick Start

### Prerequisites
- **Python 3.10+** (for `server.py`, `benchmark.py`, and Python tests)
- **Node.js 18+** (only for running JS unit tests — not required to run the app)

### 1. Run with Local Server (Recommended)
```powershell
python server.py --host 127.0.0.1 --port 8080
```
Open **`http://127.0.0.1:8080`** in any modern browser.

### 2. Run 100% Offline (No Server Required)
Open **`index.html`** directly in your browser. Hospital state, text audit log, and waiting-text queue automatically persist via `localStorage`.

### 3. Re-Run the Monte Carlo Benchmark
```powershell
python benchmark.py --runs 1000 --seed 20261226
```
Updates `data/benchmark_results.json`, `data/benchmark_summary.md`, and `data/benchmark_runs.csv`.

### 4. Run All Automated Tests (20/20 Passing)
```powershell
node tests/test_loga.js
node tests/test_full.js
python tests/test_server.py -v
```

---

## 30-Second Judge Walkthrough

1. **Tab 1 — Quick Check:** Toggle **EN / ଓଡ଼ିଆ**, tap the picture cards (or click **Try Warning Example** inside *More Medical Details* to trigger the Hidden Bleeding alert), and flip **Rainy Roads / Night Driving** or select **Far Rural Crash** to watch the 60-minute bar switch between *Straight There* and *Quick Stop First*.
2. **One-Tap Policy Modal:** Click **Free Treatment & Helper Receipt** to inspect the PM-RAHAT notice, printable anonymous Rah-Veer ticket, and downloadable eDAR JSON file.
3. **Tab 2 — Map & Texts:** Switch Phone Signal to **No Signal**, click **Send Alert**, then switch back to **Weak (2G)** to watch queued texts send automatically. Click **AIIMS CT Broken** (`HB|AIIMS|CT0|ICU1|W40`) to watch the map reroute live.
4. **Tab 3 — Big Bus Crash:** Compare **Sending Everyone to 1 Hospital** vs. **RightTrauma Shared Plan** on a 10-person crash, and toggle **All CT Scanners Broken** / **All Hospital Info Old** stress tests.
5. **Tab 4 — Highway Safety Map & Tab 5 — Test Results:** Toggle the two highway upgrades to close slow red stretches, inspect the 1,000-run benchmark table with honest failure curves, and click **Share This Test** to copy a reproducible link.

---

## API Reference & SMS Wire Formats

### REST Endpoints (`server.py`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, hospital count, and UTC timestamp |
| `GET` | `/api/hospitals` | Live hospital list enriched with freshness tiers and penalties |
| `POST` | `/api/hospitals/reset` | Resets hospital state, SMS log, and active dispatches to seed |
| `POST` | `/api/sms/inbound` | Parses raw `HB\|...` or `ACK\|...` SMS and updates live state |
| `POST` | `/api/sms/outbound` | Validates (`≤160` ch) and logs outbound `RT1\|...` alert |
| `POST` | `/api/sms/ack` | Confirms or escalates an outbound dispatch by `#ref` |
| `GET` | `/api/sms/log` | Returns chronological inbound, outbound, and escalation audit log |
| `POST` | `/api/state/sync` | Flushes buffered offline SMS messages in batch on reconnect |

### Compact SMS Grammar (`≤160` chars)

| Direction | Example | Notes |
| --- | --- | --- |
| **Outbound Alert** | `RT1\|L1\|20.21,85.70\|27m\|TO\|CT,NS,BLD,ICU,UNH\|#482` | `TO` = Direct, `SF` = Stabilize-First. Optional tags: `SPN`, `PED`, `OB`, `SI+`, `UNC`, `UNH`. |
| **Inbound Update (Full)** | `HB\|AIIMS\|CT0\|NS1\|BLD2\|ICU1\|W35` | Updates hospital status and resets freshness clock to `<2h`. |
| **Inbound Update (Partial)** | `HB\|AIIMS\|CT0\|ICU1\|W40` | Omitted tokens preserve prior state and trigger live rerouting. |
| **Inbound Reply (ACK)** | `ACK\|AIIMS\|BAY2\|CT-OK\|#482` | Confirms room readiness and cancels the escalation timer. |

---

## Verified Benchmark Results

Reproducible deterministic simulation (`seed=20261226`, **1,000 runs** along NH-16):

| Policy | Median ETA | p95 Delay | Golden-Hour % (95% CI) | Referral Loop % | Loop Reduction vs. Naive | Over-Triage % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Naive Nearest** | 23.9m | 87.9m | 69.5% (66.6–72.4%) | 35.6% | — | 0.0% |
| **Always-L1** | 33.5m | 78.5m | 85.3% (83.1–87.5%) | 9.7% | -72.8% | 22.8% |
| **RightTrauma** | **19.6m** | **62.5m** | **94.3% (92.9–95.7%)** | **2.1%** | **-94.1%** | **5.4%** |

### Honest Degradation Curves ("Where RightTrauma Fails")

*Common random numbers used within each sweep to isolate degradation cleanly.*

| Outdated Hospital Info Rate | RightTrauma GH % | Median ETA | Unexpected Referral % |
| ---: | ---: | ---: | ---: |
| 0% | 91.7% | 18.9m | 0.7% |
| 10% | 93.9% | 18.9m | 1.3% |
| 25% | 93.1% | 19.1m | 2.7% |
| 40% | 93.3% | 18.3m | 4.2% |

| Dead-Zone Alert Delay | RightTrauma GH % | Median ETA |
| ---: | ---: | ---: |
| 0m | 94.3% | 19.6m |
| 2m | 93.8% | 20.6m |
| 5m | 93.4% | 22.1m |
| 10m | 92.9% | 24.6m |

Full outputs: [data/benchmark_summary.md](data/benchmark_summary.md) · [data/benchmark_runs.csv](data/benchmark_runs.csv)

---

## Team & Ownership

| Member | Role | Owned Deliverables |
| --- | --- | --- |
| **Loga** | Core Engine & SMS Lead | `engine.js`, `sms.js`, `server.py` — Features **#1, #2, #4** |
| **Naresh** | Frontend UX & Triage Lead | `triage.js`, `index.html`, `styles.css` — Features **#5, #6, #7** |
| **Lokesh** | Policy, Analytics & QA Lead | `policy.js`, `coverage.js`, `benchmark.py`, `benchmarks_ui.js` — Features **#3, #8, #9** |
| **Jana** | Pitch Deck, Video & Submission QA | 10–12 slide deck, 3-minute explainer video, submission verification |

---

## Assumptions & Honest Disclaimers

- **Modeled PoC data:** Hospital capacities, ER wait times, heartbeat ages, intake (`22m`), first-aid stopover (`7m`), ER handoff (`8m`), and re-triage (`18m`) values are modeled PoC assumptions for the NH-16 corridor.
- **Road speed math:** `Night (0.86×)` and `Monsoon (0.78×)` are **speed multipliers** (`driveTime = roadKm / (baseSpeed × rainMult × nightMult)`), meaning combined rain + night driving increases travel time by ~`1.49×`.
- **No live government APIs or buzzword padding:** This PoC uses **no LLM triage, no blockchain, and no WhatsApp/Telegram bots**. All external policy outputs (`TPL`, `PM-RAHAT`, `Rah-Veer §134A`, `eDAR`) are **schema-ready PoC demo exports**.
- **Clinical caveat:** The Hidden Bleeding Check (`HR ÷ SBP > 0.90`) uses an adult baseline; pediatric patients and patients on beta-blockers require clinician review.

---

**Repository:** `https://github.com/logashreemohan/roadsafety.git`
