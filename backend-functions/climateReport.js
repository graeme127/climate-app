import { createClimateClient, iwio } from './indrawebIO.js';
import { climateImpactStatements } from './climateImpact.js';
import { formatClimate, historicalMean } from './climatePrecision.js';
import { buildPropertySummary } from './propertySummary.js';
import { createDataOverviewBoxData } from './indrawebWrangle.js';

const demoClient = createClimateClient({ demo: true });
const scenarioNames = ['rcp45', 'rcp85'];
export const indraPeriods = [
    {id:'near',label:'2030s',years:'2016-2045',start:2016,end:2045},
    {id:'mid',label:'2050s',years:'2036-2065',start:2036,end:2065},
    {id:'late',label:'2070s',years:'2056-2085',start:2056,end:2085}
];
const temperature = { key:'temperature',name:'Annual mean temperature',units:'°C',description:'The average temperature across each year.',observation:'getAnnualObservations',projection:'getAnnualProjections',parameters:{variable:'tavg'} };
const heat = { key:'heat',name:'Hot days',units:'days/year',description:'Days with a maximum temperature of 35°C or higher.',observation:'getAnnualThresholdObservations',projection:'getAnnualThresholdProjections',parameters:{variable:'tmax',threshold:35,operator:'>='} };
const rainfall = {key:'rainfall',name:'Annual rainfall',units:'mm/year',description:'The average total rainfall received per year. This is not a flood or drought risk estimate.',observation:'getAnnualObservations',projection:'getAnnualProjections',parameters:{variable:'precip'}};
const retiredFire = { key:'fire',name:'Fire weather days',units:'days/year',description:'Historical sample only: days meeting the Forest Fire Danger Index (FFDI) threshold of 25. The live Indra FFDI data were retired in August 2026.',observation:'getAnnualFFDIObservations',projection:'getAnnualFFDIProjections',parameters:{threshold:25} };
export const indicators = [temperature,heat,rainfall];
const demoIndicators=[temperature,heat,retiredFire];

// Documented Indra 0.05° grid. Send its cell centre rather than residential
// coordinates, so all positions in the same regional cell share cached data.
export function indraGridPosition(lat,lon) {
    const bounds={west:111.975,south:-44.525,east:156.275,north:-9.975,cell:.05};
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<bounds.south||lat>=bounds.north||lon<bounds.west||lon>=bounds.east)return null;
    const centre=(value,origin)=>Number((origin+(Math.floor((value-origin)/bounds.cell+1e-10)+.5)*bounds.cell).toFixed(3));
    return {lat:centre(lat,bounds.south),lon:centre(lon,bounds.west)};
}
export function selectProjection(payload,scenario,period) {
    if(!Array.isArray(payload?.data))return null;
    const selected=payload.data.filter(row=>row?.rcp===scenario&&row?.yearRange===period.years&&typeof row.model==='string'&&row.model.trim());
    // A duplicate model/period record is ambiguous; do not silently select one.
    if(new Set(selected.map(row=>row.model)).size!==selected.length)return null;
    const data=selected.map(row=>({...row,yearValue:Array.isArray(row.yearValue)?row.yearValue.filter(v=>Number(v?.year)>=period.start&&Number(v?.year)<=period.end):[]}));
    return data.length?{data}:null;
}
export async function buildClimateReport(address,{demo=false,client=demo?demoClient:iwio,horizon='near'}={}) {
    const period=indraPeriods.find(p=>p.id===horizon);
    if(!period || (demo&&horizon!=='near'))throw new RangeError('Invalid climate projection period');
    const list=demo?demoIndicators:indicators;
    const position=demo?{}:indraGridPosition(address.LATITUDE,address.LONGITUDE);
    if(!position){ const data=list.map(indicator=>({...indicator,available:false,incomplete:true})); return {data, formatClimate, historicalMean, propertySummary:buildPropertySummary(list.map(indicator=>({key:indicator.key,results:{}})),indraPeriods,{demo}), impactSummaries:scenarioNames.map((_,i)=>climateImpactStatements(data,i,{demo})),partial:true,available:false,outsideCoverage:true,period,periods:indraPeriods}; }
    const past={...position,startYear:1993,endYear:2022};
    const future={...position,years:demo?period.years:indraPeriods.map(p=>p.years).join(',')};
    const fulfilled=response=>response.status==='fulfilled'?response.value:null;
    const settled=await Promise.all(list.map(async indicator=>{
        // Live API supports both emissions pathways and all epochs in one
        // request. Thus one new grid cell costs six calls, not 3 × 2 × 3+3.
        const requests=demo?[
            client[indicator.observation]({...past,...indicator.parameters}),
            ...scenarioNames.map(emission=>client[indicator.projection]({...future,...indicator.parameters,emission}))
        ]:[
            client[indicator.observation]({...past,...indicator.parameters}),
            client[indicator.projection]({...future,...indicator.parameters,emission:scenarioNames.join(',')})
        ];
        const responses=await Promise.allSettled(requests);
        const rawObservations=fulfilled(responses[0]);
        const observations=demo?rawObservations:{data:Array.isArray(rawObservations?.data)?rawObservations.data.filter(row=>Number(row?.year)>=past.startYear&&Number(row?.year)<=past.endYear):[]};
        const results=Object.fromEntries((demo?[period]:indraPeriods).map(p=>{
            const projections=demo?responses.slice(1).map(fulfilled):scenarioNames.map(scenario=>selectProjection(fulfilled(responses[1]),scenario,p));
            return [p.id,createDataOverviewBoxData(indicator.name,indicator.units,observations,projections)];
        }));
        const result=results[period.id];
        const missing=responses.some(response=>response.status==='rejected')||!result?.historicalPeriod||result.scenarios.some(scenario=>!scenario);
        const incomplete=missing||(!demo&&(result?.historicalPeriod?.count!==30||result?.scenarios?.some(scenario=>scenario?.period.count!==30)));
        return {key:indicator.key,results,row:{...indicator,...result,available:Boolean(result),incomplete}};
    }));
    const data=settled.map(entry=>entry.row);
    return {data,formatClimate,historicalMean,propertySummary:buildPropertySummary(settled,indraPeriods,{demo}),impactSummaries:scenarioNames.map((_,i)=>climateImpactStatements(data,i,{demo})),partial:data.some(row=>row.incomplete),available:data.some(row=>row.available),outsideCoverage:false,period,periods:indraPeriods,gridPosition:demo?null:position};
}
