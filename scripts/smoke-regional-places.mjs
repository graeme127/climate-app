// Run against the authorised live services from staging. No residential addresses.
// Optional state argument (e.g. TAS); all epochs reuse the same cell API responses.
import 'dotenv/config';
import { regionalPlaceClient } from '../backend-functions/regionalPlaces.js';
import { buildClimateReport, indraPeriods } from '../backend-functions/climateReport.js';
const points=[['Sydney','NSW'],['Melbourne','VIC'],['Brisbane','QLD'],['Adelaide','SA'],['Perth','WA'],['Hobart','TAS'],['Darwin','NT'],['Canberra','ACT']];
const state=process.argv[2]?.toUpperCase();
if(process.argv.length>3 || (state&&!points.some(p=>p[1]===state)))throw new Error('Usage: node scripts/smoke-regional-places.mjs [NSW|VIC|QLD|SA|WA|TAS|NT|ACT]');
const periodText=(p,models)=>p?`${p.count}/30`+(models!==undefined?` (${models} models)`:''):'missing';
let failed=0;
for(const [name,jurisdiction] of points.filter(p=>!state||p[1]===state)){
    try{
        const {places}=await regionalPlaceClient.search(name,jurisdiction);
        const match=places.find(p=>p.label.toUpperCase()===(name+', '+jurisdiction).toUpperCase());
        if(!match)throw new Error('No exact locality');
        const place=await regionalPlaceClient.get(match.id);
        for(const period of indraPeriods){
            const report=await buildClimateReport(place,{horizon:period.id});
            const ok=report.available&&!report.partial&&report.data.every(r=>r.available&&r.historicalPeriod?.count===30&&r.scenarios.every(s=>s?.period.count===30));
            console.log(name,jurisdiction,period.id,JSON.stringify(report.gridPosition),ok?'PASS':'INCOMPLETE');
            for(const r of report.data){
                console.log(' ',r.key,'obs',periodText(r.historicalPeriod),'RCP4.5',periodText(r.scenarios?.[0]?.period,r.scenarios?.[0]?.modelCount),'RCP8.5',periodText(r.scenarios?.[1]?.period,r.scenarios?.[1]?.modelCount));
            }
            if(!ok)failed++;
        }
    }catch(error){console.log(name,jurisdiction,'FAILED',error.message);failed++;}
}
if(failed)process.exitCode=1;
