// Synthetic data for automated UI/HTTP checks only: not observations or projections.
import { indraPeriods } from '../backend-functions/climateReport.js';
export const nationalAddressFixture={id:'GAVIC12345',label:'Example street, Melbourne VIC 3000',state:'VIC',postcode:'3000',lat:-37.8123,lon:144.963,geocodeType:'PROPERTY',release:'2026-11'};
const annual=(start,end,value)=>Array.from({length:end-start+1},(_,i)=>({year:start+i,value:value+i/100}));
export const nationalClimateFixture={
    getAnnualObservations:async({variable})=>({data:annual(1993,2022,variable==='precip'?700:15)}),
    getAnnualThresholdObservations:async()=>({data:annual(1993,2022,3)}),
    getAnnualProjections:async({variable})=>({data:indraPeriods.flatMap((p,i)=>['rcp45','rcp85'].flatMap((rcp,j)=>['model-a','model-b'].map((model,k)=>({yearRange:p.years,rcp,model,yearValue:annual(p.start,p.end,(variable==='precip'?690:16)+i*2+j+k/2)}))))}),
    getAnnualThresholdProjections:async()=>({data:indraPeriods.flatMap((p,i)=>['rcp45','rcp85'].flatMap((rcp,j)=>['model-a','model-b'].map((model,k)=>({yearRange:p.years,rcp,model,yearValue:annual(p.start,p.end,5+i*2+j+k)}))))})
};
