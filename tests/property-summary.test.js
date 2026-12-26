import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildClimateReport } from '../backend-functions/climateReport.js';
import { nationalClimateFixture } from './national-fixture.js';

test('summary does not turn incomplete records into complete period averages',async()=>{
    const client={...nationalClimateFixture,getAnnualObservations:async(params)=>{
        const payload=await nationalClimateFixture.getAnnualObservations(params);
        return {data:payload.data.slice(1)};
    },getAnnualProjections:async(params)=>{
        const payload=await nationalClimateFixture.getAnnualProjections(params);
        return {data:payload.data.map(p=>({...p,yearValue:p.yearValue.slice(1)}))};
    }};
    const report=await buildClimateReport({LATITUDE:-37.8,LONGITUDE:145},{client});
    assert.equal(report.partial,true);
    assert.deepEqual(report.propertySummary.scenarios[0].rows[0].values,['—','—','—']);
    assert.match(report.propertySummary.scenarios[0].rows[0].text,/could not be compared/);
    assert.notEqual(report.data[0].past,'Unavailable');
});
test('sample uses only its actual projection period and labels observed years',async()=>{
    const report=await buildClimateReport({},{demo:true});
    assert.deepEqual(report.propertySummary.columns.map(c=>c.label),['Observed','2030s']);
    assert.equal(report.propertySummary.scenarios[0].rows[0].observedYears,'2000–2022');
});
