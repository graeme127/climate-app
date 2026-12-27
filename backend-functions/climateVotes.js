// Only published, clearly defined policy positions verified against the source.
// Do not combine votes on unrelated policies, reverse ambiguous policies, or rate a missing vote.
export const climateVoteTopics = [
    {id:285,name:'Net zero emissions by 2050',description:'Commit to reaching net zero emissions by 2050.'},
    {id:227,name:'Investing in climate science',description:'Invest in climate science.'},
    {id:228,name:'Community climate resilience',description:'Invest in community resilience to extreme weather.'}
];
export function climateVoteSignals(mpData) {
    const comparisons = (mpData?.policy_comparisons || []).flatMap(bin=>bin.policy_comparisons || []);
    return climateVoteTopics.map(topic=>{
        const item = comparisons.find(item=>Number(item.policy?.id)===topic.id);
        const score = item?.agreement == null || item?.agreement === '' ? NaN : Number(item.agreement);
        const state = !Number.isFinite(score)||score<0||score>100?'unknown':score>=60?'for':score<40?'against':'mixed';
        return {...topic,state,label:({for:'Generally supported',mixed:'Mixed record',against:'Generally opposed',unknown:'No available record'})[state]};
    });
}
