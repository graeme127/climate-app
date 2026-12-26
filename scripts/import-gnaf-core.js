// Import only the active Geoscape G-NAF Core PSV (not GNAF_CORE_RETIRED).
// Default is a read-only preflight; --apply requires a fresh release index.
// No credentials, addresses or coordinates are printed during import.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { nationalFields, parseNationalAddress, supportedStates, validateNationalIndex } from '../backend-functions/nationalAddresses.js';

const columns=['ADDRESS_DETAIL_PID','ADDRESS_LABEL','STATE','POSTCODE','LATITUDE','LONGITUDE','GEOCODE_TYPE'];
export const mainlandStates=supportedStates.filter(s=>s!=='OT');
export function readHeader(line) {
    const names=line.replace(/^\uFEFF/,'').split('|').map(value=>value.trim());
    if(names.at(-1)==='') names.pop();
    if (new Set(names).size!==names.length || columns.some(name=>!names.includes(name))) throw new Error('Expected active G-NAF Core PSV columns; check the source file.');
    return names;
}
export function parseCoreRow(line,header,release) {
    const values=line.split('|');
    if (values.length === header.length+1 && values.at(-1)==='') values.pop();
    if(values.length!==header.length) throw new Error('Wrong number of PSV fields');
    const field=name=>values[header.indexOf(name)].trim();
    const rawLat=field('LATITUDE'),rawLon=field('LONGITUDE');
    const coordinate=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
    if(!coordinate.test(rawLat)||!coordinate.test(rawLon)) throw new Error('Invalid coordinate');
    return parseNationalAddress({
        id:field('ADDRESS_DETAIL_PID'),label:field('ADDRESS_LABEL').replace(/\s+/g,' '),
        state:field('STATE'),postcode:field('POSTCODE'),lat:Number(rawLat),lon:Number(rawLon),
        geocodeType:field('GEOCODE_TYPE'),release
    });
}
export async function scanGnafCore(file,release,{onBatch=async()=>{},batchSize=25000}={}) {
    if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(release)) throw new Error('Release must be YYYY-MM');
    if(!/gnaf[_-]?core/i.test(path.basename(file))||/retired/i.test(path.basename(file))||!file.toLowerCase().endsWith('.psv')) throw new Error('Choose the active GNAF_CORE PSV, not a retired or full relational file.');
    if(!Number.isInteger(batchSize)||batchSize<1||batchSize>50000) throw new Error('Invalid batch size');
    const stream=createReadStream(file,{encoding:'utf8'});
    const lines=createInterface({input:stream,crlfDelay:Infinity});
    let header,batch=[],total=0,valid=0,rejected=0;
    const states=Object.fromEntries(supportedStates.map(s=>[s,0]));
    const sampleByState={};
    try {
        for await(const line of lines) {
            if(!header){header=readHeader(line);continue;}
            if(!line.trim())continue;
            total++;
            let row;
            try {row=parseCoreRow(line,header,release);} catch {rejected++;continue;}
            valid++;states[row.state]++;
            if(!sampleByState[row.state]) sampleByState[row.state]=row.id;
            batch.push(row);
            if(batch.length>=batchSize){await onBatch(batch);batch=[];}
        }
        if(!header) throw new Error('PSV source is empty');
        if(batch.length)await onBatch(batch);
        return {release,total,valid,rejected,states,sampleByState};
    } finally {lines.close();stream.destroy();}
}
export function verifyPreflight(summary,{minRows=10000000,maxRejectedFraction=.001}={}) {
    if(summary.valid<minRows||mainlandStates.some(s=>!summary.states[s])||summary.rejected/Math.max(summary.total,1)>maxRejectedFraction) {
        throw new Error('Catalogue failed nationwide completeness/quality sanity checks. Do not enable it.');
    }
    return true;
}
export function createImporter({host,key,fetchImpl=fetch,sleep=delay,taskTimeoutMs=30*60*1000}={}) {
    if(!host||!key)throw new Error('MEILI_IMPORT_HOST and MEILI_IMPORT_KEY are required for indexing.');
    const base=host.replace(/\/$/,'');
    const request=async (route,method='GET',body)=>{
        const response=await fetchImpl(base+route,{method,headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(60000),redirect:'error'});
        if(!response.ok)throw new Error(`Indexing API returned HTTP ${response.status}.`);
        return response.json();
    };
    async function waitTask(task) {
        const uid=task?.taskUid;
        if(!Number.isInteger(uid)||uid<0)throw new Error('Indexing task was not accepted.');
        const expires=Date.now()+taskTimeoutMs;
        while(Date.now()<expires){
            const data=await request('/tasks/'+uid);
            if(data.status==='succeeded')return data;
            if(data.status==='failed'||data.status==='canceled')throw new Error(`Indexing task ${uid} did not succeed.`);
            if(!['enqueued','processing'].includes(data.status))throw new Error('Unexpected indexing status');
            await sleep(1500);
        }
        throw new Error(`Indexing task ${uid} timed out; inspect it before retrying.`);
    }
    return {
        async create(index){
            validateNationalIndex(index);
            // POST /indexes fails if this UID already exists; never update a live index.
            await waitTask(await request('/indexes','POST',{uid:index,primaryKey:'id'}));
            await waitTask(await request(`/indexes/${index}/settings`,'PATCH',{
                searchableAttributes:['label','postcode','state'],
                displayedAttributes:nationalFields,
                filterableAttributes:['id','state'],
                typoTolerance:{disableOnAttributes:['postcode']}
            }));
        },
        async add(index,batch){validateNationalIndex(index);await waitTask(await request(`/indexes/${index}/documents?primaryKey=id`,'POST',batch));},
        async verify(index,summary){
            validateNationalIndex(index);
            const stats=await request(`/indexes/${index}/stats`);
            if(stats.numberOfDocuments!==summary.valid||stats.isIndexing)throw new Error('Indexed record count differs from validated PSV count (possible duplicates or incomplete import).');
            for(const state of Object.keys(summary.sampleByState)){
                const id=summary.sampleByState[state];
                const payload=await request(`/indexes/${index}/search`,'POST',{q:'',filter:`id = "${id}"`,limit:2,attributesToRetrieve:nationalFields});
                if(payload.hits?.length!==1)throw new Error(`Indexed lookup check failed for ${state}.`);
                const found=parseNationalAddress(payload.hits[0]);
                if(found.id!==id||found.state!==state||found.release!==summary.release)throw new Error(`Indexed lookup check failed for ${state}.`);
            }
            return stats.numberOfDocuments;
        }
    };
}
function publicSummary(summary){const {sampleByState,...safe}=summary;return safe;}
async function main() {
    const [file,release,flag,index,...extra]=process.argv.slice(2);
    if(!file||!release||extra.length||(flag&&flag!=='--apply')||(flag==='--apply'&&!index)||(!flag&&index)){
        throw new Error('Usage: node scripts/import-gnaf-core.js GNAF_CORE.psv YYYY-MM [--apply addresses_au_YYYYMM]');
    }
    console.log('Validating active G-NAF Core source…');
    const summary=await scanGnafCore(file,release);
    console.log(JSON.stringify(publicSummary(summary),null,2));
    verifyPreflight(summary);
    if(!flag){console.log('Preflight passed. No index or deployment was changed. Compare state totals with the release report before importing.');return;}
    validateNationalIndex(index);
    if(!index.startsWith('addresses_au_'+release.replace('-','')))throw new Error('Index date must match source release.');
    const importer=createImporter({host:process.env.MEILI_IMPORT_HOST,key:process.env.MEILI_IMPORT_KEY});
    await importer.create(index);
    let uploaded=0;
    const second=await scanGnafCore(file,release,{onBatch:async batch=>{
        await importer.add(index,batch);uploaded+=batch.length;
        if(uploaded%250000===0||uploaded===summary.valid)console.log(`Indexed ${uploaded} records`);
    }});
    if(JSON.stringify(publicSummary(second))!==JSON.stringify(publicSummary(summary)))throw new Error('Source changed during indexing. Do not activate this index.');
    const count=await importer.verify(index,second);
    console.log(`Verified ${count} records in ${index}. Index is staged only; no live settings were changed.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(error=>{console.error(error.message);process.exitCode=1;});
