import { test } from 'node:test';
import assert from 'node:assert/strict';
let appModule;
try { appModule = await import('../server.js'); } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !/package '(express|ejs|dotenv)'/.test(error.message)) throw error;
}

test('HTTP routes render home, sample report, errors and guard secret endpoint', { skip: !appModule && !process.env.CI ? 'Application dependencies not installed' : false }, async () => {
    assert.ok(appModule, 'CI must install dependencies before testing');
    const server = appModule.createApp().listen(0, '127.0.0.1');
    try {
        await new Promise((resolve, reject) => { server.on('listening', resolve); server.on('error', reject); });
        const base = `http://127.0.0.1:${server.address().port}`;
        const home = await fetch(base); assert.equal(home.status, 200); const homeHtml = await home.text(); assert.match(homeHtml, /Your home\. Your climate\. Your future\./); assert.match(homeHtml, /<title>Climometer — Your home\. Your climate\. Your future\.<\/title>/); assert.match(homeHtml, /aria-label="Climometer home">climometer<\/a>/); assert.doesNotMatch(homeHtml, /class="sky-sample"/); assert.match(homeHtml, /href="\/climate-science"/); assert.match(homeHtml, /href="\/actions"/);
        const demo = await fetch(`${base}/data-overview?address=demo`); assert.equal(demo.status, 200); const html = await demo.text();
        assert.match(html, /aria-label="Climometer home"/); assert.match(html, /Sample data only/); assert.match(html, /Illustrative example only/); assert.doesNotMatch(html, /Comparisons are being prepared/); assert.match(html, /2016–2045/); assert.match(html, /Fire weather days/); assert.match(html, /Model means/); assert.doesNotMatch(html, /2050 projection/); assert.doesNotMatch(html, /summary-legend-title|summary-rating-label/); assert.match(html, /aria-label="About the colour key"/); assert.match(html, /At least as big as the usual year-to-year variation/); assert.match(homeHtml, /<svg class="search-pin"/);
        assert.equal((await fetch(`${base}/data-overview`)).status, 400);
        const key = await fetch(`${base}/meilikey`); assert.equal(key.status, 410); assert.doesNotMatch(await key.text(), /fixture-key/);
        assert.equal((await fetch(`${base}/printEnv`)).status, 404);
        assert.equal((await fetch(`${base}/evidence`)).status, 200);
        const science = await fetch(`${base}/climate-science`); assert.equal(science.status, 200); const scienceHtml = await science.text(); assert.match(scienceHtml, /The extra carbon has a fingerprint/); assert.match(scienceHtml, /observations through 2025/); assert.match(scienceHtml, /429 ppm on 24 December 2026/); assert.match(homeHtml, /favicon-32x32\.png\?v=climometer-20261227/);
        for (const asset of ['favicon-16x16.png','favicon-32x32.png','apple-touch-icon.png','android-chrome-192x192.png','android-chrome-512x512.png']) { const icon = await fetch(`${base}/${asset}?v=climometer-20261227`); assert.equal(icon.status,200); assert.match(icon.headers.get('content-type'), /image\/png/); }
        for (const asset of ['ice-core-history.png','labe-co2-800k-2025.png']) { const image = await fetch(`${base}/images/science/${asset}`); assert.equal(image.status,200); assert.match(image.headers.get('content-type'),/image\/png/); }
        const actions=await fetch(`${base}/actions`); assert.equal(actions.status,200); assert.match(await actions.text(), /4.7 trillion/);
        const invalid = await fetch(`${base}/api/narclim`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({lat:-45,lon:151}) });
        assert.equal(invalid.status, process.env.USETESTDATA === 'true' ? 503 : 400);
        assert.equal(invalid.headers.get('cache-control'), 'private, no-store');
        const planning = await fetch(`${base}/api/planning-context`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:'invalid',lon:150})});
        assert.equal(planning.status, process.env.USETESTDATA === 'true' ? 503 : 400);
        assert.equal(planning.headers.get('cache-control'),'private, no-store');
        assert.match(html, /Local property checks and data sources/);
        assert.match(html, /CSIRO Indra \(CMIP5\)/);
        assert.match(html, /No hazard result is assumed for this sample/);
        assert.doesNotMatch(html, /id="planning-load"/);
        assert.equal((await fetch(`${base}/politics`)).status, 200);
        assert.equal((await fetch(`${base}/api/addresses`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: '{"q":"a"}' })).status, 400);
    } finally { await new Promise(resolve => server.close(resolve)); }
});

