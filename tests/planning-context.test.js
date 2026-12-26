import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPlanningContext, parsePlanningResponse, validPlanningCoordinates } from '../backend-functions/planningContext.js';
const feature = (Category, LastUpdate) => ({ attributes: { Category, LastUpdate } });
test('NSW RFS point results preserve category zero, multiple categories and update dates', () => {
    const parsed = parsePlanningResponse({ features: [feature(1, 1747180800000), feature(0, null), feature(1, 1747180800000), feature(99, 0)] });
    assert.deepEqual(parsed, { status: 'mapped', matches: [{category:'Vegetation Category 1',updated:'2025-05-14'}, {category:'Vegetation buffer',updated:null}, {category:'Category not available',updated:null}] });
    assert.deepEqual(parsePlanningResponse({ features: [] }), { status: 'no-match', matches: [] });
});
test('incomplete and malformed map results never become no-match', () => {
    for (const response of [null, {error:{code:500}, features:[]}, {}, {features:[{}]}, {features:[],exceededTransferLimit:true}]) assert.throws(() => parsePlanningResponse(response));
});
test('planning lookup sends coordinates without address details and isolates service failures', async () => {
    let calls = 0;
    const response = await getPlanningContext(-33.72, 150.30, { fetchImpl: async (url, options) => {
        calls++;
        const parsed = new URL(url);
        assert.equal(parsed.hostname, 'mapprod3.environment.nsw.gov.au');
        assert.equal(parsed.searchParams.get('geometry'), '150.3,-33.72');
        assert.equal(parsed.searchParams.get('spatialRel'), 'esriSpatialRelIntersects');
        assert.equal(parsed.searchParams.get('returnGeometry'), 'false');
        assert.ok(options.signal);
        assert.equal(options.redirect, 'error');
        return { ok: true, json: async () => ({features:[feature(1,1747180800000)]}) };
    }});
    assert.equal(calls, 1);
    assert.equal(response.status, 'mapped');
    assert.equal(response.source.id, 'nsw-rfs-bfpl');
    assert.equal((await getPlanningContext(-33,151,{fetchImpl:async()=>({ok:false})})).status,'unavailable');
    assert.equal((await getPlanningContext(-33,151,{fetchImpl:async()=>({ok:true,json:async()=>({error:{code:500}})})})).status,'unavailable');
    assert.equal((await getPlanningContext(-33,151,{fetchImpl:async()=>({ok:true,json:async()=>({features:[]})})})).status,'no-match');
    assert.equal((await getPlanningContext(-45,151,{fetchImpl:async()=>{calls++;throw Error()}})).status,'outside-area');
    assert.equal(calls,1);
    assert.equal(validPlanningCoordinates('-33',151),false);
    await assert.rejects(() => getPlanningContext(NaN,151), RangeError);
});
