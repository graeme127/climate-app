import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegionalPlaceClient, validatePlaceQuery, normalisePlace } from '../backend-functions/regionalPlaces.js';
import { reportCoverage } from '../backend-functions/reportCoverage.js';
const melbourne={id:'VIC_102000',name:'MELBOURNE',feature:'LOCALITY',category:'ADMINISTRATIVE AREA',authority:'VIC',latitude:-37.82429,longitude:144.97399};
test('locality query validates strict inputs, including apostrophes, and rejects address-like text',()=>{
    assert.deepEqual(validatePlaceQuery(" O'Connor ",'ACT'),{q:"O'Connor",state:'ACT'});
    for(const q of ['1 Melbourne','%','a','Melbourne_','Melbourne;DROP','A'.repeat(81),['Melbourne']])assert.throws(()=>validatePlaceQuery(q));
    assert.throws(()=>validatePlaceQuery('Melbourne','VIC OR 1=1'));
});
test('normalises GA official settlements and rejects non-settlements, impossible points and mismatches',()=>{
    assert.equal(normalisePlace(melbourne).label,'Melbourne, VIC');
    for(const a of [{...melbourne,feature:'RAIL STATION'},{...melbourne,latitude:null},{...melbourne,latitude:-80},{...melbourne,authority:'NSW'},{...melbourne,id:'invalid'}])assert.equal(normalisePlace(a),null);
    assert.deepEqual(reportCoverage(normalisePlace({...melbourne,id:'NSW_12345',authority:'NSW'}),{placeLocation:true}),{narclim:false,planning:false,national:false,mapLocation:false,placeLocation:true});
});
test('GA searches are bounded, deduplicated, cached and verified by exact official ID',async()=>{
    let requests=0;
    const client=createRegionalPlaceClient({fetchImpl:async url=>{
        requests++; assert.equal(url.hostname,'services.ga.gov.au');const where=url.searchParams.get('where');
        assert.match(where,/authority IN/);assert.match(where,/POPULATED PLACE/);
        const entries=where.includes('id=')?[melbourne]:[melbourne,{...melbourne,id:'VIC_102001',latitude:-37.822},{...melbourne,id:'VIC_102002',latitude:-37.9},{...melbourne,id:'VIC_102003',feature:'SHIP WRECK'}];
        return {ok:true,json:async()=>({features:entries.map(attributes=>({attributes}))})};
    }});
    const list=await client.search('Melbourne','VIC');
    assert.equal(list.places.length,2); await client.search('Melbourne','VIC');assert.equal(requests,1);
    assert.equal((await client.get('VIC_102000')).id,'VIC_102000');
    await assert.rejects(client.get('VIC_9999'),{status:404});
    await assert.rejects(client.get("VIC_' OR 1=1"),{status:400});
});
test('GA application errors and network failures are unavailable, not empty results',async()=>{
    const client=createRegionalPlaceClient({fetchImpl:async()=>({ok:true,json:async()=>({error:{code:400}})})});
    await assert.rejects(client.search('Hobart'),{status:503});
});
