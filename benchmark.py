#!/usr/bin/env python3
"""RightTrauma — Deterministic 1,000-Run Monte Carlo Benchmark & Failure Curve (Lokesh #9).

Compares 3 dispatch policies along the NH-16 Khordha–Bhubaneswar–Cuttack corridor:
  1. Naive Nearest   : Always goes to the nearest facility (triggers secondary referral loop if missing caps)
  2. Always-L1       : Always goes straight to nearest apex L1 (skips CHCs & creates long drives / CT queues)
  3. RightTrauma     : Capability-aware + Freshness Decay + Stabilize-First (>40m CHC stopover)

Also sweeps:
  - Stale hospital data rate: 0% -> 10% -> 25% -> 40%
  - Dead-zone SMS delay     : 0m -> 2m -> 5m -> 10m

Outputs (under data/):
  - data/benchmark_results.json  (consumed by UI tab "Proof & Benchmarks")
  - data/benchmark_summary.md    (paste-ready table for Pitch Deck Slide 8)
  - data/benchmark_runs.csv      (per-policy summary CSV with 95% CIs)

Run: python benchmark.py [--runs 1000] [--seed 20261226]
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
from pathlib import Path
from typing import Any, Dict, List, Tuple

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
SEED_HOSPITALS_PATH = DATA_DIR / "hospitals.json"

# Locked constants mirroring contract.js
BASE_SPEED_KMPH = 52.0
ROAD_WINDING_FACTOR = 1.28
NIGHT_SPEED_MULT = 0.86
MONSOON_SPEED_MULT = 0.78
STABILIZE_THRESHOLD_MIN = 40.0
GOLDEN_HOUR_MIN = 60.0
STABILIZE_STOPOVER_WAIT_MIN = 7.0
NAIVE_CLINIC_INTAKE_MIN = 22.0
NAIVE_RE_TRIAGE_MIN = 18.0
DIRECT_ER_HANDOFF_MIN = 8.0
UNALERTED_ER_HANDOFF_PENALTY = 5.0  # Dead-zone late pre-alert increases ER prep delay (PoC assumption)

CORRIDOR_WAYPOINTS = [
    (20.125, 85.490),
    (20.165, 85.585),
    (20.195, 85.642),
    (20.225, 85.720),
    (20.245, 85.805),
    (20.305, 85.825),
    (20.390, 85.855),
    (20.472, 85.888),
    (20.555, 85.935),
]

ASSUMPTIONS = [
    "NH-16 corridor geometry uses 9 interpolated waypoints from Khordha (west) to Tangi (north).",
    "Drive time = (Haversine km × 1.28 winding) / (52 km/h × rain_mult × night_mult); Monsoon=0.78×, Night=0.86×.",
    "Wrong-door intake (22m), re-triage (18m), CHC stabilization (7m), pre-alerted ER handoff (8m) are modeled PoC assumptions.",
    "Stale data rate flips a hospital's reported CT/wait status to outdated info (unseen outage causing unexpected diversion).",
    "Dead-zone SMS delay models late trauma-bay pre-alert adding up to +5m ER prep overhead when delayed ≥10m.",
    "All simulations use a fixed deterministic seed (default 20261226) for full judge reproducibility.",
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def drive_min(lat1: float, lon1: float, lat2: float, lon2: float, rain: bool, night: bool) -> float:
    road_km = max(0.5, haversine_km(lat1, lon1, lat2, lon2) * ROAD_WINDING_FACTOR)
    mult = (MONSOON_SPEED_MULT if rain else 1.0) * (NIGHT_SPEED_MULT if night else 1.0)
    speed = BASE_SPEED_KMPH * mult
    return max(2.0, (road_km / speed) * 60.0)


def percentile(vals: List[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = (len(s) - 1) * p
    lo = int(math.floor(idx))
    hi = min(len(s) - 1, lo + 1)
    return s[lo] + (s[hi] - s[lo]) * (idx - lo)


def mean_ci95(vals: List[float]) -> Tuple[float, float, float]:
    n = len(vals)
    if n == 0:
        return 0.0, 0.0, 0.0
    m = sum(vals) / n
    if n < 2:
        return m, m, m
    var = sum((x - m) ** 2 for x in vals) / (n - 1)
    se = math.sqrt(var / n)
    margin = 1.96 * se
    return m, m - margin, m + margin


def prop_ci95(successes: int, total: int) -> Tuple[float, float, float]:
    if total == 0:
        return 0.0, 0.0, 0.0
    p = successes / total
    se = math.sqrt(p * (1 - p) / total)
    margin = 1.96 * se
    return p * 100.0, max(0.0, (p - margin) * 100.0), min(100.0, (p + margin) * 100.0)


def sample_crash_point(rng: random.Random) -> Tuple[float, float]:
    seg = rng.randrange(len(CORRIDOR_WAYPOINTS) - 1)
    t = rng.random()
    a = CORRIDOR_WAYPOINTS[seg]
    b = CORRIDOR_WAYPOINTS[seg + 1]
    lat = a[0] + (b[0] - a[0]) * t + rng.uniform(-0.012, 0.012)
    lon = a[1] + (b[1] - a[1]) * t + rng.uniform(-0.012, 0.012)
    return lat, lon


def hospital_meets(h: Dict[str, Any], level: str) -> bool:
    if level == "L1":
        return h["ct"] > 0 and h["neuro"] > 0 and h["blood"] > 0 and h["icuBeds"] > 0
    if level == "L2":
        return h["ct"] > 0 and h["blood"] > 0
    return True


def simulate_policy_suite(
    base_hospitals: List[Dict[str, Any]],
    runs: int,
    seed: int,
    stale_rate: float = 0.15,
    dead_zone_delay_min: float = 0.0,
) -> Dict[str, Dict[str, Any]]:
    rng = random.Random(seed)
    metrics: Dict[str, Dict[str, List[float]]] = {
        name: {"times": [], "gh": [], "ref_loop": [], "over_triage": []}
        for name in ("naive_nearest", "always_l1", "right_trauma")
    }

    for _ in range(runs):
        clat, clon = sample_crash_point(rng)
        rain = rng.random() < 0.45
        night = rng.random() < 0.50

        # Crash severity mix (realistic serious highway crashes)
        r_lvl = rng.random()
        if r_lvl < 0.35:
            level = "L1"
        elif r_lvl < 0.78:
            level = "L2"
        else:
            level = "L3"

        # Ground-truth hospital state (simulating real-world outages / busy waits)
        true_hosps = []
        reported_hosps = []
        for h in base_hospitals:
            th = dict(h)
            rh = dict(h)
            # Random real-time CT / ER wait fluctuation
            th["erWaitMin"] = max(4, int(h["erWaitMin"] + rng.gauss(0, 6)))
            if h["ct"] > 0 and rng.random() < 0.12:
                th["ct"] = 0
            # Does the system see fresh or stale data?
            is_stale = rng.random() < stale_rate
            if is_stale:
                # Stale record still looks healthy even if ground truth degraded
                rh["ct"] = h["ct"]
                rh["erWaitMin"] = h["erWaitMin"]
                rh["stalePenalty"] = 15
            else:
                rh["ct"] = th["ct"]
                rh["erWaitMin"] = th["erWaitMin"]
                rh["stalePenalty"] = 0 if rng.random() < 0.7 else 6
            true_hosps.append(th)
            reported_hosps.append(rh)

        true_by_id = {h["id"]: h for h in true_hosps}
        prealert_overhead = min(UNALERTED_ER_HANDOFF_PENALTY, dead_zone_delay_min * 0.5)

        def eval_naive() -> Tuple[float, int, int]:
            nearest = min(true_hosps, key=lambda h: drive_min(clat, clon, h["lat"], h["lon"], rain, night))
            d1 = drive_min(clat, clon, nearest["lat"], nearest["lon"], rain, night)
            if hospital_meets(nearest, level):
                total = d1 + DIRECT_ER_HANDOFF_MIN + nearest["erWaitMin"] * 0.3
                return total, 0, 0
            cap_targets = [h for h in true_hosps if hospital_meets(h, level)] or true_hosps
            dest = min(cap_targets, key=lambda h: drive_min(nearest["lat"], nearest["lon"], h["lat"], h["lon"], rain, night))
            d2 = drive_min(nearest["lat"], nearest["lon"], dest["lat"], dest["lon"], rain, night)
            total = d1 + NAIVE_CLINIC_INTAKE_MIN + d2 + NAIVE_RE_TRIAGE_MIN
            return total, 1, 0

        def eval_always_l1() -> Tuple[float, int, int]:
            l1s = [h for h in true_hosps if h["tpl"] == "L1"] or true_hosps
            dest = min(l1s, key=lambda h: drive_min(clat, clon, h["lat"], h["lon"], rain, night))
            d1 = drive_min(clat, clon, dest["lat"], dest["lon"], rain, night)
            over = 1 if level == "L3" else 0
            if hospital_meets(dest, level):
                total = d1 + DIRECT_ER_HANDOFF_MIN + dest["erWaitMin"] * 0.45
                return total, 0, over
            # Apex L1 CT down -> forced transfer
            alt = [h for h in true_hosps if h["id"] != dest["id"] and hospital_meets(h, level)] or true_hosps
            dest2 = min(alt, key=lambda h: drive_min(dest["lat"], dest["lon"], h["lat"], h["lon"], rain, night))
            d2 = drive_min(dest["lat"], dest["lon"], dest2["lat"], dest2["lon"], rain, night)
            total = d1 + NAIVE_CLINIC_INTAKE_MIN * 0.7 + d2 + NAIVE_RE_TRIAGE_MIN * 0.8
            return total, 1, over

        def eval_right_trauma() -> Tuple[float, int, int]:
            # Rank using REPORTED (possibly stale) info + Freshness Decay penalty
            def score(rh: Dict[str, Any]) -> Tuple[int, float]:
                elig = 0 if hospital_meets(rh, level) else 1
                d = drive_min(clat, clon, rh["lat"], rh["lon"], rain, night)
                div_risk = (10 if rh["icuBeds"] == 0 and level == "L1" else 5 if rh["icuBeds"] == 1 else 0)
                return elig, d + rh["erWaitMin"] + rh["stalePenalty"] + div_risk

            chosen_rep = min(reported_hosps, key=score)
            chosen_true = true_by_id[chosen_rep["id"]]
            d1 = drive_min(clat, clon, chosen_true["lat"], chosen_true["lon"], rain, night)

            # True surprise outage if stale info hid CT=0
            if not hospital_meets(chosen_true, level):
                alt = [h for h in true_hosps if h["id"] != chosen_true["id"] and hospital_meets(h, level)] or true_hosps
                dest2 = min(alt, key=lambda h: drive_min(chosen_true["lat"], chosen_true["lon"], h["lat"], h["lon"], rain, night))
                d2 = drive_min(chosen_true["lat"], chosen_true["lon"], dest2["lat"], dest2["lon"], rain, night)
                total = d1 + NAIVE_CLINIC_INTAKE_MIN * 0.8 + d2 + NAIVE_RE_TRIAGE_MIN * 0.7 + prealert_overhead
                return total, 1, 0

            # Stabilize-First when ETA > 40m for L1/L2
            if d1 > STABILIZE_THRESHOLD_MIN and level in ("L1", "L2"):
                others = [h for h in true_hosps if h["id"] != chosen_true["id"]]
                stop = min(others, key=lambda h: drive_min(clat, clon, h["lat"], h["lon"], rain, night))
                ds = drive_min(clat, clon, stop["lat"], stop["lon"], rain, night)
                if ds < d1:
                    dt = drive_min(stop["lat"], stop["lon"], chosen_true["lat"], chosen_true["lon"], rain, night)
                    total = ds + STABILIZE_STOPOVER_WAIT_MIN + dt + DIRECT_ER_HANDOFF_MIN + prealert_overhead
                    return total, 0, 0

            over = 1 if (level == "L3" and chosen_true["tpl"] == "L1") else 0
            total = d1 + DIRECT_ER_HANDOFF_MIN + prealert_overhead
            return total, 0, over

        for key, fn in (
            ("naive_nearest", eval_naive),
            ("always_l1", eval_always_l1),
            ("right_trauma", eval_right_trauma),
        ):
            t, ref_loop, over = fn()
            metrics[key]["times"].append(t)
            metrics[key]["gh"].append(1 if t <= GOLDEN_HOUR_MIN else 0)
            metrics[key]["ref_loop"].append(ref_loop)
            metrics[key]["over_triage"].append(over)

    naive_loops = sum(metrics["naive_nearest"]["ref_loop"]) or 1
    out: Dict[str, Dict[str, Any]] = {}
    for name, data in metrics.items():
        times = data["times"]
        gh_ok = int(sum(data["gh"]))
        loops = int(sum(data["ref_loop"]))
        overs = int(sum(data["over_triage"]))
        mean_t, ci_lo, ci_hi = mean_ci95(times)
        gh_pct, gh_lo, gh_hi = prop_ci95(gh_ok, runs)
        ref_pct, ref_lo, ref_hi = prop_ci95(loops, runs)
        over_pct, _, _ = prop_ci95(overs, runs)
        red_pct = (1.0 - loops / naive_loops) * 100.0 if name != "naive_nearest" else 0.0

        out[name] = {
            "runs": runs,
            "meanMin": round(mean_t, 1),
            "meanCi95": [round(ci_lo, 1), round(ci_hi, 1)],
            "medianMin": round(percentile(times, 0.5), 1),
            "p95Min": round(percentile(times, 0.95), 1),
            "goldenHourPct": round(gh_pct, 1),
            "goldenHourCi95": [round(gh_lo, 1), round(gh_hi, 1)],
            "referralLoopPct": round(ref_pct, 1),
            "referralLoopCi95": [round(ref_lo, 1), round(ref_hi, 1)],
            "referralReductionPct": round(red_pct, 1),
            "overTriagePct": round(over_pct, 1),
        }
    return out


def run_all(runs: int, seed: int) -> Dict[str, Any]:
    hospitals = json.loads(SEED_HOSPITALS_PATH.read_text(encoding="utf-8"))
    baseline = simulate_policy_suite(hospitals, runs=runs, seed=seed, stale_rate=0.15, dead_zone_delay_min=0.0)

    stale_sweep = []
    for rate in (0.0, 0.10, 0.25, 0.40):
        # Common random numbers (same seed) isolate the effect of stale_rate cleanly
        res = simulate_policy_suite(hospitals, runs=min(runs, 1000), seed=seed, stale_rate=rate, dead_zone_delay_min=0.0)
        stale_sweep.append({
            "staleRatePct": int(rate * 100),
            "rightTraumaGoldenHourPct": res["right_trauma"]["goldenHourPct"],
            "rightTraumaGoldenHourCi95": res["right_trauma"]["goldenHourCi95"],
            "rightTraumaMedianMin": res["right_trauma"]["medianMin"],
            "rightTraumaReferralPct": res["right_trauma"]["referralLoopPct"],
            "naiveGoldenHourPct": res["naive_nearest"]["goldenHourPct"],
        })

    deadzone_sweep = []
    for dz in (0, 2, 5, 10):
        # Common random numbers (same seed) isolate dead-zone SMS delay cleanly
        res = simulate_policy_suite(hospitals, runs=min(runs, 1000), seed=seed, stale_rate=0.15, dead_zone_delay_min=float(dz))
        deadzone_sweep.append({
            "deadZoneDelayMin": dz,
            "rightTraumaGoldenHourPct": res["right_trauma"]["goldenHourPct"],
            "rightTraumaGoldenHourCi95": res["right_trauma"]["goldenHourCi95"],
            "rightTraumaMedianMin": res["right_trauma"]["medianMin"],
            "naiveGoldenHourPct": res["naive_nearest"]["goldenHourPct"],
        })

    return {
        "seed": seed,
        "runs": runs,
        "staleRateBaselinePct": 15,
        "policies": baseline,
        "staleSweep": stale_sweep,
        "deadZoneSweep": deadzone_sweep,
        "assumptions": ASSUMPTIONS,
    }


def write_outputs(payload: Dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "benchmark_results.json").write_text(
        json.dumps(payload, indent=2), encoding="utf-8"
    )

    csv_path = DATA_DIR / "benchmark_runs.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([
            "policy", "runs", "median_min", "p95_min", "mean_min",
            "ci95_lo", "ci95_hi", "golden_hour_pct", "gh_ci95_lo", "gh_ci95_hi",
            "referral_loop_pct", "referral_reduction_pct", "over_triage_pct",
        ])
        for name, row in payload["policies"].items():
            w.writerow([
                name, row["runs"], row["medianMin"], row["p95Min"], row["meanMin"],
                row["meanCi95"][0], row["meanCi95"][1], row["goldenHourPct"],
                row["goldenHourCi95"][0], row["goldenHourCi95"][1],
                row["referralLoopPct"], row["referralReductionPct"], row["overTriagePct"],
            ])

    labels = {
        "naive_nearest": "Naive Nearest",
        "always_l1": "Always-L1",
        "right_trauma": "RightTrauma",
    }
    lines = [
        f"# RightTrauma Monte Carlo Benchmark ({payload['runs']} runs · seed `{payload['seed']}`)",
        "",
        "| Policy | Median ETA | p95 Delay | Golden-Hour % (95% CI) | Referral Loop % | Loop Reduction vs Naive | Over-Triage % |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for key in ("naive_nearest", "always_l1", "right_trauma"):
        r = payload["policies"][key]
        lines.append(
            f"| **{labels[key]}** | {r['medianMin']}m | {r['p95Min']}m | "
            f"{r['goldenHourPct']}% ({r['goldenHourCi95'][0]}–{r['goldenHourCi95'][1]}%) | "
            f"{r['referralLoopPct']}% | {r['referralReductionPct']}% | {r['overTriagePct']}% |"
        )
    lines += [
        "",
        "## Where RightTrauma Fails — Stale Hospital Data Sweep",
        "",
        "| Stale Data Rate | RightTrauma Golden-Hour % | Median ETA | Unexpected Referral % | Naive GH % |",
        "| ---: | ---: | ---: | ---: | ---: |",
    ]
    for s in payload["staleSweep"]:
        lines.append(
            f"| {s['staleRatePct']}% | {s['rightTraumaGoldenHourPct']}% | {s['rightTraumaMedianMin']}m | "
            f"{s['rightTraumaReferralPct']}% | {s['naiveGoldenHourPct']}% |"
        )
    lines += [
        "",
        "## Where RightTrauma Fails — Dead-Zone SMS Delay Sweep",
        "",
        "| Dead-Zone Delay | RightTrauma Golden-Hour % | Median ETA | Naive GH % |",
        "| ---: | ---: | ---: | ---: |",
    ]
    for d in payload["deadZoneSweep"]:
        lines.append(
            f"| {d['deadZoneDelayMin']}m | {d['rightTraumaGoldenHourPct']}% | {d['rightTraumaMedianMin']}m | {d['naiveGoldenHourPct']}% |"
        )
    lines += ["", "## Explicit PoC Assumptions", ""] + [f"- {a}" for a in payload["assumptions"]]
    (DATA_DIR / "benchmark_summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="RightTrauma deterministic Monte Carlo benchmark")
    parser.add_argument("--runs", type=int, default=1000)
    parser.add_argument("--seed", type=int, default=20261226)
    args = parser.parse_args()

    payload = run_all(args.runs, args.seed)
    write_outputs(payload)
    rt = payload["policies"]["right_trauma"]
    nv = payload["policies"]["naive_nearest"]
    print(f"Benchmark complete ({args.runs} runs, seed={args.seed})")
    print(f"  Naive Nearest : median={nv['medianMin']}m, p95={nv['p95Min']}m, GH={nv['goldenHourPct']}%, loops={nv['referralLoopPct']}%")
    print(f"  RightTrauma   : median={rt['medianMin']}m, p95={rt['p95Min']}m, GH={rt['goldenHourPct']}%, loops={rt['referralLoopPct']}% (-{rt['referralReductionPct']}%)")
    print("  Saved: data/benchmark_results.json, data/benchmark_summary.md, data/benchmark_runs.csv")


if __name__ == "__main__":
    main()
