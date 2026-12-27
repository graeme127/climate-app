# Relative climate exposure: property and grid comparisons
**Proposed 28 December 2026 — design only; no national ranks calculated yet.**

Climometer should answer both “what is the expected exposure here?” and “how unusual is it relative to other places?”. The latter is a comparative statistic, not an absolute probability of loss, safety rating, valuation, or insurance assessment.

## Report experience

A comparison selector: **Suburb/locality • Local government area • Region • State/territory • Australia**. Default to suburb/locality when coverage and meaningful sample size permit; otherwise offer the larger area and say why. Use versioned official boundaries, not ambiguous postcode strings. Display a compact distribution with the selected property marked, a plain-language sentence, the number of comparable mapped residential addresses, data coverage and date. Prefer an approximate decile or a tied range over spurious fractional precision.

Examples (illustrative, not real property data):
- “Projected extreme heat here is higher than about 8 in 10 comparable homes in NSW.”
- “Most homes in this suburb have similar projected warming; this address shares the same climate estimate as many others.”
- “This address lies within the mapped future coastal erosion extent; 4% of addresses in the comparable mapped coastal area are inside that extent.” Do not rank unmapped inland areas as safe; only state a statewide exposure proportion when coverage explicitly supports it.

Keep the existing traffic lights for scientifically defined **magnitude/change classes**, not percentile colours. Explain that being typical of the suburb need not mean low absolute exposure.

## Two reference populations

1. **Address-weighted comparisons:** Build a versioned reference population of mapped residential addresses (or verified distinct dwellings/properties when suitable licensed data exist). G-NAF address points alone are not necessarily dwellings or parcels; label the cohort accurately. Deduplicate according to a declared policy, preserve apartment dwelling counts where justified, and state coverage/exclusions. Weight each climate grid value by the number of eligible addresses in each geographic area. Address-specific hazards use their own finer source geometry and coverage.
2. **Grid/area comparisons:** Precompute the equivalent climate distributions over land grid cells, with correct equal-area or land-area weights (clip partially covered cells to region boundaries; geographic latitude-longitude cells are not equal-area). Report explicitly that the comparison is against mapped land area, not people or homes. Optionally offer an unweighted cell comparison where the question is about cells, not area.

A newly added or not-yet-built property needs only a verified coordinate, spatial-unit membership and the data version. Retrieve its native climate grid values, evaluate the existing weighted empirical distributions, then query or overlay any finer-resolution hazards at the new location. No national recalculation is needed merely to report the new address against the fixed reference release. Rebuild the reference population when a new address dataset is released. For a cell crossing administrative boundaries, evaluate the appropriate regional distribution for the actual point; the grid alone does not identify the region.

## Computational method

No all-pairs comparisons. For each harmonised **source/version × metric × horizon × emissions scenario × geography × reference population**, sort adverse-direction values or form a weighted frequency table and calculate cumulative weights. An empirical distribution then supplies rank in O(log B) lookup time (B distinct values or bins); a cell's repeated ranks can also be materialised for instant lookup. Use exact weighted counts where feasible; use transparent, scientifically justified bins when resolution or measurement uncertainty warrants them.

If x is the adverse-direction value, record L (weight strictly below x), E (weight tied with x), and N (valid total weight). Return the rank interval [L/N, (L+E)/N], the tie fraction and optionally a midpoint for charts; disclose ties rather than artificially order addresses sharing one climate cell. An all-tied region has no meaningful ordering. For small cohorts, poor coverage or wide uncertainty, show the limitation rather than an unstable rank. Unknown/missing data are excluded and tracked separately from confirmed zero. For skewed and zero-inflated hazards, show the proportion with measured exposure and a conditional distribution among exposed addresses where quantitatively valid. For categorical mapped hazards, show mapped class and proportion in each class; use an ordinal rank only for defensibly ordered classes.

Store a versioned summary table keyed by data source/metric/horizon/scenario/boundary/population, referencing weighted distributions, coverage, eligible counts, tie rules and provenance. Store one row per native climate grid cell and climate metric (with area and per-geography address counts), not a copy of every model value for every person. For a property-level hazard, precompute coverage-aware exposure against eligible geocoded addresses at the original hazard resolution; no forced aggregation onto 4–5 km climate cells. Materialise only frequently used cell/area rank outputs; use indexed CDF lookup elsewhere. Do not store user search history or send addresses to cloud compute unnecessarily.

## Scientific controls

- Keep observed exposure, future exposure, and projected change as distinct metrics. Rank hot days, drought duration, overnight heat, extreme rain, and other defensible indicators in an adverse direction; mean rainfall increase is not intrinsically harmful everywhere. Independent hazard dimensions should stay independent.
- Compare using the same units, climatology, pathway, source generation and model ensemble. Build a common national reference from a single harmonised national product (e.g. QDC-CMIP6 after validation). Higher-resolution NSW data may supply separately labelled local comparisons but must not be spliced into national ranks. Do not conflate SSP/RCP scenarios.
- Quantiles from ensemble means describe relative exposure of the modelled estimate; if feasible, calculate rank per model and report robust bands/classes for disagreement. Avoid claiming precise ranks when projections or geocodes are uncertain. Coastal hazard maps describe modelled extents, not individual damage probabilities. Distinguish confirmed covered/unexposed from no coverage; source-specific licensed data and quality/coverage masks are essential.
- A future combined **relative climate exposure index** is possible, but publish its component metrics, comparability, weights, sensitivity and missing-data policy first. Do not average incompatible indicators or treat missing as safe. Begin with domain-specific rankings (heat, drought, extreme rainfall, flood, coastal erosion, bushfire); retain serious hazard flags so a single high exposure is not hidden by averaging. Use a common national component set for national comparison and clearly label region-specific additional evidence. Only call it property “risk” if vulnerability and exposure models support that interpretation.

## Implementation order and compute

1. Prove the weighted rank and tie logic with synthetic arrays (all tied, zero-heavy, unknown, geographic boundary crossing, out-of-sample new dwelling, monotonic direction and exact weighted/unweighted equivalence). Benchmark sorting/CDF vs brute force on small data as a validation oracle only.
2. Validate common-source climate grid and address-to-cell join on NSW or one region with official reference counts. Pilot observed heat, future extreme heat and changes, then plot distributions and assess model agreement. Use correct grid indexing and geographic assignments.
3. Extend to all covered cells using the validated national source; maintain versioned compressed distribution outputs and cell-level lookup. Then add site-scale hazard screening and coverage-aware summaries as authorised sources permit.
4. Validate against independent samples and publish a methodology page. Add the comparison scale selector and actual counts to the report only after the underlying data pass checks.

The L4 benchmark (27 December) supports using GPUs for large batched climate-index calculations. The expensive work is producing model-based cell indicators and safe spatial joins. GPU accelerated array sorting/aggregation may help with large, uniform batches, but CPU frequency tables/weighted sorts (and spatially indexed GIS joins) may be faster for grouped or sparse data. Benchmark both and choose on end-to-end time/storage, not GPU utilisation. Do not launch additional paid instances or bulk-download archives until an authorised pilot budget and data/coverage/storage strategy are agreed.
