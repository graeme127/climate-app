// Plain-language summaries derived from the same rounded values presented in
// the report. They describe regional exposure, not measured building risk.
import {formatClimate, roundedClimate, historicalMean} from './climatePrecision.js';
const asNumber = value => (typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const direction = (v, up, down) => v > 0 ? up : down;


export function climateImpactStatements(data, scenarioIndex, {demo=false}={}) {
    const label = {temperature:'Temperature',heat:'Extreme heat',rainfall:'Rainfall',fire:'Fire weather'};
    return data.map(row => {
        const scenario = row.scenarios?.[scenarioIndex];
        const past=historicalMean(row);
        const change = Number.isFinite(past)&&Number.isFinite(scenario?.mean)?scenario.mean-past:asNumber(scenarioIndex===0?row.change45:row.change85);
        const units={temperature:'°C',heat:'days/year',rainfall:'mm/year',fire:'days/year'}[row.key]||row.units;
        const magnitude = n => formatClimate(Math.abs(n),units);
        const title = label[row.key] || row.name;
        if (!scenario || !row.historicalPeriod || change === null) return {key:row.key,title,text:'The change cannot be estimated from the available observations and projections.'};
        const range = row.modelChange?.[scenarioIndex];
        const low = Number.isFinite(past)&&Number.isFinite(scenario.min)?scenario.min-past:asNumber(range?.lowChange), high = Number.isFinite(past)&&Number.isFinite(scenario.max)?scenario.max-past:asNumber(range?.highChange);
        const comparison = ` compared with ${row.historicalPeriod.start}–${row.historicalPeriod.end} observations.`;
        let text;
        if (row.key === 'temperature') {
            text = roundedClimate(change,units) === 0 ? 'Annual mean temperature shows little change at displayed precision'+comparison :
                `Annual mean temperature is projected to be ${magnitude(change)}°C ${direction(change,'warmer','cooler')}`+comparison;
            text += change > 0 ? ' Warmer outdoor conditions may increase cooling needs; indoor heat depends on building design, shading and ventilation.' : ' Indoor comfort also depends on building design, shading and ventilation.';
        } else if (row.key === 'heat') {
            text = `The selected models suggest ${roundedClimate(change,units) === 0 ? 'little change in the number of days' : magnitude(change) + ' ' + direction(change,'more','fewer') + ' days per year'} reaching at least 35°C`+comparison;
            if (change > 0) text += ' More very hot days can increase heat exposure and cooling demand.';
        } else if (row.key === 'rainfall') {
            text = roundedClimate(change,units) === 0 ? 'Annual rainfall shows little change at displayed precision'+comparison :
                `Annual rainfall is projected to be ${magnitude(change)} mm per year ${direction(change,'higher','lower')}`+comparison;
            if (low !== null && high !== null && low < 0 && high > 0) text += ' Individual model means span both wetter and drier conditions.';
            text += change < 0 ? ' Lower annual rainfall may affect rainwater collection, but does not establish drought or flood risk.' : ' Annual totals cannot establish whether this property will flood or experience drought.';
        } else if (row.key === 'fire') {
            text = `${demo?'Historical example only: the':'The'} models suggest ${roundedClimate(change,units) === 0 ? 'little change in the number of days' : magnitude(change) + ' ' + direction(change,'more','fewer') + ' days per year'} meeting the example FFDI threshold`+comparison+' This is not a property bushfire-risk estimate.';
        } else {
            text = `The projected mean differs from the observed mean by ${formatClimate(change,units)} ${row.units}.`;
        }
        if(row.key !== 'rainfall' && low !== null && high !== null && low < 0 && high > 0) text += ' Model means span both increases and decreases.';
        return {key:row.key,title,text};
    });
}
