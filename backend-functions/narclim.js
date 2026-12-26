// NARCliM2.0 public annual change rasters, as documented on the NSW Planning Portal.
// https://www.planningportal.nsw.gov.au/opendata/dataset/climate-change-in-nsw
const base = 'https://mapprod.environment.nsw.gov.au/arcgis/rest/services/NARCliM2';
export const scenarios = [
    { id: 'ssp126', name: 'SSP1-2.6', label: 'Low emissions', offset: 0 },
    { id: 'ssp245', name: 'SSP2-4.5', label: 'Medium emissions', offset: 70 },
    { id: 'ssp370', name: 'SSP3-7.0', label: 'High emissions', offset: 35 }
];
export const horizons = [
    { id: 'near', start: 2020, end: 2039, offset: 0 },
    { id: 'mid', start: 2040, end: 2059, offset: 2 },
    { id: 'late', start: 2080, end: 2099, offset: 6 }
];
// Provider metadata is separate from coordinate lookup and visual rendering. A future
// Australian provider must supply its own coverage, resolution, baseline and scenarios.
export const narclimMetadata = {
    source: 'NSW Government NARCliM2.0', coverage: 'NSW and ACT', resolutionKm: 4, modelCount: 10,
    baseline: { start: 1990, end: 2009 },
    scenarios: scenarios.map(({id,name,label}) => ({id,name,label})),
    horizons: horizons.map(({id,start,end}) => ({id,start,end}))
};
export const narclimIndicators = [
    { key: 'temperature', name: 'Annual mean temperature', service: 'Tas', stem: 'tas', type: 'Diff', units: '°C', min: -30, max: 30 },
    { key: 'rainfall', name: 'Annual rainfall', service: 'Pr', stem: 'pr', type: 'percent', units: '%', min: -100, max: 100000 },
    { key: 'heat', name: 'Hot days (≥35°C)', service: 'TXge35', stem: 'TXge35_bc', type: 'Diff', units: 'days/year', min: -366, max: 366 },
    { key: 'fire', name: 'Severe fire weather days (FFDI >50)', service: 'FFDI_gt50', stem: 'FFDIgt50', type: 'Diff', units: 'days/year', min: -366, max: 366 }
];
export function validCoordinates(lat, lon) {
    // Service bounds, not jurisdiction boundaries. NoData is normal at uncovered cells.
    return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -37.56 && lat <= -28.12 && lon >= 140.92 && lon <= 153.68;
}
const expectedLayers = indicator => scenarios.flatMap(scenario => horizons.map(horizon => ({
    scenario: scenario.id, horizon: horizon.id, id: scenario.offset + horizon.offset,
    name: `${indicator.stem}_${scenario.id}_${indicator.type}_Annual_${horizon.start}_${horizon.end}`
})));

export function parseNarclimResponse(indicator, payload) {
    if (!payload || payload.error || !Array.isArray(payload.results)) throw new Error('Invalid NARCliM response');
    const expected = expectedLayers(indicator);
    const values = Object.fromEntries(scenarios.map(s => [s.id, Object.fromEntries(horizons.map(h => [h.id, null]))]));
    for (const result of payload.results) {
        // Check both ID and layer name: layer order may change without notice.
        const layer = expected.find(layer => layer.id === result?.layerId && layer.name.toLowerCase() === String(result?.layerName).toLowerCase());
        if (!layer) continue;
        const raw = result.attributes?.['Pixel Value'] ?? result.attributes?.['Classify.Pixel Value'];
        if (typeof raw !== 'number' && (typeof raw !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()))) continue;
        const value = Number(raw);
        if (Number.isFinite(value) && value >= indicator.min && value <= indicator.max) values[layer.scenario][layer.horizon] = value;
    }
    return values;
}

export async function getNarclimProjections(lat, lon, { fetchImpl = fetch, timeout = 12000 } = {}) {
    if (!validCoordinates(lat, lon)) throw new RangeError('Coordinates outside NARCliM2.0 NSW/ACT service extent');
    const rows = await Promise.all(narclimIndicators.map(async indicator => {
        const params = new URLSearchParams({ f: 'json', geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', sr: '4326',
            layers: `all:${expectedLayers(indicator).map(layer => layer.id).join(',')}`, tolerance: '0',
            mapExtent: `${lon - .5},${lat - .5},${lon + .5},${lat + .5}`, imageDisplay: '400,400,96', returnGeometry: 'false' });
        let values, status;
        try {
            const response = await fetchImpl(`${base}/${indicator.service}/MapServer/identify?${params}`, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
            if (!response.ok) throw new Error('NARCliM service unavailable');
            values = parseNarclimResponse(indicator, await response.json());
            status = Object.values(values).flatMap(Object.values).some(value => value !== null) ? 'available' : 'no-data';
        } catch {
            values = parseNarclimResponse(indicator, { results: [] });
            status = 'unavailable';
        }
        return { key: indicator.key, name: indicator.name, units: indicator.units, status, values };
    }));
    const available = rows.some(row => row.status === 'available');
    const partial = rows.some(row => Object.values(row.values).flatMap(Object.values).some(value => value === null));
    return { available, partial, rows, metadata: narclimMetadata, accessed: new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) };
}
