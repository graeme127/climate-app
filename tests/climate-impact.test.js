import test from 'node:test';
import assert from 'node:assert/strict';
import { climateImpactStatements } from '../backend-functions/climateImpact.js';

const period={start:1986,end:2005};
const row=(key,change45,change85,range)=>({key,change45,change85,units:'°C',historicalPeriod:period,scenarios:[{},{}],modelChange:[range,null]});

test('summaries follow scenario, direction and displayed magnitudes',()=>{
    const data=[row('temperature','+1.3','+3.2'),row('heat','+2.5','0.0'),row('rainfall','-22.0','+10.0',{lowChange:'-30.0',highChange:'+5.0'})];
    const initial=climateImpactStatements(data,0);
    assert.match(initial[0].text,/1.3°C warmer/);
    assert.match(initial[1].text,/2.5 more days per year/);
    assert.match(initial[2].text,/22.0 mm per year lower/);
    assert.match(initial[2].text,/both wetter and drier/);
    assert.match(initial[2].text,/does not establish drought or flood risk/);
    const next=climateImpactStatements(data,1);
    assert.match(next[0].text,/3.2°C warmer/);
    assert.match(next[1].text,/little change/);
    assert.match(next[2].text,/10.0 mm per year higher/);
});
test('missing data are not treated as zero and demo fire weather is qualified',()=>{
    const items=climateImpactStatements([row('heat','Unavailable',null),row('rainfall',false,null),row('fire','+1.0','+2.0')],0,{demo:true});
    assert.match(items[0].text,/cannot be estimated/);
    assert.match(items[1].text,/cannot be estimated/);
    assert.match(items[2].text,/Historical example only/);
    assert.match(items[2].text,/not a property bushfire-risk estimate/);
});
