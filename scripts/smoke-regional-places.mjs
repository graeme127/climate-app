// Run once against the authorised live services from staging. No residential addresses.
import 'dotenv/config';
import { regionalPlaceClient } from '../backend-functions/regionalPlaces.js';
import { buildClimateReport } from '../backend-functions/climateReport.js';
const points=[['Sydney','NSW'],['Melbourne','VIC'],['Brisbane','QLD'],['Adelaide','SA'],['Perth','WA'],['Hobart','TAS'],['Darwin','NT'],['Canberra','ACT']];
let failed=0;
for(const [name,state] of points){
    try{
        const {places}=await regionalPlaceClient.search(name,state);
        const match=places.find(p=>p.label.toUpperCase()===(name+', '+state).toUpperCase());
        if(!match)throw new Error('No exact locality');
        const place=await regionalPlaceClient.get(match.id);
        const report=await buildClimateReport(place);
        const ok=report.available&&!report.partial&&report.data.every(r=>r.available&&r.historicalPeriod?.count===30&&r.scenarios.every(s=>s?.period.count===30));
        console.log(name,state,ok?'PASS':'INCOMPLETE',report.data.map(r=>r.key+':'+(r.available?'ok':'missing')).join(' '));
        if(!ok)failed++;
    }catch(error){console.log(name,state,'FAILED',error.message);failed++;}
}
if(failed)process.exitCode=1;
