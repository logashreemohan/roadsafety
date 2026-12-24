# RightTrauma Monte Carlo Benchmark (1000 runs · seed `20261226`)

| Policy | Median ETA | p95 Delay | Golden-Hour % (95% CI) | Referral Loop % | Loop Reduction vs Naive | Over-Triage % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Naive Nearest** | 23.9m | 87.9m | 69.5% (66.6–72.4%) | 35.6% | 0.0% | 0.0% |
| **Always-L1** | 33.5m | 78.5m | 85.3% (83.1–87.5%) | 9.7% | 72.8% | 22.8% |
| **RightTrauma** | 19.6m | 62.5m | 94.3% (92.9–95.7%) | 2.1% | 94.1% | 5.4% |

## Where RightTrauma Fails — Stale Hospital Data Sweep

| Stale Data Rate | RightTrauma Golden-Hour % | Median ETA | Unexpected Referral % | Naive GH % |
| ---: | ---: | ---: | ---: | ---: |
| 0% | 91.7% | 18.9m | 0.7% | 70.0% |
| 10% | 93.9% | 18.9m | 1.3% | 71.9% |
| 25% | 93.1% | 19.1m | 2.7% | 71.5% |
| 40% | 93.3% | 18.3m | 4.2% | 72.1% |

## Where RightTrauma Fails — Dead-Zone SMS Delay Sweep

| Dead-Zone Delay | RightTrauma Golden-Hour % | Median ETA | Naive GH % |
| ---: | ---: | ---: | ---: |
| 0m | 94.3% | 19.6m | 69.5% |
| 2m | 93.8% | 20.6m | 69.5% |
| 5m | 93.4% | 22.1m | 69.5% |
| 10m | 92.9% | 24.6m | 69.5% |

## Explicit PoC Assumptions

- NH-16 corridor geometry uses 9 interpolated waypoints from Khordha (west) to Tangi (north).
- Drive time = (Haversine km × 1.28 winding) / (52 km/h × rain_mult × night_mult); Monsoon=0.78×, Night=0.86×.
- Wrong-door intake (22m), re-triage (18m), CHC stabilization (7m), pre-alerted ER handoff (8m) are modeled PoC assumptions.
- Stale data rate flips a hospital's reported CT/wait status to outdated info (unseen outage causing unexpected diversion).
- Dead-zone SMS delay models late trauma-bay pre-alert adding up to +5m ER prep overhead when delayed ≥10m.
- All simulations use a fixed deterministic seed (default 20261226) for full judge reproducibility.
