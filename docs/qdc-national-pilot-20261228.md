# National QDC-CMIP6 computation pilot — 28 December 2026

**Status at 08:31 AEDT: first annual product verified and uploaded; additional years running. Not production data.**

Data: CSIRO AGCD-adjusted QDC-CMIP6, ACCESS-CM2 SSP2-4.5, member r4i1p1f1, Australian 0.05 degree grid, v20241104, 2035–2064 source period and 1985–2014 reference. See [CSIRO collection](https://researchdata.edu.au/application-ready-quantile-5km-grid/3651925) (CC BY 4.0). Full archive is much larger; this is one model and pathway, not an ensemble.

## Successfully verified first year (2035)

- Complete model grid: 691 × 886 = 612,226 grid cells, daily inputs: tasmin 530,962,835 bytes, tasmax 514,682,217 bytes, pr 315,048,904 bytes. Input download in approximately 113 seconds.
- The tiled GPU kernel including NetCDF reading and annual output took 259 seconds; independent validation and rank calculation took approximately 126 seconds. End-to-end elapsed about 8.5 minutes after beginning the year.
- 406,541 cells valid for all temperature outputs; 612,226 valid for all rainfall outputs. The latter equals the entire rectangular grid, explicitly **not proof of a land-only reference population**. Source coverage, invalid min/max daily pairs, and land/sea mask must be investigated separately; do not interpret the coverage difference as a confirmed data inconsistency count. Subsequent worker validation explicitly counts missingness and inconsistent pairs.
- Independently calculated all 11 indicator outputs (including monthly rainfall) from daily source values at 20 randomly sampled complete cells; all matched tolerances.
- S3 confirmed persisted five objects: annual NPZ (41,619,892 bytes), percentile NPZ (14,225,164 bytes), input and output SHA-256 manifests, validation JSON. Grid percentiles are raw unweighted empirical rank intervals over valid model-grid cells; they do not represent population or area-weighted rankings, and mean rainfall has no universal adverse direction.

## Bounded continuation

Three separate NVIDIA L4 workers; year ranges 2035–2037, 2038–2051, 2052–2064. First worker's shutdown deadline 10:18 AEDT, other two 12:30 AEDT. All three observed running, with actual shutdown timers set, termination-on-shutdown, delete-on-termination encrypted disks, no inbound access, and a private encrypted results bucket with narrowly scoped upload-only role. Backup CloudShell cleanup watcher was running; its continued availability is not guaranteed. Verify actual instance termination and role/profile/group cleanup after completion. Bucket intentionally remains private for reusable results.

The additional workers use an explicitly memory-capped preloading path to avoid repeated daily-map decompression and include per-tile progress and source-quality counts. They must independently validate each year before uploading and terminate on error. The first worker uses the original pinned pilot. No additional worker has yet completed a full year as of this note.

## Integration gate

The CPU rank engine passes seven test cases: weighted vs repeated observations, exact ties, zero weights, missingness, reversed direction, separate geographic distributions, out-of-sample queries, brute force comparison, invalid inputs. The 30-year reducer was checked with synthetic data, including complete-period mean/SD, metric-specific missing values and rejection of partial periods. It emits model-specific interannual variability, not ensemble uncertainty. Verify all 30 annual files and checksums, actual land area and address cohort, and the aligned observational reference before computing or displaying property-level comparison ranks. For regional scales use versioned ABS ASGS 2026 statistical geographies (Suburbs and Localities, LGA, a named regional ASGS unit, state/territory); localities are statistical approximations. The high-resolution NSW NARCliM2.0 heatwave duration and consecutive dry days services yielded counts 48,785 and 49,217 and real samples respectively. These are different climatologies and must not be mixed with national QDC results. No live report or public website ranking was changed.

Next: confirm second and third workers' first outputs; quantify actual coverage, especially rainfall outside land and invalid min/max pairs; aggregate complete validated model-period; obtain official geographical boundary and G-NAF address cohorts; produce versioned geographic and address-weighted distributions; then add observed baseline, additional model/pathway and uncertainty. For a future address, lookup the native cell and actual region and evaluate fixed distributions. 
