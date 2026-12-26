import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Current Indra API paths are documented at https://dev.indraweb.io/user-guide.html.
// FFDI endpoints were removed August 2026. The historical fixture names remain
// separately supported for the clearly labelled offline sample only.
const endpointMap = {
    getAnnualObservations: 'observations/timeslice/annual',
    getAnnualProjections: 'projections/timeslice/annual',
    getAnnualThresholdObservations: 'observations/threshold/annual',
    getAnnualThresholdProjections: 'projections/threshold/annual',
    getAnnualFFDIObservations: null,
    getAnnualFFDIProjections: null
};
const fixtureNames = {getAnnualFFDIObservations:'getAnnualFFDI'};
export function createClimateClient({
    host = process.env.INDRA_HOST || 'https://dev.indraweb.io',
    apiKey = process.env.INDRAKEY,
    demo = false,
    fetchImpl = globalThis.fetch,
    timeoutMs = 12000,
    ttlMs = 24 * 60 * 60 * 1000,
    maxEntries = 512,
    maxPending = 60,
    fixtureDirectory = path.resolve('data/test-data')
} = {}) {
    const cache = new Map(), pending = new Map();
    let rateLimitedUntil=0;
    async function read(method, params) {
        if (demo) {
            const file = (fixtureNames[method] || method) + (params.emission ? `-${params.emission}` : '') + '.json';
            return JSON.parse(await readFile(path.join(fixtureDirectory, file), 'utf8'));
        }
        const endpoint=endpointMap[method];
        if (!endpoint) throw new Error('This live climate dataset was retired.');
        if (!apiKey) throw new Error('Climate data service is not configured.');
        if (rateLimitedUntil>Date.now()) throw new Error('Climate service daily limit reached.');
        const url = new URL(`${host.replace(/\/$/, '')}/${endpoint}`);
        url.search = new URLSearchParams(params).toString();
        const response = await fetchImpl(url, { headers: { Accept: 'application/json', 'X-API-Key': apiKey }, signal: AbortSignal.timeout(timeoutMs), redirect:'error' });
        const remaining=response.headers?.get('X-RateLimit-Remaining');
        const reset=response.headers?.get('X-RateLimit-Reset');
        if(remaining==='0' && reset && Number.isFinite(Number(reset)) && Number(reset)>0) rateLimitedUntil=Date.now()+Math.min(Number(reset),86400)*1000;
        if (!response.ok) throw new Error(`Climate service returned HTTP ${response.status}.`);
        const payload = await response.json();
        if (!Array.isArray(payload?.data) || !payload.data.length || payload.errorMessages?.length) throw new Error('Climate service returned no data.');
        return payload;
    }
    async function request(method, params) {
        const key = `${method}?${new URLSearchParams(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)))}`;
        const cached = cache.get(key);
        if (cached?.expires > Date.now()) return cached.value;
        if (pending.has(key)) return pending.get(key);
        if (pending.size >= maxPending) throw new Error('Climate service is busy.');
        const promise = read(method, params).then(value => {
            if (cache.size >= maxEntries) cache.delete(cache.keys().next().value);
            cache.set(key, { value, expires: Date.now() + ttlMs });
            return value;
        }).finally(() => pending.delete(key));
        pending.set(key, promise);
        return promise;
    }
    return Object.fromEntries(Object.keys(endpointMap).map(method => [method, params => request(method, params)]));
}

export const iwio = createClimateClient();
