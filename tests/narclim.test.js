import { test } from 'node:test';
import assert from 'node:assert/strict';
import { narclimSample } from '../backend-functions/narclimSample.js';
import { validCoordinates, narclimIndicators, getNarclimProjections, parseNarclimResponse } from '../backend-functions/narclim.js';
const temp = narclimIndicators[0], fire = narclimIndicators[3];
const result = (layerId, layerName, attributes) => ({ layerId, layerName, attributes });
test('NARCliM coordinates must be finite numbers within the service extent', () => {
    assert.equal(validCoordinates(-33.868, 151.208), true);
    for (const pair of [[-40, 151], [-33,'151'], [null,151], [NaN,151], [-33,200]]) assert.equal(validCoordinates(...pair), false);
});
test('raster parsing uses numeric Pixel Value, validates layer names and preserves zero', () => {
    const values = parseNarclimResponse(temp, { results: [
        result(72, 'tas_ssp245_Diff_Annual_2040_2059', {'Class value':'247','Pixel Value':'1.318234'}),
        result(70, 'tas_ssp245_Diff_Annual_2020_2039', {'Pixel Value':'0'}),
        result(76, 'wrong_layer', {'Pixel Value':'10'}),
        result(2, 'tas_ssp126_Diff_Annual_2040_2059', {'Pixel Value':'NoData'}),
        result(37, 'tas_ssp370_Diff_Annual_2040_2059', {'Pixel Value':'-9999'}),
        result(41, 'tas_ssp370_Diff_Annual_2080_2099', {'Pixel Value':''})
    ] });
    assert.deepEqual(values.ssp245, { near: 0, mid: 1.318234, late: null });
    assert.deepEqual(values.ssp126, { near: null, mid: null, late: null });
    assert.deepEqual(values.ssp370, { near: null, mid: null, late: null });
    assert.throws(() => parseNarclimResponse(temp, { error: { code: 500 } }));
    assert.equal(parseNarclimResponse(fire,{results:[result(72,'FFDIgt50_ssp245_Diff_Annual_2040_2059',{'Classify.Pixel Value':'0.536872'})]}).ssp245.mid, .536872);
});
test('four official services batch nine annual layers each and isolate upstream failures', async () => {
    const calls = [];
    const report = await getNarclimProjections(-33.868,151.208,{fetchImpl: async raw => {
        const url = new URL(raw); calls.push(url);
        assert.equal(url.hostname, 'mapprod.environment.nsw.gov.au');
        assert.equal(url.searchParams.get('geometry'), '151.208,-33.868');
        assert.equal(url.searchParams.get('layers'),'all:0,2,6,70,72,76,35,37,41');
        if (url.pathname.includes('/Pr/')) throw new Error('network');
        if (url.pathname.includes('/Tas/')) return {ok:true,json:async()=>({results:[result(72,'tas_ssp245_Diff_Annual_2040_2059',{'Pixel Value':'1.318234'})]})};
        if (url.pathname.includes('/FFDI_gt50/')) return {ok:true,json:async()=>({results:[result(72,'FFDIgt50_ssp245_Diff_Annual_2040_2059',{'Classify.Pixel Value':'0.536872'})]})};
        return {ok:true,json:async()=>({results:[]})};
    }});
    assert.equal(calls.length,4); assert.equal(report.available,true); assert.equal(report.partial,true);
    assert.equal(report.rows[0].values.ssp245.mid,1.318234); assert.equal(report.rows[1].status,'unavailable');
    assert.equal(report.rows[2].status,'no-data'); assert.equal(report.rows[3].values.ssp245.mid,.536872);
    assert.match(report.accessed,/^\d{4}-\d{2}-\d{2}$/);
});
test('invalid location never calls a provider and all-failure is unavailable', async () => {
    await assert.rejects(getNarclimProjections(-50,151,{fetchImpl:()=>{throw new Error('must not call');}}),RangeError);
    const report = await getNarclimProjections(-33,151,{fetchImpl:async()=>({ok:false})});
    assert.equal(report.available,false); assert.equal(report.partial,true); assert.ok(report.rows.every(row=>row.status==='unavailable'));
});

test('the clearly identified example includes 36 complete verified change values and source metadata', () => {
    assert.equal(narclimSample.label,'Central Sydney example');
    assert.equal(narclimSample.accessed,'2026-12-26');
    assert.equal(narclimSample.metadata.coverage,'NSW and ACT');
    assert.equal(narclimSample.metadata.resolutionKm,4);
    assert.deepEqual(narclimSample.metadata.baseline,{start:1990,end:2009});
    const values=narclimSample.rows.flatMap(row=>Object.values(row.values).flatMap(Object.values));
    assert.equal(values.length,36); assert.ok(values.every(Number.isFinite));
    assert.equal(narclimSample.rows[0].values.ssp370.late,3.326743);
    assert.equal(narclimSample.rows[1].values.ssp245.mid,-6.977765);
});
