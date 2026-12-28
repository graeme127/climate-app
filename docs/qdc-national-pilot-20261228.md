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

## Retry at 11:59 AEDT

The original worker completed 2035–2037; the 2037 folder contained all five expected objects. No remaining annual folders were visible. The 2038–2051 worker computed 2038 in 18.9 seconds including preload/output, but validation then failed when the rank loop shadowed the xarray temperature DataArray with a NumPy array. The corrected worker `6190fa6007ecb3619f4f460a1785ed601c6cedef` captures source units before closing input files and uses a distinct metric variable. Shell and embedded Python syntax checks passed. An actual retry is required to verify the correction.

Three retry workers were launched in us-east-1 and observed running; confirmed public egress, no inbound rules, IMDSv2 required, encrypted delete-on-termination 85 GiB root volumes and termination-on-shutdown. The scoped role permits only upload/abort of the missing annual result prefixes and three exact retry logs, preserving the first three years. All workers confirmed NVIDIA driver, successful pinned kernel check/startup, initial download and actual 150-minute shutdown timers (approximately 14:29 AEDT).

| Years | EC2 type | Instance ID |
|---|---|---|
| 2038–2046 | g6.xlarge (L4) | i-0a2a527b9759b2dec |
| 2047–2055 | g6.xlarge (L4) | i-054dcb44dd467148c |
| 2056–2064 | g6e.xlarge (L40S) | i-038d22f8bee5e7ed9 |

Resource batch, IAM role/profile and security group name: `climometer-qdc-retry-20261228`. Results bucket: `climometer-qdc-20261228-6a8cf147`, prefix `qdc-pilot/ACCESS-CM2/ssp245/`. Separate CloudShell session in Oregon, CLI calls explicitly target North Virginia; working directory `~/climometer-qdc-retry-20261228`. Backup watcher `watch.sh` was running and recorded all three IDs; it attempts termination after 165 minutes and cleans up only this group's role/profile/SG after all instances end. CloudShell longevity cannot be guaranteed; verify termination and cleanup independently.

These are reference grid-cell ranks for a single model/pathway, not property ranks and not a validated ensemble. No public report changed. Preserve validated files outside AWS if the account is to be closed.

### First retry products confirmed at 12:03 AEDT

S3 object listings and `head-object` checks succeeded for the three workers' first annual validation reports (2038, 2047 and 2056). The six visible year folders were 2035, 2036, 2037, 2038, 2047 and 2056. This confirms the corrected pipeline reached the upload stage on every worker; the AWS console signed out before the contents and complete five-object manifests of these new years could be separately inspected. Recheck all 30 years, checksums and validation contents before aggregation, and verify worker termination and cleanup. The user raised the gross spending ceiling to US$1,000; the existing three-worker, timed pilot continues without adding workers or raising its run-time limit.
