// Each source is a screening of the selected point, not a lot or building assessment.
import { getPlanningContext, validPlanningCoordinates } from './planningContext.js';
const host = 'https://mapprod';
const heatUrl = host+'2.environment.nsw.gov.au/arcgis/rest/services/UHGC/Heat_Vulnerability_Index_2022/MapServer/0/query';
const floodUrl = host+'3.environment.nsw.gov.au/arcgis/rest/services/Planning/Hazard/MapServer/1/query';
const estuaryUrl = host+'4.environment.nsw.gov.au/arcgis/rest/services/EDP/MarineHazards_Estuary_Inundation_2025/MapServer/';
const erosionUrl = host+'4.environment.nsw.gov.au/arcgis/rest/services/EDP/MarineHazards_Erased_for_Exposure/MapServer/identify';
export const floodClasses = ['1 in 100 AEP Flood Extent','1 in 100 year flood extents','Level of Probable Maximum Flood','Probable Maximum Flood Line','Flood Planning Area','Flood Prone and Major Creeks Land','Land subject to flooding','Dungog Tailwater Area'];
const periods = ['baseline','mid245','mid585','late245','late585'];
// Explicit source layer identity: ten sediment compartments, five selected
// periods/pathways per compartment. The estuary service is PRIMARY inundation
// only. See docs/nsw-data-roadmap.md for the limits on both services.
const erosionCompartments=['nsw01','nsw02','nsw03','nsw04','nsw05','nsw06','nsw07','nsw08','nsw09n','nsw09s'];
const erosionSuffixes=['2020','ssp245_2050','ssp245_2100','ssp585_2050','ssp585_2100'];
const erosionLayers=new Map(erosionCompartments.flatMap((name,i)=>erosionSuffixes.map((suffix,j)=>[i*6+j+1,name+'_'+suffix+'_Rq_0990_Erase'])));
const erosionIds=[...erosionLayers.keys()];
const erosionPeriods = {1:'baseline',2:'mid245',3:'late245',4:'mid585',5:'late585'};
const unavailable = () => ({status:'unavailable'});
const allStatuses = status => Object.fromEntries(periods.map(p=>[p,{status}]));
function check(payload) {
    if (!payload || payload.error || payload.exceededTransferLimit === true) throw new Error('Incomplete map response');
}
function features(payload) {
    check(payload);
    if (!Array.isArray(payload.features)) throw new Error('Invalid map response');
    return payload.features.map(f=>{
        if (!f?.attributes) throw new Error('Missing map attributes');
        return f.attributes;
    });
}
export function parseHeat(payload) {
    const values = features(payload).map(a=>{
        const v=a.Heat_Vulnerability_Index;
        if (!Object.hasOwn(a,'Heat_Vulnerability_Index') || (v!==null && (!Number.isInteger(v)||v<0||v>5))) throw new Error('Invalid heat rating');
        return v;
    });
    const categories=[...new Set(values.filter(v=>v>0))];
    if (categories.length>1) throw new Error('Conflicting heat ratings');
    if (!categories.length) return {status:'not-rated'};
    const category=categories[0];
    return {status:'rated',category,level:category<=2?'low':category===3?'moderate':'high'};
}
export function parseFlood(payload) {
    const text=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,150):null;
    const date=value=>{
        if(!Number.isFinite(value)||value<=0)return null;
        const d=new Date(value);
        return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):null;
    };
    const records=features(payload).map(a=>{
        if (!floodClasses.includes(a.LAY_CLASS)) throw new Error('Invalid flood designation');
        return {designation:a.LAY_CLASS,instrument:text(a.EPI_NAME),council:text(a.LGA_NAME),currency:date(a.CURRENCY_DATE)};
    });
    const designations=[...new Map(records.map(r=>[JSON.stringify(r),r])).values()];
    const classes=[...new Set(designations.map(r=>r.designation))];
    return {status:classes.length?'mapped':'no-match',classes,designations};
}
export function parseCount(payload) {
    check(payload);
    if (!Number.isInteger(payload.count)||payload.count<0) throw new Error('Invalid map count');
    return {status:payload.count?'mapped':'no-match'};
}
export function parseErosion(payload) {
    check(payload);
    if (!Array.isArray(payload.results)) throw new Error('Invalid erosion response');
    const result=allStatuses('no-match');
    for (const match of payload.results) {
        if (!erosionLayers.has(match.layerId) || (match.layerName && match.layerName!==erosionLayers.get(match.layerId))) throw new Error('Unexpected map layer');
        result[erosionPeriods[match.layerId%6]]={status:'mapped'};
    }
    return result;
}
export async function getHazardScreening(lat,lon,{fetchImpl=fetch,timeout=12000}={}) {
    if (!validPlanningCoordinates(lat,lon)) throw new RangeError('Invalid coordinates');
    const accessed=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    if (lat < -37.6 || lat > -28 || lon < 140.9 || lon > 154) return {accessed,heat:{status:'outside-area'},flood:{status:'outside-area'},bushfire:{status:'outside-area'},estuary:allStatuses('outside-area'),erosion:allStatuses('outside-area')};
    const point={f:'json',geometry:lon+','+lat,geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects',where:'1=1',returnGeometry:'false'};
    async function query(url,params,parse,fallback=unavailable()) {
        try {
            const res=await fetchImpl(url+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(timeout),redirect:'error'});
            if (!res.ok) throw new Error('Map service unavailable');
            return parse(await res.json());
        } catch { return fallback; }
    }
    const [heat,flood,bushfire,estuary,erosion]=await Promise.all([
        query(heatUrl,{...point,outFields:'Heat_Vulnerability_Index'},parseHeat),
        query(floodUrl,{...point,where:'LAY_CLASS IN ('+floodClasses.map(s=>"'"+s+"'").join(',')+')',outFields:'LAY_CLASS,EPI_NAME,LGA_NAME,CURRENCY_DATE'},parseFlood),
        getPlanningContext(lat,lon,{fetchImpl,timeout}),
        Promise.all(periods.map((p,i)=>query(estuaryUrl+(i+1)+'/query',{...point,returnCountOnly:'true'},parseCount))).then(values=>Object.fromEntries(periods.map((p,i)=>[p,values[i]]))),
        query(erosionUrl,{f:'json',geometry:lon+','+lat,geometryType:'esriGeometryPoint',sr:'4326',layers:'all:'+erosionIds.join(','),tolerance:'0',mapExtent:[lon-.01,lat-.01,lon+.01,lat+.01].join(','),imageDisplay:'600,600,96',returnGeometry:'false'},parseErosion,allStatuses('unavailable'))
    ]);
    return {accessed,heat,flood,bushfire,estuary,erosion};
}
