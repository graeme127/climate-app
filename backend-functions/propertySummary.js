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
const number=value=>Number.isFinite(value)?Number(value.toFixed(1)).toLocaleString('en-AU',{maximumFractionDigits:1}):'—';
const observed=row=>row?.data?.[0]?.length?row.data[0].reduce((sum,y)=>sum+y.value,0)/row.data[0].length:null;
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
const meaningful=(x)=>Number(Math.abs(x).toFixed(1));
function describe(key, past, scenario, label) {
    const delta=scenario.mean-past, amount=meaningful(delta);
    const mixed=scenario.min<past&&scenario.max>past;
    let sentence;
    if(key==='temperature') sentence=amount===0?'Average temperature may change very little by the '+label+'.':`By the ${label}, the area could be ${number(amount)}°C ${delta>0?'warmer':'cooler'} on average.`;
    else if(key==='heat') sentence=amount===0?'The number of very hot days may change very little by the '+label+'.':`Days of 35°C or more could ${delta>0?'increase':'decrease'} from ${number(past)} to ${number(scenario.mean)} a year by the ${label}.`;
    else if(key==='rainfall') sentence=amount===0?'Average annual rainfall may change very little by the '+label+'.':`By the ${label}, the area could receive ${number(amount)} mm ${delta>0?'more':'less'} rain each year on average.`;
    else sentence=amount===0?'Fire weather days may change very little in this sample.':`In this sample, fire weather days could ${delta>0?'increase':'decrease'} from ${number(past)} to ${number(scenario.mean)} a year by the ${label}.`;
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
                const past=(demo||fullPeriod(row?.historicalPeriod,baseline))?observed(row):null;
                const futures=columns.map(p=>usable(entry.results[p.id],i,p)?entry.results[p.id].scenarios[i]:null);
                const index=futures.findIndex(Boolean);
                let text;
                if(Number.isFinite(past)&&index>=0) text=describe(entry.key,past,futures[index],columns[index].label);
                else text=`${labels[entry.key].label} could not be compared with the observed climate.`;
                return {key:entry.key,...labels[entry.key],text,values:[number(past),...futures.map(s=>number(s?.mean))],ratings:[Number.isFinite(past)?'reference':'missing',...futures.map(s=>s?changeRating(past,s.mean,row?.data?.[0]):'missing')],observedYears:demo&&row?.historicalPeriod?`${row.historicalPeriod.start}–${row.historicalPeriod.end}`:null};
            });
            return {id,rows};
        })
    };
}
