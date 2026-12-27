// Display precision only: all calculations and chart geometry retain source precision.
export function roundedClimate(value, units) {
    if (!Number.isFinite(value)) return null;
    const places=units==='°C'||Math.abs(value)<1?1:0;
    return Math.sign(value)*Number(Math.abs(value).toFixed(places));
}
export function formatClimate(value, units, {signed=false,missing='Unavailable'}={}) {
    if (!Number.isFinite(value)) return missing;
    const rounded=roundedClimate(value,units);
    if (value!==0&&rounded===0) return (value<0?'−':signed?'+':'')+'<0.1';
    return (signed&&rounded>0?'+':'')+rounded.toLocaleString('en-AU',{maximumFractionDigits:1});
}
export function historicalMean(row) {
    const values=row?.data?.[0];
    return values?.length ? values.reduce((sum,y)=>sum+y.value,0)/values.length : null;
}
