document.addEventListener('DOMContentLoaded',()=>{
    const section=document.getElementById('hazard-screening'),button=document.getElementById('hazard-load');
    if(!section||!button)return;
    const get=id=>document.getElementById('hazard-'+id);
    let report=null;
    const labels={'mapped':'Shown on map','no-match':'Not shown','not-rated':'Not rated','unavailable':'Unavailable','outside-area':'Outside map area',low:'Low',moderate:'Moderate',high:'High'};
    const normalize=status=>Object.hasOwn(labels,status)?status:'unavailable';
    const list=values=>[...new Set(values.filter(v=>typeof v==='string'&&v.trim()))];
    function label(element,status){
        status=normalize(status);
        element.className='hazard-label hazard-'+status;
        element.textContent=labels[status];
    }
    function coastalFinding(name,states){
        const years=['2020','2050','2100'];
        const mapped=years.filter((_,i)=>states[i]==='mapped');
        const missing=years.filter((_,i)=>!['mapped','no-match'].includes(states[i]));
        if(mapped.length){
            const future=states[0]==='no-match'&&states.slice(1).includes('mapped');
            const text=future
                ? name+': shown at this location on future maps ('+mapped.join(', ')+'), but not on the 2020 map.'
                : name+': shown at this location on the maps for '+mapped.join(', ')+'.';
            return text+(missing.length?' Map results are unavailable for '+missing.join(', ')+'.':'');
        }
        if(missing.length===3)return name+': no map information is available for the selected years.';
        if(missing.length)return name+': not shown on the available maps; map results are unavailable for '+missing.join(', ')+'.';
        return name+': not shown at this location on any of the three maps. This does not mean the property is safe.';
    }
    function showCoast(){
        if(!report)return;
        const scenario=get('pathway').value==='585'?'585':'245';
        for(const [key,name] of [['estuary','Tidal flooding'],['erosion','Coastal erosion']]){
            const states=['baseline','mid','late'].map(p=>{
                const status=normalize(report[key]?.[p==='baseline'?p:p+scenario]?.status);
                // A coastal result is an intersection state, never a severity rating.
                const state=['mapped','no-match','outside-area'].includes(status)?status:'unavailable';
                label(get(key+'-'+p),state);
                return state;
            });
            get(key+'-finding').textContent=coastalFinding(name,states);
        }
    }
    function show(data){
        if(!data || typeof data!=='object')throw new Error('Invalid map response');
        report=data;
        const h=data.heat||{},f=data.flood||{},b=data.bushfire||{};
        const heatRated=h.status==='rated'&&['low','moderate','high'].includes(h.level)&&Number.isInteger(h.category)&&h.category>=1&&h.category<=5;
        label(get('heat-rating'),heatRated?h.level:h.status==='rated'?'unavailable':h.status);
        get('heat-detail').textContent=heatRated
            ? 'The neighbourhood has '+h.level+' heat vulnerability compared with other areas (category '+h.category+' of 5). This is not a measure of temperature inside the home or future heat risk.'
            : 'A neighbourhood heat rating was not returned. Coverage is limited to Greater Sydney and rated areas.';
        label(get('flood-rating'),f.status);
        const classes=list(Array.isArray(f.classes)?f.classes:[]);
        get('flood-detail').textContent=f.status==='mapped'
            ? 'This location is within an area identified on the NSW flood planning map'+(classes.length?': '+classes.join(' · '):'')+'. Check the latest council mapping.'
            : f.status==='no-match'?'The NSW map does not show a flood planning area at this location. Check current council maps for gaps or updates.':'The flood planning check is unavailable for this location; consult the council.';
        const designations=Array.isArray(f.designations)?f.designations:[];
        const instruments=list(designations.map(d=>d?.instrument));
        const dates=list(designations.map(d=>d?.currency)).sort();
        get('flood-source').textContent=f.status==='mapped'
            ? [instruments.join(' · '),dates.length?'Map record date: '+dates.join(', '):''].filter(Boolean).join(' · ')
            : '';
        label(get('bushfire-rating'),b.status);
        const matches=Array.isArray(b.matches)?b.matches:[];
        const categories=list(matches.map(m=>m?.category));
        get('bushfire-detail').textContent=b.status==='mapped'
            ? 'The NSW Rural Fire Service map shows bushfire-prone land at this location'+(categories.length?': '+categories.join(' · '):'')+'. Check the whole property with the Rural Fire Service.'
            : b.status==='no-match'?'Bushfire-prone land is not shown at this location on the NSW map. Other parts of the property may still be affected.':'The bushfire planning check is unavailable for this location; consult the official RFS map.';
        const updates=list(matches.map(m=>m?.updated)).sort();
        get('bushfire-source').textContent=b.status==='mapped'&&updates.length?'Map record updated: '+updates.join(', '):'';
        get('accessed').textContent=data.accessed?'Maps checked '+data.accessed:'';
        showCoast();get('results').hidden=false;
        get('privacy').hidden=true;
        const states=[h.status,f.status,b.status,...Object.values(data.estuary||{}).map(x=>x?.status),...Object.values(data.erosion||{}).map(x=>x?.status)];
        const usable=states.some(s=>['rated','mapped','no-match','not-rated'].includes(s));
        get('status').textContent=!usable?'No map information is available right now. Try again later or use the official links below.'
            : states.some(s=>!s||['unavailable','outside-area'].includes(s))?'Some map results are unavailable. Missing results are not treated as safe.':'';
    }
    get('pathway').addEventListener('change',showCoast);
    button.addEventListener('click',async()=>{
        const lat=Number(section.dataset.lat),lon=Number(section.dataset.lon);
        if(!section.dataset.lat||!section.dataset.lon||!Number.isFinite(lat)||!Number.isFinite(lon)){get('status').textContent='Location coordinates are unavailable.';return;}
        report=null;
        section.setAttribute('aria-busy','true');
        button.disabled=true;button.textContent='Checking maps…';get('results').hidden=true;get('status').textContent='Checking government map services. This may take a few seconds.';
        try{
            const r=await fetch('/api/hazard-screening',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat,lon}),signal:AbortSignal.timeout(20000)});
            if(!r.ok)throw new Error('Maps unavailable');
            show(await r.json());
        }catch{get('status').textContent='Map checks are temporarily unavailable. Please try again.';}
        finally{section.setAttribute('aria-busy','false');button.disabled=false;button.textContent='Check again';}
    });
});
