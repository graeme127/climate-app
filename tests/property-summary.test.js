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

test('traffic light thresholds represent magnitude relative to year-to-year variability',async()=>{
    const {changeRating}=await import('../backend-functions/propertySummary.js');
    // Two values with a sample standard deviation of sqrt(2).
    const history=[{value:9},{value:11}];
    assert.equal(changeRating(10,10.6,history),'little');
    assert.equal(changeRating(10,11,history),'moderate');
    assert.equal(changeRating(10,12,history),'large');
    assert.equal(changeRating(10,8,history),'large');
    assert.equal(changeRating(10,10,[{value:10},{value:10}]),'unrated');
    assert.equal(changeRating(null,12,history),'unrated');
});
test('traffic lights change with selected scenario and preserve the baseline',async()=>{
    const {indraPeriods}=await import('../backend-functions/climateReport.js');
    const client={...nationalClimateFixture,
        getAnnualObservations:async({variable})=>variable==='tavg'?{data:Array.from({length:30},(_,i)=>({year:1993+i,value:i%2===0?8:12}))}:nationalClimateFixture.getAnnualObservations({variable}),
        getAnnualProjections:async({variable})=>variable==='tavg'?{data:indraPeriods.flatMap(p=>['rcp45','rcp85'].map((rcp,i)=>({yearRange:p.years,rcp,model:'A',yearValue:Array.from({length:30},(_,j)=>({year:p.start+j,value:p.id==='late'?13:10.8+i*0.8}))})))}:nationalClimateFixture.getAnnualProjections({variable})
    };
    const report=await buildClimateReport({LATITUDE:-37.8,LONGITUDE:145},{client});
    assert.deepEqual(report.propertySummary.scenarios[0].rows[0].ratings,['reference','little','large']);
    assert.deepEqual(report.propertySummary.scenarios[1].rows[0].ratings,['reference','moderate','large']);
    const outside=await buildClimateReport({LATITUDE:-29,LONGITUDE:167.95},{client:nationalClimateFixture});
    assert.deepEqual(outside.propertySummary.scenarios[0].rows[0].ratings,['missing','missing','missing']);
});
