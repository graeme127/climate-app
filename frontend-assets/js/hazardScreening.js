document.addEventListener('DOMContentLoaded',()=>{
    const section=document.getElementById('hazard-screening'),button=document.getElementById('hazard-load');
    if(!section||!button)return;
    const get=id=>document.getElementById('hazard-'+id);
    let report=null;
    const labels={'mapped':'Mapped','no-match':'No mapped intersection','not-rated':'Not rated','unavailable':'Unavailable','outside-area':'Outside coverage'};
    function label(element,status){
        element.className='hazard-label hazard-'+(Object.hasOwn(labels,status)||['low','moderate','high'].includes(status)?status:'unavailable');
        element.textContent=labels[status]||({low:'Low',moderate:'Moderate',high:'High'}[status])||'Unavailable';
    }
    function showCoast(){
        if(!report)return;
        const scenario=get('pathway').value;
        for(const key of ['estuary','erosion'])for(const p of ['baseline','mid','late']){
            label(get(key+'-'+p),report[key]?.[p==='baseline'?p:p+scenario]?.status||'unavailable');
        }
    }
    function show(data){
        report=data;
        const h=data.heat||{},f=data.flood||{},b=data.bushfire||{};
        label(get('heat-rating'),h.status==='rated'?h.level:h.status);
        get('heat-detail').textContent=h.status==='rated'?'Relative neighbourhood category '+h.category+' of 5.':'A rating may be unavailable outside Greater Sydney or where population data are missing.';
        label(get('flood-rating'),f.status);
        get('flood-detail').textContent=f.status==='mapped'?(f.classes||[]).join(' · '):'Consult local council flood maps.';
        label(get('bushfire-rating'),b.status);
        get('bushfire-detail').textContent=b.status==='mapped'?(b.matches||[]).map(m=>m.category).join(' · '):'Confirm with the official RFS checker.';
        get('accessed').textContent=data.accessed?'Maps checked '+data.accessed+'.':'';
        showCoast();get('results').hidden=false;
    }
    get('pathway').addEventListener('change',showCoast);
    button.addEventListener('click',async()=>{
        const lat=Number(section.dataset.lat),lon=Number(section.dataset.lon);
        if(!section.dataset.lat||!section.dataset.lon||!Number.isFinite(lat)||!Number.isFinite(lon)){get('status').textContent='Location coordinates are unavailable.';return;}
        button.disabled=true;button.textContent='Checking maps…';get('results').hidden=true;get('status').textContent='Checking government map services. This may take a few seconds.';
        try{
            const r=await fetch('/api/hazard-screening',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat,lon}),signal:AbortSignal.timeout(20000)});
            if(!r.ok)throw new Error('Maps unavailable');
            show(await r.json());get('status').textContent='Map checks complete. Individual services may be unavailable.';
        }catch{get('status').textContent='Map checks are temporarily unavailable. Please try again.';}
        finally{button.disabled=false;button.textContent='Check again';}
    });
});