test('national mode routes the exact address, horizon and pathway without NSW-only layers', {skip: !appModule && !process.env.CI ? 'Application dependencies not installed' : false}, async()=>{
    const {createServer}=await import('node:http');
    const {nationalAddressFixture,nationalClimateFixture}=await import('./national-fixture.js');
    const fixtureServer=createServer((req,res)=>{
        assert.equal(req.url,'/indexes/addresses_au_202611/search');
        let body='';
        req.on('data',chunk=>{body+=chunk;});
        req.on('end',()=>{
            const query=JSON.parse(body);
            res.setHeader('Content-Type','application/json');
            res.end(JSON.stringify({hits:query.filter==='id = "GAVIC12345"'||query.q==='Melbourne'?[nationalAddressFixture]:[]}));
        });
    }).listen(0,'127.0.0.1');
    await new Promise(resolve=>fixtureServer.once('listening',resolve));
    const settings={NATIONAL_ADDRESS_INDEX:'addresses_au_202611',SEARCHKEY:'fixture-only',SEARCH_HOST:`http://127.0.0.1:${fixtureServer.address().port}`,USETESTDATA:'false'};
    const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
    Object.assign(process.env,settings);
    const server=appModule.createApp({climateClient:nationalClimateFixture}).listen(0,'127.0.0.1');
    try {
        await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
        const base=`http://127.0.0.1:${server.address().port}`;
        assert.match(await (await fetch(base)).text(),/Enter an Australian street address/);
        const search=await fetch(base+'/api/addresses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:'Melbourne'})});
        assert.deepEqual((await search.json()).results,[{id:nationalAddressFixture.id,label:nationalAddressFixture.label}]);
        const response=await fetch(base+'/data-overview?address=GAVIC12345&horizon=late&scenario=rcp85');
        assert.equal(response.status,200);
        assert.equal(response.headers.get('cache-control'),'private, no-store');
        const html=await response.text();
        assert.match(html,/Explore regional climate projections/);
        assert.match(html,/Comparisons are being prepared/);
        assert.match(html,/Illustrative example only/);
        assert.match(html,/Annual rainfall/);
        assert.match(html,/id="mp-generate"/);
        assert.match(html,/2056–2085/);
        assert.match(html,/G-NAF Core 2026-11 · VIC/);
        assert.match(html,/<h1 class="report-address">Example street<\/h1><p class="report-address-locality">Melbourne VIC 3000<\/p>/);
        assert.match(html,/id="btn-rcp85" value="rcp85" checked/);
        assert.match(html,/horizon=mid&amp;scenario=rcp85/);
        assert.doesNotMatch(html,/id="nsw-projections"|id="planning-context"|Fire weather days/);
        assert.equal((await fetch(base+'/data-overview?address=GAVIC12345&horizon=bad')).status,400);
        assert.equal((await fetch(base+'/data-overview?address=GAVIC12345&scenario=bad')).status,400);
    } finally {
        for(const [k,v] of Object.entries(previous)) {if(v===undefined)delete process.env[k];else process.env[k]=v;}
        await Promise.all([new Promise(resolve=>server.close(resolve)),new Promise(resolve=>fixtureServer.close(resolve))]);
    }
});

test('regional place preview is separately labelled and never exposes property or NSW-only features', {skip: !appModule && !process.env.CI ? 'Application dependencies not installed' : false}, async()=>{
    const {nationalClimateFixture}=await import('./national-fixture.js');
    const previous={ENABLE_REGIONAL_PLACES:process.env.ENABLE_REGIONAL_PLACES,USETESTDATA:process.env.USETESTDATA};
    Object.assign(process.env,{ENABLE_REGIONAL_PLACES:'true',USETESTDATA:'false'});
    const place={id:'VIC_102000',label:'Melbourne, VIC',state:'VIC',feature:'LOCALITY',LATITUDE:-37.82429,LONGITUDE:144.97399};
    const placeClient={search:async()=>({places:[place],truncated:false}),get:async()=>place};
    const server=appModule.createApp({climateClient:nationalClimateFixture,placeClient}).listen(0,'127.0.0.1');
    try{
        await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
        const base='http://127.0.0.1:'+server.address().port;
        assert.match(await (await fetch(base)).text(),/Outside NSW\? Explore by town or suburb/);
        const search=await fetch(base+'/places?q=Melbourne&state=VIC');
        assert.equal(search.status,200);assert.match(await search.text(),/data-overview\?place=VIC_102000/);
        assert.equal((await fetch(base+'/places?q=123+Melbourne')).status,400);
        const response=await fetch(base+'/data-overview?place=VIC_102000&horizon=late&scenario=rcp85');
        assert.equal(response.status,200);const html=await response.text();
        assert.match(html,/Regional climate outlook · Preview/);assert.match(html,/Melbourne, VIC/);assert.match(html,/place=VIC_102000&amp;horizon=mid&amp;scenario=rcp85/);
        assert.match(html,/Regional outlook only/);assert.match(html,/Annual rainfall/);
        assert.doesNotMatch(html,/id="nsw-projections"|id="hazard-screening"|id="location-map"|id="mp-generate"|id="comparison"|Property climate report/);
        assert.equal((await fetch(base+'/data-overview?place=VIC_102000&address=demo')).status,400);
        process.env.ENABLE_REGIONAL_PLACES='false';
        assert.equal((await fetch(base+'/places')).status,404);
        assert.equal((await fetch(base+'/data-overview?place=VIC_102000')).status,400);
    }finally{for(const [key,val] of Object.entries(previous)){if(val===undefined)delete process.env[key];else process.env[key]=val;}await new Promise(resolve=>server.close(resolve));}
});


test('coordinate reports accept decimal locations without identifying a property', {skip: !appModule && !process.env.CI ? 'Application dependencies not installed' : false}, async()=>{
    const {nationalClimateFixture}=await import('./national-fixture.js');
    const previous=process.env.USETESTDATA;
    process.env.USETESTDATA='false';
    const server=appModule.createApp({climateClient:nationalClimateFixture}).listen(0,'127.0.0.1');
    try{
        await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
        const base='http://127.0.0.1:'+server.address().port;
        const home=await (await fetch(base)).text();
        assert.match(home,/Enter coordinates instead/);
        assert.doesNotMatch(home,/Choose an address from the suggested results/);
        const post=(params,path='/data-overview')=>fetch(base+path,{method:'POST',body:new URLSearchParams(params)});
        const response=await post({coordinates:'-33.8688, 151.2093',horizon:'late',scenario:'rcp85'});
        assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
        const html=await response.text();
        assert.match(html,/Coordinate-based climate report/);
        assert.match(html,/Selected location/);
        assert.match(html,/33.8688°S, 151.2093°E/);
        assert.match(html,/id="location-map" data-lat="-33.8688" data-lon="151.2093"/);
        assert.match(html,/2056–2085/);
        assert.match(html,/id="btn-rcp85" value="rcp85" checked/);
        assert.match(html,/name="coordinates" value="-33.8688, 151.2093"/);
        assert.doesNotMatch(html,/id="(?:mp-generate|hazard-screening|nsw-projections|comparison)"|Property climate report/);
        for(const coordinates of ['-60,151','151,-33','invalid','-33,151 extra']) assert.equal((await post({coordinates})).status,400);
        assert.equal((await post({coordinates:'-33,151'},'/data-overview?address=demo')).status,400);
        assert.equal((await post([['coordinates','-33,151'],['coordinates','-34,151']])).status,400);
        assert.equal((await post({coordinates:'-33,151',address:'demo'})).status,400);
    }finally{if(previous===undefined)delete process.env.USETESTDATA;else process.env.USETESTDATA=previous;await new Promise(resolve=>server.close(resolve));}
});
