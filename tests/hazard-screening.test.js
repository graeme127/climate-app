import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHeat,parseFlood,parseCount,parseErosion,getHazardScreening} from '../backend-functions/hazardScreening.js';
import {formatClimate,roundedClimate} from '../backend-functions/climatePrecision.js';
const features=(field,...values)=>({features:values.map(value=>({attributes:{[field]:value}}))});
test('heat vulnerability uses official categories and never scores missing coverage as low',()=>{
    assert.deepEqual(parseHeat(features('Heat_Vulnerability_Index',1)),{status:'rated',category:1,level:'low'});
    assert.deepEqual(parseHeat(features('Heat_Vulnerability_Index',3)),{status:'rated',category:3,level:'moderate'});
    assert.deepEqual(parseHeat(features('Heat_Vulnerability_Index',4)),{status:'rated',category:4,level:'high'});
    assert.deepEqual(parseHeat(features('Heat_Vulnerability_Index',5)),{status:'rated',category:5,level:'high'});
    assert.deepEqual(parseHeat(features('Heat_Vulnerability_Index',0,null)),{status:'not-rated'});
    assert.throws(()=>parseHeat(features('Heat_Vulnerability_Index',1,5)));
    assert.throws(()=>parseHeat(features('wrong',1)));
});
test('map absence is not a safe rating; invalid results fail closed',()=>{
    assert.equal(parseFlood(features('LAY_CLASS','Flood Planning Area')).status,'mapped');
    assert.equal(parseFlood({features:[]}).status,'no-match');
    assert.throws(()=>parseFlood(features('LAY_CLASS','Cultural Heritage')));
    assert.throws(()=>parseCount({count:0,exceededTransferLimit:true}));
    assert.throws(()=>parseCount({error:{code:500}}));
    assert.equal(parseCount({count:0}).status,'no-match');
    assert.equal(parseCount({count:2}).status,'mapped');
});
test('coastal erosion classifies exact scenario IDs and detects unexpected layers',()=>{
    const r=parseErosion({results:[{layerId:1},{layerId:9},{layerId:58}]});
    assert.equal(r.baseline.status,'mapped');
    assert.equal(r.late245.status,'mapped');
    assert.equal(r.mid585.status,'mapped');
    assert.equal(r.mid245.status,'no-match');
    assert.equal(r.late585.status,'no-match');
    assert.throws(()=>parseErosion({results:[{layerId:6}]}));
    assert.throws(()=>parseErosion({results:[{layerId:2,layerName:'Wrong layer'}]}));
    assert.equal(parseErosion({results:[{layerId:2,layerName:'nsw01_ssp245_2050_Rq_0990_Erase'}]}).mid245.status,'mapped');
});
test('independent service failures do not erase other evidence or send the address text',async()=>{
    const seen=[];
    const r=await getHazardScreening(-33.8568,151.2153,{fetchImpl:async input=>{
        const u=new URL(input);seen.push(u);assert.equal(u.searchParams.get('geometry'),'151.2153,-33.8568');
        assert.equal(u.protocol,'https:');
        if(u.pathname.includes('Heat_Vulnerability')) return {ok:true,json:async()=>features('Heat_Vulnerability_Index',5)};
        if(u.pathname.includes('Planning/Hazard')) return {ok:true,json:async()=>features('LAY_CLASS','Flood Planning Area')};
        if(u.pathname.includes('Fire/BFPL')) return {ok:false};
        if(u.pathname.endsWith('/identify')) return {ok:true,json:async()=>({results:[{layerId:5}]})};
        if(u.pathname.includes('/3/query'))return {ok:false};
        return {ok:true,json:async()=>({count:u.pathname.includes('/2/query')?1:0})};
    }});
    assert.equal(seen.length,9);
    assert.equal(r.heat.level,'high');assert.equal(r.flood.status,'mapped');assert.equal(r.bushfire.status,'unavailable');
    assert.equal(r.estuary.mid245.status,'mapped');assert.equal(r.estuary.mid585.status,'unavailable');
    assert.equal(r.estuary.baseline.status,'no-match');assert.equal(r.erosion.late585.status,'mapped');
    const outside=await getHazardScreening(-31.95,115.86,{fetchImpl:()=>{throw Error('Should not look up outside bounds');}});
    assert.equal(outside.heat.status,'outside-area');
});
test('display precision reflects scale; raw changes are not replaced with rounded ones',()=>{
    assert.equal(formatClimate(34.9,'mm',{signed:true}),'+35');
    assert.equal(formatClimate(1.2345,'°C',{signed:true}),'+1.2');
    assert.equal(formatClimate(1017.8,'mm'),'1,018');
    assert.equal(formatClimate(-0.01,'°C',{signed:true}),'−<0.1');
    assert.equal(formatClimate(0,'days'),'0');
    assert.equal(formatClimate(null,'mm'),'Unavailable');
    assert.equal(roundedClimate(7.49,'days'),7);
});

test('flood intersections preserve instrument, council and map record currency without inferring missing dates',()=>{
    const a={LAY_CLASS:'Flood Planning Area',EPI_NAME:'Example Local Environmental Plan',LGA_NAME:'EXAMPLE',CURRENCY_DATE:Date.UTC(2020,5,30)};
    const result=parseFlood({features:[{attributes:a},{attributes:a},{attributes:{LAY_CLASS:'Land subject to flooding'}}]});
    assert.deepEqual(result.designations,[{designation:'Flood Planning Area',instrument:'Example Local Environmental Plan',council:'EXAMPLE',currency:'2020-06-30'},{designation:'Land subject to flooding',instrument:null,council:null,currency:null}]);
    assert.deepEqual(result.classes,['Flood Planning Area','Land subject to flooding']);
    assert.equal(parseFlood({features:[]}).designations.length,0);
});
