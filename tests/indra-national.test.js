import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildClimateReport, indraGridPosition, indraPeriods, selectProjection } from '../backend-functions/climateReport.js';
import { createClimateClient } from '../backend-functions/indrawebIO.js';

const annual=(start,end,value)=>Array.from({length:end-start+1},(_,i)=>({year:start+i,value}));
function syntheticProvider(calls) {
    return createClimateClient({apiKey:'fixture-key',host:'https://example.test',fetchImpl:async(url,options)=>{
        calls.push(url);
        assert.equal(options.headers['X-API-Key'],'fixture-key');
        assert.equal(options.redirect,'error');
        assert.equal(url.searchParams.get('lat'),'-37.8');
        assert.equal(url.searchParams.get('lon'),'144.95');
        const variable=url.searchParams.get('variable');
        const observed=url.pathname.startsWith('/observations/');
        assert.equal(url.pathname,`/${observed?'observations':'projections'}/${variable==='tmax'?'threshold':'timeslice'}/annual`);
        if(variable==='tmax'){
            assert.equal(url.searchParams.get('threshold'),'35');
            assert.equal(url.searchParams.get('operator'),'>=');
        }
        const base={tavg:15,tmax:0,precip:700}[variable];
        assert.notEqual(base,undefined);
        if(observed){
            assert.equal(url.searchParams.get('startYear'),'1993');
            assert.equal(url.searchParams.get('endYear'),'2022');
            // Extra rows returned by an upstream service must be excluded.
            return {ok:true,json:async()=>({data:[...annual(1993,2022,base),{year:2023,value:9999}]})};
        }
        assert.equal(url.searchParams.get('emission'),'rcp45,rcp85');
        assert.equal(url.searchParams.get('years'),'2016-2045,2036-2065,2056-2085');
        return {ok:true,json:async()=>({data:indraPeriods.flatMap((period,i)=>['rcp45','rcp85'].flatMap((rcp,j)=>['A','B'].map((model,k)=>({
            yearRange:period.years,rcp,model,yearValue:annual(period.start,period.end,base+(i+1)*10+j*5+k*2)
        }))))})};
    }});
}
test('national report uses current API, shared regional grid, cached epochs and correct scenario',async()=>{
    const calls=[],client=syntheticProvider(calls);
    const report=await buildClimateReport({LATITUDE:-37.8123,LONGITUDE:144.963},{client,horizon:'mid'});
    assert.equal(report.partial,false);
    assert.equal(calls.length,6);
    assert.deepEqual(report.gridPosition,{lat:-37.8,lon:144.95});
    const temp=report.data[0];
    assert.equal(temp.past,'15.0');
    assert.equal(temp.future45,'36.0');
    assert.equal(temp.future85,'41.0');
    assert.deepEqual(temp.scenarios[1].period,{start:2036,end:2065,count:30});
    assert.equal(temp.scenarios[1].modelCount,2);
    assert.equal(report.data[1].past,'0.0');
    assert.equal(report.data[2].name,'Annual rainfall');
    assert.deepEqual(report.propertySummary.columns.map(c=>c.label),['Observed','2050s','2070s']);
    assert.deepEqual(report.propertySummary.scenarios[0].rows[0].values,['15','36','46']);
    assert.deepEqual(report.propertySummary.scenarios[1].rows[0].values,['15','41','51']);
    assert.match(report.propertySummary.scenarios[0].rows[0].text,/21°C warmer/);
    const late=await buildClimateReport({LATITUDE:-37.81,LONGITUDE:144.96},{client,horizon:'late'});
    assert.equal(calls.length,6);
    assert.equal(late.data[0].future85,'51.0');
    assert.equal(late.data[0].scenarios[0].period.start,2056);
    assert.equal(indraGridPosition(-29,167.95),null);
    const outside=await buildClimateReport({LATITUDE:-29,LONGITUDE:167.95},{client});
    assert.equal(outside.outsideCoverage,true);
    assert.equal(outside.available,false);
    assert.deepEqual(outside.propertySummary.scenarios[0].rows[0].values,['—','—','—']);
    assert.equal(calls.length,6);
});
test('projection extraction rejects wrong period/scenario and ambiguous duplicates',()=>{
    const period=indraPeriods[1];
    const row={yearRange:period.years,rcp:'rcp45',model:'A',yearValue:annual(2035,2066,20)};
    const selected=selectProjection({data:[row,{...row,rcp:'rcp85'},{...row,yearRange:'2016-2045'}]},'rcp45',period);
    assert.equal(selected.data.length,1);
    assert.equal(selected.data[0].yearValue.length,30);
    assert.equal(selectProjection({data:[row,row]},'rcp45',period),null);
    assert.equal(selectProjection({data:[row]},'rcp85',period),null);
});
test('daily quota stops new upstream calls but preserves cached records; FFDI is retired',async()=>{
    let calls=0;
    const client=createClimateClient({apiKey:'fixture',fetchImpl:async()=>{
        calls++;
        return {ok:true,headers:new Headers({'X-RateLimit-Remaining':'0','X-RateLimit-Reset':'60'}),json:async()=>({data:[{year:2000,value:0}]})};
    }});
    const first={lat:-33,lon:151,variable:'tavg'};
    await client.getAnnualObservations(first);
    await client.getAnnualObservations(first);
    await assert.rejects(client.getAnnualObservations({...first,lon:152}),/daily limit/);
    await assert.rejects(client.getAnnualFFDIObservations(first),/retired/);
    assert.equal(calls,1);
});
