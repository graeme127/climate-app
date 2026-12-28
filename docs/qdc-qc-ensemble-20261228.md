# National QDC temperature QC, model/pathway comparison and observed baseline — 28 December 2026

**Experimental batch only; no live report or property rankings changed.** The first national pilot found 29 complete annual products and an upstream calendar omission in 2064. Its strict temperature policy invalidated many cells for small daily minimum/maximum inversions. The new batch preserves every earlier object and examines candidate corrections before selection.

## Scope and quality gates

The source is the CSIRO [application-ready quantile-delta corrected 5 km grid](https://researchdata.edu.au/application-ready-quantile-5km-grid/3651925), version v20241104, CC BY 4.0. Future source period 2035–2064, AGCD observations 1985–2014. The source archive explicitly has aligned observational tasmin, tasmax and rainfall files. Do not interpret the rectangular model grid as an Australian land-only cohort.

The kernel, pinned to `c77e5c14a11a01539485cc01907dd6ad8d1d3509` (SHA-256 `650dfcac468630d42ca4a2d1d8a55a40258a493e63f55ff2d75d914fd3ba9be1`), calculates six temperature/heat indicators under strict min/max ordering and several candidate reversal corrections: collapse to mean for maximum reversal of 0.1, 0.5 or 1.0°C; compare ordered endpoints at 0.5°C. The midpoint preserves the daily mean; the ordered alternative preserves the pair's spread. Severe inversions and incomplete temperature records remain missing, not imputed. Per-cell and aggregate diagnostics count reversal days, magnitude and thresholds. Rainfall indicators are unchanged. Independent scalar calculations check a stratified sample of up to 60 cells. The synthetic tests in `98dc322303eb9f570721f52655fdaaf83a5e5afb` passed; the worker script is pinned to `2b29080275e1391b2b9fc3a5c69aa511a2f85783`.

Each worker first computes a single representative year, then proceeds only if it validates and uploads. The annual evidence consists of `qc.npz`, `inputs.sha256`, `outputs.sha256`, and `qc.json` (last uploaded). Source calendar checks require a complete year; the known missing 2064 day is not fabricated. Candidate thresholds are sensitivity analyses, not a decision that any given correction is appropriate.

## Launch and safeguards

Four workers in North Virginia, verified running and started downloading at approximately 20:52 AEDT. All were confirmed with actual OS shutdown schedules approximately 00:52 AEDT on 29 December (four-hour maximum), termination-on-shutdown, encrypted delete-on-termination 85 GiB gp3 disks and IMDSv2 required. The worker also stops after failure or when all work completes, and will not start another year after 210 minutes. The backup CloudShell watchdog was running, to terminate these exact workers and remove the temporary role, profile and SG after completion; CloudShell persistence is not guaranteed. Verify termination and cleanup independently. No unrelated workloads were changed.

| Source | First year | GPU |
|---|---:|---|
| ACCESS-CM2 SSP2-4.5 r4i1p1f1 | 2043 | L40S |
| ACCESS-ESM1-5 SSP2-4.5 r6i1p1f1 | 2043 | L4 |
| ACCESS-CM2 SSP5-8.5 r4i1p1f1 | 2043 | L4 |
| AGCD observed historical v-csiro | 2005 | L40S |

The private storage destination and operational resource identifiers are retained in the local operator notes, not this repository record. The isolated workers had only upload access to a dedicated results prefix, no inbound connections, and verified termination schedules. No other project resources were changed.

After the first year: compare strict counts with the original, inspect correction sensitivity separately over trusted land cells, ensure model versus observed grids and units align, verify checksums and completed years for all four sources. Do not average disparate scenarios, manufacture uncertainty from two models, or advertise projections as property-level risk. Build versioned geographic land and address distributions only once adequate coverage and a defensible QC rule are established. Ensure independent backup before any AWS account closure.

## First annual products independently verified at 20:56 AEDT

All four first-year output folders contained the four expected objects; each report recorded 40 independent scalar-oracle checks (160 total), and all eight streamed NPZ and JSON SHA-256 hashes matched their respective stored manifests. The strict count for ACCESS-CM2 SSP2-4.5 2043 exactly reproduces the earlier pilot (387,345). Kernel timings were approximately 16–17 seconds, excluding source transfer and setup. All four workers remained running; five complete annual reports existed (one per projection and two AGCD years). The watchdog was observed active again at 20:56 AEDT.

| First-year source | Strict cells | 0.1°C midpoint | 0.5°C midpoint or ordered | 1.0°C midpoint | Rainfall cells |
|---|---:|---:|---:|---:|---:|
| ACCESS-CM2 SSP2-4.5 2043 | 387345 | 393391 | 416680 | 448236 | 612226 |
| ACCESS-ESM1-5 SSP2-4.5 2043 | 394736 | 400311 | 420778 | 449293 | 612226 |
| ACCESS-CM2 SSP5-8.5 2043 | 374394 | 381320 | 407847 | 441377 | 612226 |
| AGCD observed 2005 | 404734 | 411234 | 435578 | 464375 | 612226 |

These diagnostic counts include all 612,226 rectangular grid cells, not just land or properties. All four samples had zero nonfinite temperature pairs, but roughly 12 million inverted cell-days each over the entire rectangle and roughly 8–9 million exceeding 0.5°C. The observational sample also exhibited large inversions. This makes the geographic land-mask comparison particularly important; large reversal counts may reflect extrapolated sea cells and must not be dismissed without checking. Do not increase the correction tolerance merely to maximise coverage; determine the extent, pattern and materiality of reversals over actual Australian land and address locations, and compare sensitivity by metric. Do not release any composite or national rank on these results alone.
