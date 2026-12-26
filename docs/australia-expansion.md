# Design for Australia-wide coverage

The current address catalogue and NARCliM2.0 integration are intentionally NSW-focused. Nationwide support is the next phase; no existing report should claim national or property-scale coverage.

## Reusable report visualisation

- The outlook's core data contract is a source metadata object (name, coverage, spatial resolution, model count, modelled baseline, actual scenarios and climatology periods), and indicator rows with units, status and values keyed by pathway and period. The NSW-specific data adapter, geographic extent, data licence and disclosure remain outside the chart implementation.
- The charts use real period midpoints on a linear time axis, retain the provider's actual data rather than impose a common interpolation, show a zero-change baseline, and distinguish missing values from zero. Scenario colours/markers are consistent within a report. Do not conflate SSP, RCP, observational baselines, or fire indicators with different thresholds.
- A national provider should supply its own metadata and controls, coverage geometry, source link, access date and attribution. Build a source registry and dynamic selector when a second validated provider is added; this phase's NSW controls deliberately match only the three verified NSW pathways and periods. Avoid unnecessary generic abstractions before validating the second provider's schema.
- A national report should use the same headline cards, selected horizon and pathway controls, small-multiple comparisons and accessible table. Include an indicator-specific provenance detail rather than hiding model limitations in a footer. Preserve source-specific model definitions and missing-data states.

## Expansion priorities

1. National address search: national G-NAF-compatible catalogue, coordinates with spatial reference, state/territory and locality, boundary/region joins. Verify coverage and address source licensing. Avoid transmitting a user's address to multiple external services.
2. Research national climate projection and observed climate products from Australian government agencies (CSIRO, Bureau of Meteorology, Australian Climate Service, state and territory sources); confirm model ensembles, spatial coverage, licensing, uncertainty and data download/API feasibility. NARCliM's NSW/ACT 4 km data cannot simply be presented as Australia-wide 4 km coverage. Adapt coarse versus regional products appropriately and never compare incompatible periods as equivalent.
3. National climate visual interface, plus state- or council-specific overlays where authoritative data are available: flood planning, bushfire-prone vegetation, coastal inundation/erosion, local heat and canopy. Integrate independent datasets with coverage metadata. Never show a low-risk score solely because a spatial map has no intersecting polygon.
4. Build an interactive map explorer: one selected indicator and horizon/pathway at a time, labelled colour scale, source, resolution and date; a location pin and clear distinction between gridded climate values and hazard polygons. Add nearby locality comparison once the data support like-for-like comparisons. Keep map overlays optional, with no-data boundaries explicit; ensure map tile use, attribution, access policy and privacy are appropriate.
5. Consider seasonal climate comparison, climate analogues and adaptation actions only after data validation. Provide transparent evidence and uncertainty, not absolute risk scores or damage forecasts without suitable models.

## Visual QA

Test chart axes, scenario changes, period selection, signed units, zero values, partial responses, absent series and mobile layout. Ensure print reports retain the chosen period and pathway. Explicit data tables remain accessible. The saved central Sydney model snapshot is clearly labelled and never attached to a user's actual address.
