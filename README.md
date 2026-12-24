# RightTrauma — The Right Door, The First Time

**Road Safety Hackathon 2027 (PanIIT Odisha Summit & CoERS, IIT Madras · Theme 3)**  
Zero-hardware, deterministic, offline-first Golden-Hour trauma dispatch and rural triage system for India — modeled on the **NH-16 Khordha–Bhubaneswar–Cuttack** corridor, Odisha.

All **9 features** across **Loga (`#1`, `#2`, `#4`)**, **Naresh (`#5`, `#6`, `#7`)**, and **Lokesh (`#3`, `#8`, `#9`)** are implemented in clean, modular, zero-build files with an easy, plain-language 5-tab UI/UX.

---

## Quick Start

```powershell
# 1. Start local server (recommended)
python server.py --port 8080
# Open http://127.0.0.1:8080

# 2. Or run completely offline
# Open index.html directly — hospital state, SMS log & Dead-Zone queue use localStorage.

# 3. Re-run 1,000-run Monte Carlo benchmark (optional)
python benchmark.py --runs 1000 --seed 20261226

# 4. Run all automated tests
node tests/test_loga.js
node tests/test_full.js
python tests/test_server.py -v
```

---

## Feature & Module Map (Zero-Conflict Architecture)

| Tab / Area | Features | Owner | Files |
| --- | --- | --- | --- |
| **1. Triage & Proof** | `#5` 60-Min Golden-Hour Waterfall Bar · `#6` EN / ଓଡ଼ିଆ Zero-Reading Pictograms + 10s Panic Timer + Audio · `#7` 108 EMT Clinical Mode (`SI = HR/SBP`) | Naresh | `triage.js` |
| **2. Live Map & SMS** | `#1` Two-Way `RT1`/`HB`/`ACK` SMS + `5s/90s` Escalation + Dead-Zone Queue · `#2` Freshness Decay Score (`<2h` / `2–6h` / `>6h`) | Loga | `engine.js`, `sms.js`, `server.py` |
| **3. Surge Mode** | `#4` 10-Victim NH-16 Bus Crash Load Balancer (`L1→L2→L3`, `All CT=0` & `All Stale` stress tests) | Loga | `engine.js`, `app.js` |
| **4. Gap Map (CMO)** | `#8` 35-Point NH-16 Monsoon-Night Coverage Gap Map + What-If Policy Toggles + 1-line CMO Recommendation | Lokesh | `coverage.js` |
| **5. Benchmarks & Seed** | `#9` 1,000-Run Monte Carlo (95% CI) + Honest Failure Curves + Replayable Seed URLs | Lokesh | `benchmark.py`, `benchmarks_ui.js`, `data/benchmark_*` |
| **1-Tap Policy Modal** | `#3` CoERS TPL Badge · PM-RAHAT Cashless Card · Anonymous Rah-Veer §134A Receipt · eDAR Pre-Fill JSON Export | Lokesh | `policy.js` |

---

## Verified Benchmark Snapshot (`seed=20261226`, 1,000 runs)

| Policy | Median ETA | p95 Delay | Golden-Hour % (95% CI) | Referral Loop % | Reduction vs Naive |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Naive Nearest** | 23.9m | 87.9m | 69.5% (66.6–72.4%) | 35.6% | — |
| **Always-L1** | 33.5m | 78.5m | 85.3% (83.1–87.5%) | 9.7% | -72.8% |
| **RightTrauma** | **19.6m** | **62.5m** | **94.3% (92.9–95.7%)** | **2.1%** | **-94.1%** |

Full tables, CSV, and explicit assumptions: [data/benchmark_summary.md](data/benchmark_summary.md) and [data/benchmark_runs.csv](data/benchmark_runs.csv).

---

## Honest PoC Disclaimers
- Hospital capacities, ER waits, intake (`22m`), stabilization stopover (`7m`), ER handoff (`8m`), and re-triage (`18m`) are modeled PoC assumptions along NH-16.
- `Night (0.86×)` and `Monsoon (0.78×)` are **speed** multipliers (combined drive time increases `~1.49×`).
- All external policy packets (`TPL`, `PM-RAHAT`, `Rah-Veer §134A`, `eDAR`) are **schema-ready PoC exports** — no live government APIs or real SMS gateways are invoked.
