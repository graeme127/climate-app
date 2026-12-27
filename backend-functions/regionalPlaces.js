import { AddressError } from './getAddressMetadata.js';
import { indraGridPosition } from './climateReport.js';

export const placeStates = ['ACT','NSW','NT','QLD','SA','TAS','VIC','WA'];
export const regionalPlacesEnabled = () => process.env.ENABLE_REGIONAL_PLACES === 'true' && process.env.USETESTDATA !== 'true';
const endpoint = 'https://services.ga.gov.au/gis/rest/services/Composite_Gazetteer_of_Australia/MapServer/0/query';
const scope = "authority IN ('" + placeStates.join("','") + "') AND (category='POPULATED PLACE' OR feature='LOCALITY')";
const idPattern = /^(ACT|NSW|NT|QLD|SA|TAS|VIC|WA)_[A-Za-z0-9-]{1,22}$/;
const maxResults = 40;
const quoted = text => "'" + text.replace(/'/g, "''") + "'";
export function validatePlaceQuery(q, state = '') {
    if (typeof q !== 'string' || !/^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{1,79}$/u.test(q.trim())) {
        throw new AddressError('Enter a town or suburb name (at least two letters), not a street address or postcode.');
    }
    if (state !== '' && !placeStates.includes(state)) throw new AddressError('Choose a valid state or territory.');
    return { q:q.trim().replace(/\s+/g,' '), state };
}
export function normalisePlace(a) {
    if (!a || typeof a.id !== 'string' || !idPattern.test(a.id) || !placeStates.includes(a.authority) ||
        !a.id.startsWith(a.authority+'_') || (a.category !== 'POPULATED PLACE' && a.feature !== 'LOCALITY') ||
        typeof a.name !== 'string' || !a.name.trim() || !indraGridPosition(a.latitude,a.longitude)) return null;
    // GA's point is representative, not an address. Preserve the official name.
    const name = a.name === a.name.toUpperCase() ? a.name.toLowerCase().replace(/(^|[\s-])\p{L}/gu,m=>m.toUpperCase()) : a.name;
    return { id:a.id, label:name+', '+a.authority, state:a.authority, feature:a.feature,
        LATITUDE:a.latitude, LONGITUDE:a.longitude, addressSource:'Composite Gazetteer of Australia' };
}
export function createRegionalPlaceClient({fetchImpl=globalThis.fetch, timeoutMs=10000, ttlMs=60*60*1000, maxEntries=400, maxPending=12}={}) {
    const cache=new Map(), pending=new Map();
    async function query(where,count) {
        const key=where+'|'+count, existing=cache.get(key);
        if (existing?.expires>Date.now()) return existing.value;
        if (pending.has(key)) return pending.get(key);
        if (pending.size>=maxPending) throw new AddressError('Town search is busy. Please try again shortly.',503);
        const promise=(async()=>{
            try {
                const url=new URL(endpoint);
                url.search=new URLSearchParams({where,outFields:'id,name,feature,category,authority,latitude,longitude',returnGeometry:'false',f:'json',resultRecordCount:String(count),orderByFields:'name,authority,id'}).toString();
                const response=await fetchImpl(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
                if(!response.ok)throw new Error('HTTP failure');
                const payload=await response.json();
                if(payload.error || !Array.isArray(payload.features))throw new Error('Invalid place response');
                const value={places:payload.features.map(f=>normalisePlace(f.attributes)).filter(Boolean), truncated:payload.exceededTransferLimit===true||payload.features.length>=count};
                if(cache.size>=maxEntries)cache.delete(cache.keys().next().value);
                cache.set(key,{value,expires:Date.now()+ttlMs});
                return value;
            }catch{
                throw new AddressError('The national town search is temporarily unavailable. Please try again later.',503);
            }
        })().finally(()=>pending.delete(key));
        pending.set(key,promise);
        return promise;
    }
    return {
        async search(raw,state='') {
            const {q}=validatePlaceQuery(raw,state);
            const response=await query(scope+" AND UPPER(name) LIKE "+quoted(q.toUpperCase()+'%')+(state?" AND authority="+quoted(state):''),maxResults);
            // Where more than one official point shares a name and climate grid cell,
            // show one report. Distinct cells remain distinct and have approximate coordinates.
            const unique=new Map();
            for(const p of response.places) {
                if (state && p.state!==state || !p.label.toUpperCase().startsWith(q.toUpperCase())) continue;
                const cell=indraGridPosition(p.LATITUDE,p.LONGITUDE);
                const key=[p.label.toUpperCase(),cell.lat,cell.lon].join('|');
                if(!unique.has(key)||p.feature==='POPULATION CENTRE')unique.set(key,p);
            }
            return {places:[...unique.values()].sort((a,b)=>Number(b.label.split(',')[0].toUpperCase()===q.toUpperCase())-Number(a.label.split(',')[0].toUpperCase()===q.toUpperCase())||a.label.localeCompare(b.label)),truncated:response.truncated};
        },
        async get(id) {
            if(typeof id!=='string'||!idPattern.test(id))throw new AddressError('Select a valid town or suburb from the search results.');
            const result=await query(scope+' AND id='+quoted(id),2);
            if(result.places.length!==1||result.places[0].id!==id)throw new AddressError('This place is no longer available. Search for it again.',404);
            return result.places[0];
        }
    };
}
export const regionalPlaceClient=createRegionalPlaceClient();
