import {formatClimate, roundedClimate, historicalMean} from './climatePrecision.js';
// A small, comparable overview of the same regional climate data used by
// the detailed report. Never interpret an unavailable value as zero or a
// regional projection as a property-specific hazard rating.
const labels = {
    temperature: {label:'Average temperature',unit:'°C'},
    heat: {label:'Days of 35°C or more',unit:'days/year'},
    rainfall: {label:'Annual rainfall',unit:'mm/year'},
    fire: {label:'Fire weather days (sample)',unit:'days/year'}
};
const fullPeriod=(actual,expected)=>actual?.start===expected.start&&actual?.end===expected.end&&actual?.count===expected.end-expected.start+1;
// Screening scale, not a validated physical or financial risk model.
// Compare the absolute mean change with the observed year-to-year variability.
// The chosen cutoffs are deliberately simple and disclosed in the report.
export function changeRating(past, future, history) {
    if (!Number.isFinite(past) || !Number.isFinite(future) || !Array.isArray(history) || history.length < 2) return 'unrated';
    const deviation=Math.sqrt(history.reduce((sum,y)=>sum+(y.value-past)**2,0)/(history.length-1));
    if (!Number.isFinite(deviation) || deviation===0) return 'unrated';
    const magnitude=Math.abs(future-past)/deviation;
    return magnitude<0.5?'little':magnitude<1?'moderate':'large';
}
function describe(key, past, scenario, label) {
    const unit=labels[key].unit, delta=scenario.mean-past, rounded=roundedClimate(delta,unit);
    const amount=formatClimate(Math.abs(delta),unit), baseline=formatClimate(past,unit), future=formatClimate(scenario.mean,unit);
    const mixed=scenario.min<past&&scenario.max>past;
    const hotDays=key==='heat'?'Days of 35°C or more':'Fire weather days in this sample';
    let sentence;
    if(key==='temperature') sentence=rounded===0?'Average temperature may change very little by the '+label+'.':`By the ${label}, the area could be about ${amount}°C ${delta>0?'warmer':'cooler'} on average.`;
    else if(key==='rainfall') sentence=rounded===0?'Average annual rainfall may change very little by the '+label+'.':`By the ${label}, the area could receive about ${amount} mm ${delta>0?'more':'less'} rain each year on average.`;
    else if(rounded===0) sentence=`${hotDays} may change very little by the ${label}.`;
    else if(baseline===future||Math.abs(delta)<1) sentence=`${hotDays} could ${delta>0?'increase':'decrease'} by about ${amount} a year by the ${label}.`;
    else sentence=`${hotDays} could ${delta>0?'increase':'decrease'} from about ${baseline} to ${future} a year by the ${label}.`;
    if(rounded!==0 && !mixed){
        if(key==='heat'&&delta>0) sentence+=' This may increase cooling needs.';
        else if(key==='rainfall'&&delta<0) sentence+=' This may affect water availability.';
    }
    return sentence+(mixed?' Models differ on the direction of change.':'');
}
export function buildPropertySummary(entries,periods,{demo=false}={}) {
    const baseline={start:1993,end:2022};
    const usable=(row,i,period)=>row?.scenarios?.[i]&&(demo||fullPeriod(row.scenarios[i].period,period));
    // Prefer mid and late century, but show the earlier outlook if it is
    // the only usable period (including the historical illustrative sample).
    let columns=demo?periods.slice(0,1):periods.slice(1);
    if(!demo&&!entries.some(entry=>columns.some(p=>[0,1].some(i=>usable(entry.results[p.id],i,p))))&&entries.some(entry=>[0,1].some(i=>usable(entry.results[periods[0].id],i,periods[0])))) columns=periods.slice(0,1);
    return {
        columns:[{id:'observed',label:'Observed',range:demo?'Sample years':'1993–2022'},...columns.map(p=>({id:p.id,label:p.label,range:`${p.start}–${p.end}`}))],
        scenarios:['rcp45','rcp85'].map((id,i)=>{
            const rows=entries.map(entry=>{
                const row=Object.values(entry.results).find(Boolean);
                const past=(demo||fullPeriod(row?.historicalPeriod,baseline))?historicalMean(row):null;
                const futures=columns.map(p=>usable(entry.results[p.id],i,p)?entry.results[p.id].scenarios[i]:null);
                const index=futures.findIndex(Boolean);
                let text;
                if(Number.isFinite(past)&&index>=0) text=describe(entry.key,past,futures[index],columns[index].label);
                else text=`${labels[entry.key].label} could not be compared with the observed climate.`;
                return {key:entry.key,...labels[entry.key],text,values:[formatClimate(past,labels[entry.key].unit,{missing:'—'}),...futures.map(s=>formatClimate(s?.mean,labels[entry.key].unit,{missing:'—'}))],ratings:[Number.isFinite(past)?'reference':'missing',...futures.map(s=>s?changeRating(past,s.mean,row?.data?.[0]):'missing')],observedYears:demo&&row?.historicalPeriod?`${row.historicalPeriod.start}–${row.historicalPeriod.end}`:null};
            });
            return {id,rows};
        })
    };
}
