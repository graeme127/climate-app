# NSW data integration roadmap

Researched 26 December 2026. Scope: residential climate context, not regulated property certification, insurance pricing, or building-level hazard assessment.

## Implemented in this round: NARCliM2.0

- [Official dataset, downloadable GeoTIFF packs and REST services](https://www.planningportal.nsw.gov.au/opendata/dataset/climate-change-in-nsw); [AdaptNSW map](https://www.climatechange.environment.nsw.gov.au/projections-map); [licence and full acknowledgement](https://www.climatechange.environment.nsw.gov.au/sites/default/files/2024-11/NARCliM_Terms%20and%20Conditions_2024-generic.pdf).
- 4 km raster cells, 10-model ensemble mean, modelled 1990–2009 baseline. Annual windows displayed: 2020–2039, 2040–2059, 2080–2099. SSP1-2.6, SSP2-4.5, SSP3-7.0.
- The raster identify operation works on `https://mapprod.environment.nsw.gov.au/arcgis/rest/services/NARCliM2/{Tas,Pr,TXge35,FFDI_gt50}/MapServer/identify`. Four small requests retrieve up to 36 values. Verify layer names and IDs before accepting results; reject NoData and wrong layers. Cache-Control no-store, timeouts, max four concurrent reports. No address text is sent to NSW; coordinates only after pressing the load button, and no coordinate strings are deliberately logged by Climometer. Upstream logs are subject to provider policy. No raster archive or new API credentials required.
- Live browser checks at public central Sydney example coordinate 151.208,-33.868, 2040–2059: SSP2-4.5 mean temperature +1.318234 °C, rainfall −6.977765%, severe fire weather +0.536872 days/year. These are modelled differences relative to the baseline, not absolute values. Fire uses FFDI >50 (legacy app uses threshold 25). Hot days are ≥35°C. Live platform integration still requires deployment/network verification; do not infer that results apply to every NSW address.
- Remaining NARCliM layers: minimum and maximum temperature, cold nights (<2°C); seasonal and intermediate periods. For absolute future values and baseline, use official GeoTIFF packs or Climate Data Portal data; do not add changes to unrelated IndraWeb observational baselines. Consider regional/local cached raster extracts once demand and disk budget justify it. Check actual archive sizes and licences before ingestion.

## Prioritized further datasets

| Priority | Source & access | Appropriate indicator | Guardrails |
|---|---|---|---|
| 1 | [NSW RFS Bush Fire Prone Land](https://www.data.nsw.gov.au/data/dataset/nsw-bush-fire-prone-land), [GIS feature layer](https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Fire/BFPL/MapServer/0) | Point intersects mapped designated vegetation/buffer category. | CC Attribution. Check currency/certification and jurisdiction; no intersection is not absence of bushfire risk. No building-specific BAL or fire probability. |
| 2 | [NSW EPI Flood](https://data.nsw.gov.au/data/dataset/epi-flood), [GIS feature layer](https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Hazard/MapServer/1) | Point intersects available flood planning designation, class, EPI and LGA, source date. | CC Attribution. Council mapping may be newer; since July 2021 council responsibility. No intersection is not absence of flooding. Not flood depth or AEP. Direct users to council and [NSW Flood Data Portal](https://flooddata.ses.nsw.gov.au/). |
| 3 | [NSW Estuarine Inundation 2025](https://data.nsw.gov.au/data/en/dataset/new-south-wales-estuary-inundation-mapping-2025) | Baseline and future tidal inundation exposure under selected scenarios. | Regional strategic mapping; verify layer meanings, coverage, licence and datum. Not river flood modelling or property certification. |
| 4 | [NSW Coastal Erosion 2025](https://www.data.nsw.gov.au/data/dataset/nsw-regional-coastal-erosion-hazard-and-shoreline-2025) | Intersections with regional probabilistic erosion extents, projected to 2150. | Confirm the precise probabilities, region/model coverage and licence per layer. Do not misinterpret an erosion hazard extent as flood depth, asset loss, or individual property risk. |
| 5 | [Bureau of Meteorology gridded observational climate products](https://www.bom.gov.au/climate/averages/climatology/gridded-data-info/gridded_datasets_summary.shtml) | Historical rainfall and temperature, comparisons with modelled climatology. | Product-specific licences, purchase charges and restrictions may apply; verify before using or redistributing. |

## Next engineering steps

1. Validate positive and negative public point lookups in both RFS and Flood layers; inspect published dates, categories, source licence and coverage; confirm local council referral.
2. Create a separate planning context section, not a numerical risk score. Explicit statuses: mapped, no intersection in available map, outside coverage, service unavailable/uncertain. Point only, not parcel boundary. Consider using licensed local parcel/access information later with current authoritative data.
3. Validate coastal services and read the 2025 technical report before designing tidal/erosion data extraction. Modelled exposure is not a building damage probability.
4. Assess urban heat island / canopy / impervious cover datasets for metropolitan locations, and national observed data for expansion. Surface temperature is not the same as ambient air temperature.
5. Add production smoke tests using a public point, protect the upstream from abusive query volume (edge rate limit), and monitor service availability without storing raw residential addresses or coordinate histories. Keep model projection data and planning maps independent. A complete source catalogue, model dates, licensing, uncertainty, and provenance should accompany every indicator.
