# Antarctic ice-core figure

The binned CSV and plotting script are a reproducible visualization of two independent series:
- Bereiter et al. (2015), Antarctic Ice Cores Revised 800KYr CO₂ Data, NOAA NCEI: https://doi.org/10.25921/n8y4-bp27 (source text: https://www.ncei.noaa.gov/pub/data/paleo/icecore/antarctica/antarctica2015co2composite-noaa.txt).
- Jouzel et al. (2007), EPICA Dome C temperature reconstruction, NOAA NCEI: https://doi.org/10.25921/8t7e-z147 (source text: https://www.ncei.noaa.gov/pub/data/paleo/icecore/antarctica/epica_domec/edc3deuttemp2007-noaa.txt).

Gas age for CO₂ and ice age for temperature, in years before 1950. Keep ages ≥200 and <800,000 years BP (exclude industrial-era data); exclude missing/non-numeric values. Group each dataset independently in 2,000-year bins by floor(age/2000), then calculate the unweighted arithmetic mean and count per bin. Age is bin midpoint in thousands of years. Missing bins are blank. The temperature anomaly is estimated from deuterium relative to the last 1,000 years at Dome C, not global temperature. Chronological uncertainty and irregular sampling remain; no claim of exact alignment or causal inference from these curves. The CSV uses two decimals for stored means only; the figure does not display unwarranted precision.

The unmodified Labe CO₂ figure is distinct from the chart generated here: Zachary Labe, Climate Change Indicators, © 2026, CC BY 4.0; original PNG https://zacklabe.com/wp-content/uploads/2026/01/co2_800kyears_2025.png. Source page: https://zacklabe.com/climate-change-indicators/. Cite the author and original data sources as credited in the plot.


Source check, 27 December 2026: Labe’s cited 800,000-year chart is the version updated 6 January 2026, with Mauna Loa observations through 2025. It is preserved unmodified. The accompanying text separately cites NOAA annual global CO₂ (2025: 425.62 ppm, rounded to 426 on the page) and the more recent global trend estimate (24 December 2026: 428.59 ppm, rounded to 429). The latter is a smoothed estimate, not an annual mean. Sources: https://gml.noaa.gov/aggi/aggi.html and https://gml.noaa.gov/ccgg/trends/gl_trend.html (accessed 27 December 2026).
