// G-NAF Core national catalogue. The configured release index is a separate
// collection, not a mutation of the working NSW-only addresses2 index.
import { AddressError, validateAddressId } from './getAddressMetadata.js';

export const supportedStates = ['ACT','NSW','NT','QLD','SA','TAS','VIC','WA','OT'];
export const nationalFields = ['id','label','state','postcode','lat','lon','geocodeType','release'];
export function validateNationalIndex(index) {
    if (typeof index !== 'string' || !/^addresses_au_20\d{2}(?:0[1-9]|1[0-2])(?:_[a-z0-9]+)?$/.test(index)) throw new Error('National address index must be a release-specific addresses_au_YYYYMM index.');
    return index;
}
export function nationalAddressIndex() {
    const index = process.env.NATIONAL_ADDRESS_INDEX;
    return index ? validateNationalIndex(index) : null;
}
export function parseNationalAddress(hit) {
    if (!hit || typeof hit !== 'object') throw new Error('Invalid address record');
    validateAddressId(hit.id);
    if (!/^GA[A-Z0-9]+$/.test(hit.id)) throw new Error('Invalid G-NAF ID');
    if (typeof hit.label !== 'string' || !hit.label.trim() || hit.label.length > 180 ||
        !supportedStates.includes(hit.state) || typeof hit.postcode !== 'string' || (hit.postcode !== '' && !/^\d{4}$/.test(hit.postcode)) ||
        !Number.isFinite(hit.lat) || !Number.isFinite(hit.lon) || hit.lat < -56 || hit.lat > -9 || hit.lon < 96 || hit.lon > 169 ||
        typeof hit.geocodeType !== 'string' || !hit.geocodeType.trim() || hit.geocodeType.length > 100 ||
        typeof hit.release !== 'string' || !/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(hit.release)) throw new Error('Invalid G-NAF fields');
    return { id:hit.id, label:hit.label.trim(), state:hit.state, postcode:hit.postcode, lat:hit.lat, lon:hit.lon, geocodeType:hit.geocodeType, release:hit.release };
}
function releaseFor(index) {
    const [,year,month] = index.match(/^addresses_au_(20\d{2})(\d{2})/);
    return year+'-'+month;
}
async function searchIndex(body, { fetchImpl = fetch, key = process.env.SEARCHKEY, host = process.env.SEARCH_HOST || 'https://www.myclimate.com.au/address', index = nationalAddressIndex() } = {}) {
    validateNationalIndex(index);
    if (!key) throw new AddressError('Address service is not configured.', 503);
    try {
        const response = await fetchImpl(`${host.replace(/\/$/,'')}/indexes/${index}/search`, {
            method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${key}`},
            body:JSON.stringify({ ...body, attributesToRetrieve:nationalFields }), signal:AbortSignal.timeout(8000), redirect:'error'
        });
        if (!response.ok) throw new Error('Address service failed');
        const data = await response.json();
        if (!Array.isArray(data?.hits)) throw new Error('Invalid address response');
        return data.hits.map(hit=>{
            const parsed=parseNationalAddress(hit);
            if (parsed.release!==releaseFor(index)) throw new Error('Address release mismatch');
            return parsed;
        });
    } catch { throw new AddressError('National address data is temporarily unavailable.', 503); }
}

export async function searchNationalAddresses(query, options) {
    if (typeof query !== 'string' || query.trim().length < 3 || query.length > 160) return [];
    const hits = await searchIndex({ q:query.trim(), limit:7 }, options);
    // Residential geocodes never appear in autocomplete payloads.
    return hits.map(({id,label})=>({id,label}));
}

export async function getNationalAddressMetadata(id, options) {
    validateAddressId(id);
    if (!/^GA[A-Z0-9]+$/.test(id)) throw new AddressError('Select a valid G-NAF address.',400);
    // Filter is safe: validateAddressId excludes quotes and filter operators.
    const hits = await searchIndex({ q:'', filter:`id = "${id}"`, limit:2 }, options);
    if (!hits.length) throw new AddressError('This address is not in the current catalogue.',404);
    if (hits.length !== 1 || hits[0].id !== id) throw new AddressError('Address lookup did not return an exact match.',503);
    const a=hits[0];
    return { id:a.id,label:a.label,LATITUDE:a.lat,LONGITUDE:a.lon,state:a.state,postcode:a.postcode,
        geocodeType:a.geocodeType,coordinateSystem:'GDA2020',addressRelease:a.release,addressSource:'G-NAF Core' };
}
