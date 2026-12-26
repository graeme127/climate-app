// NSW RFS certified bush fire prone land layer. A point intersection is not a
// cadastral parcel check, a forecast or an assessment of bushfire risk.
const endpoint = 'https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Fire/BFPL/MapServer/0/query';
const categories = { 0: 'Vegetation buffer', 1: 'Vegetation Category 1', 2: 'Vegetation Category 2', 3: 'Vegetation Category 3' };
export const planningSource = {
    id: 'nsw-rfs-bfpl', name: 'NSW Rural Fire Service · Bush Fire Prone Land',
    coverage: 'NSW', dataset: 'https://www.data.nsw.gov.au/data/dataset/nsw-bush-fire-prone-land',
    officialCheck: 'https://www.rfs.nsw.gov.au/plan-and-prepare/building-on-bush-fire-prone-land/bush-fire-prone-land/check-bfpl'
};

export function validPlanningCoordinates(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
function dateFromEpoch(value) {
    if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(new Date(value).getTime())) return null;
    return new Date(value).toISOString().slice(0, 10);
}
export function parsePlanningResponse(payload) {
    if (!payload || payload.error || !Array.isArray(payload.features)) throw new Error('Invalid planning map response');
    if (payload.exceededTransferLimit === true) throw new Error('Incomplete planning map response');
    const matches = payload.features.map(feature => {
        const a = feature?.attributes;
        if (!a || !Object.hasOwn(a, 'Category')) throw new Error('Missing planning map attributes');
        // Unknown categories remain mapped, but are never assigned an invented label.
        const category = Number.isInteger(a.Category) && Object.hasOwn(categories, a.Category) ? categories[a.Category] : 'Category not available';
        return { category, updated: dateFromEpoch(a.LastUpdate) };
    });
    return { status: matches.length ? 'mapped' : 'no-match', matches: matches.filter((m, i) => matches.findIndex(n => n.category === m.category && n.updated === m.updated) === i) };
}
export async function getPlanningContext(lat, lon, { fetchImpl = fetch, timeout = 10000 } = {}) {
    if (!validPlanningCoordinates(lat, lon)) throw new RangeError('Invalid coordinates');
    // Broad NSW search bounds, not a jurisdiction boundary. In-bounds unmatched
    // points can be outside NSW or in gaps in the underlying dataset.
    const result = { source: planningSource, accessed: new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) };
    if (lat < -37.6 || lat > -28 || lon < 140.9 || lon > 154) return { ...result, status: 'outside-area', matches: [] };
    const params = new URLSearchParams({ f: 'json', where: '1=1', geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'Category,d_Category,LastUpdate', returnGeometry: 'false', resultRecordCount: '50' });
    try {
        const response = await fetchImpl(`${endpoint}?${params}`, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
        if (!response.ok) throw new Error('Planning map unavailable');
        return { ...result, ...parsePlanningResponse(await response.json()) };
    } catch {
        return { ...result, status: 'unavailable', matches: [] };
    }
}
