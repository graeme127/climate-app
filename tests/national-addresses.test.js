import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseNationalAddress, validateNationalIndex, getNationalAddressMetadata, searchNationalAddresses, nationalFields } from '../backend-functions/nationalAddresses.js';
import { readHeader, parseCoreRow, scanGnafCore, verifyPreflight, createImporter } from '../scripts/import-gnaf-core.js';
import { reportCoverage } from '../backend-functions/reportCoverage.js';
const index='addresses_au_202611',release='2026-11';
const sample={id:'GAVIC123456789',label:'1 TEST STREET MELBOURNE VIC 3000',state:'VIC',postcode:'3000',lat:-37.81,lon:144.96,geocodeType:'PROPERTY CENTROID',release};
const mock=(hits)=>({ok:true,json:async()=>({hits})});
test('national address search exposes only label and identifier; exact lookup returns validated jurisdiction and provenance',async()=>{
    const body=[];
    const options={index,key:'test-key',host:'https://meili.example',fetchImpl:async(url,opts)=>{
        assert.equal(url,'https://meili.example/indexes/addresses_au_202611/search');
        assert.equal(opts.headers.Authorization,'Bearer test-key');body.push(JSON.parse(opts.body));
        return mock([sample]);
    }};
    assert.deepEqual(await searchNationalAddresses('Test Street Melbourne',options),[{id:sample.id,label:sample.label}]);
    assert.equal(body[0].q,'Test Street Melbourne');
    assert.equal(body[0].limit,7);
    assert.deepEqual(body[0].attributesToRetrieve,nationalFields);
    const a=await getNationalAddressMetadata(sample.id,options);
    assert.equal(body[1].filter,`id = "${sample.id}"`);
    assert.equal(a.state,'VIC');assert.equal(a.LATITUDE,-37.81);assert.equal(a.coordinateSystem,'GDA2020');assert.equal(a.addressRelease,release);
});
test('national lookup fails closed for incorrect IDs, stale release and missing or invalid geocode',async()=>{
    const opts={index,key:'test',host:'https://example.test',fetchImpl:async()=>mock([])};
    await assert.rejects(()=>getNationalAddressMetadata(sample.id,opts),{status:404});
    await assert.rejects(()=>getNationalAddressMetadata('bad";',opts),{status:400});
    for(const hits of [[{...sample,id:'GAVIC123459999'}],[{...sample,release:'2026-08'}],[{...sample,lat:null}],[sample,sample]]) await assert.rejects(()=>getNationalAddressMetadata(sample.id,{...opts,fetchImpl:async()=>mock(hits)}),{status:503});
    assert.throws(()=>validateNationalIndex('addresses2'));
    assert.throws(()=>validateNationalIndex('addresses_au_202613'));
    assert.throws(()=>parseNationalAddress({...sample,lon:0}));
});
test('G-NAF parser handles documented PSV fields, preserves leading-zero postcodes and rejects missing coords',()=>{
    const header=readHeader('\uFEFFADDRESS_DETAIL_PID|ADDRESS_LABEL|STATE|POSTCODE|GEOCODE_TYPE|LONGITUDE|LATITUDE|');
    const line='GANT123456789|1 TEST STREET DARWIN NT 0800|NT|0800|PROPERTY CENTROID|130.85|-12.46|';
    const row=parseCoreRow(line,header,release);
    assert.equal(row.postcode,'0800');assert.equal(row.lon,130.85);assert.equal(row.lat,-12.46);assert.equal(row.state,'NT');
    assert.throws(()=>parseCoreRow(line.replace('-12.46',''),header,release));
    assert.throws(()=>readHeader('ID|LOCATION'));
});
test('streaming preflight batches records, checks all jurisdictions, and rejects retired input',async()=>{
    const dir=await mkdtemp(path.join(os.tmpdir(),'gnaf-core-'));
    try{
        const file=path.join(dir,'GNAF_CORE.psv');
        const header='ADDRESS_DETAIL_PID|ADDRESS_LABEL|STATE|POSTCODE|LATITUDE|LONGITUDE|GEOCODE_TYPE';
        const states=['ACT','NSW','NT','QLD','SA','TAS','VIC','WA'];
        const rows=states.map((state,i)=>`GA${state}ABC${i}12345|TEST LOCATION ${state}|${state}|3000|-33|151|PROPERTY CENTROID`);
        await writeFile(file,[header,...rows].join('\n'));
        const batches=[];
        const stats=await scanGnafCore(file,release,{batchSize:3,onBatch:async batch=>batches.push(batch)});
        assert.equal(stats.total,8);assert.equal(stats.valid,8);assert.equal(stats.states.WA,1);
        assert.deepEqual(batches.map(b=>b.length),[3,3,2]);
        assert.equal(verifyPreflight(stats,{minRows:8}),true);
        assert.throws(()=>verifyPreflight(stats));
        assert.throws(()=>verifyPreflight({...stats,states:{...stats.states,TAS:0}},{minRows:8}));
        await assert.rejects(scanGnafCore(path.join(dir,'GNAF_CORE_RETIRED.psv'),release));
    }finally{await rm(dir,{recursive:true,force:true});}
});
test('staged importer creates new release index, configures exact filters, waits for tasks and checks counts',async()=>{
    const calls=[];
    let taskUid=0;
    const importer=createImporter({host:'https://meili.example',key:'write-test',sleep:async()=>{},fetchImpl:async(url,opts)=>{
        const p=new URL(url).pathname;const body=opts.body?JSON.parse(opts.body):null;calls.push({p,method:opts.method,body});
        if(p.startsWith('/tasks/'))return {ok:true,json:async()=>({status:'succeeded'})};
        if(p.endsWith('/stats'))return {ok:true,json:async()=>({numberOfDocuments:1,isIndexing:false})};
        if(p.endsWith('/search'))return mock([sample]);
        return {ok:true,json:async()=>({taskUid:++taskUid})};
    }});
    await importer.create(index);await importer.add(index,[sample]);
    assert.equal(calls[0].body.uid,index);
    assert.deepEqual(calls.find(c=>c.p.endsWith('/settings')).body.filterableAttributes,['id','state']);
    assert.equal(await importer.verify(index,{valid:1,release,sampleByState:{VIC:sample.id}}),1);
    await assert.rejects(importer.verify(index,{valid:2,release,sampleByState:{}}));
    assert.ok(!calls.some(c=>c.method==='DELETE'));
});
test('NSW and ACT outlooks and NSW planning context are jurisdiction-gated',()=>{
    assert.equal(reportCoverage({state:'NSW'}).planning,true);
    assert.equal(reportCoverage({state:'ACT'}).narclim,true);
    assert.equal(reportCoverage({state:'ACT'}).planning,false);
    for(const state of ['VIC','TAS','QLD','NT','WA','SA','OT']) assert.deepEqual(reportCoverage({state,addressSource:'G-NAF Core'}),{narclim:false,planning:false,national:true,mapLocation:false});
    assert.equal(reportCoverage({}).planning,true);
    assert.equal(reportCoverage({}, {demo:true}).narclim,true);
});
