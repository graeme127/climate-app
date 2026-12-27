document.addEventListener('DOMContentLoaded',()=>{
    const generate=document.getElementById('mp-generate'), panel=document.getElementById('mp-draft-panel');
    if(!generate||!panel)return;
    const draft=document.getElementById('mp-draft'),recipient=document.getElementById('mp-recipient'),status=document.getElementById('mp-email-status');
    const subject='Questions about local climate projections and policy';
    generate.addEventListener('click',()=>{
        // Do not overwrite the user's edits when reopening an existing draft.
        if(!panel.hidden){draft.focus();return;}
        const scenario=document.querySelector('#emission-selector input:checked')?.value||'rcp45';
        const summary=document.querySelector('.summary-layout[data-scenario="'+(scenario==='rcp85'?'rcp85':'rcp45')+'"]');
        let findings=Array.from(summary?.querySelectorAll('.summary-findings li')||[]).map(li=>li.textContent.trim()).filter(text=>!text.includes('could not be compared'));
        let scenarioLabel=scenario==='rcp85'?'very high emissions (RCP 8.5), CSIRO Indra CMIP5':'intermediate emissions (RCP 4.5), CSIRO Indra CMIP5';
        // Prefer the newer, explicitly loaded NSW projections and their own
        // pathway and period. Never combine two different modelling baselines.
        const nsw=document.getElementById('nsw-results'), impact=document.getElementById('nsw-impact-summary');
        if(nsw&&!nsw.hidden&&impact&&!impact.hidden){
            const current=Array.from(impact.querySelectorAll('#nsw-impact-list li')).map(li=>li.textContent.trim()).filter(text=>!text.includes('No projection is available'));
            const period=document.getElementById('nsw-impact-period')?.textContent.trim();
            const selection=document.getElementById('nsw-selection-description')?.textContent.trim();
            if(current.length&&period&&selection){
                findings=current;
                scenarioLabel='selected NSW NARCliM2.0 projection ('+selection+'; '+period+')';
            }
        }
        // Include only positive map intersections or a high/moderate neighbourhood
        // vulnerability rating, and only if the user has already run the check.
        // A missing or unmatched result is never presented as safe.
        const hazards=[];
        const results=document.getElementById('hazard-results');
        if(results&&!results.hidden){
            const has=(id,state)=>document.getElementById('hazard-'+id)?.classList.contains('hazard-'+state);
            if(has('heat-rating','high')||has('heat-rating','moderate')){
                const level=has('heat-rating','high')?'high':'moderate';
                hazards.push('The selected neighbourhood has a '+level+' relative heat vulnerability rating in the NSW 2022 index.');
            }
            if(has('flood-rating','mapped'))hazards.push('The NSW flood planning map shows this location within an identified flood planning area.');
            if(has('bushfire-rating','mapped'))hazards.push('The NSW Rural Fire Service map shows bushfire-prone land at this location.');
            const coastalPath=document.getElementById('hazard-pathway')?.value==='585'?'SSP5-8.5':'SSP2-4.5';
            for(const [key,label] of [['estuary','tidal flooding'],['erosion','coastal erosion']]){
                const dates=[['baseline','2020'],['mid','2050'],['late','2100']].filter(([period])=>has(key+'-'+period,'mapped')).map(([,year])=>year);
                if(dates.length)hazards.push('NSW maps show possible '+label+' at this location for '+dates.join(', ')+' ('+coastalPath+' for future years; 2020 is the baseline).');
            }
        }
        const mappedText=hazards.length?'\n\nThe government map checks I ran also indicate:\n'+hazards.map(h=>'• '+h).join('\n')+'\nThese maps and neighbourhood ratings do not estimate risk or damage to a particular building.':'';
        draft.value='Dear Member of Parliament,\n\nI am writing to ask about the implications of climate change for our community. I have been looking at Climometer’s regional climate projections.'
            +(findings.length?' For the '+scenarioLabel+', the report indicates:\n\n'+findings.map(f=>'• '+f).join('\n')+'\n\nThese are regional climate projections, not predictions of damage at a particular property.':' The available report does not have sufficient comparable projections to quantify local changes.')
            +mappedText+'\n\nCould you explain your position on reducing greenhouse gas emissions and what policies you support for preparing our community for changing climate conditions? I would appreciate details of your past voting record and planned actions, as well as where constituents can find reliable local hazard information.\n\nThank you for your time.\n\nKind regards,\n[Your name]';
        panel.hidden=false; draft.focus();
    });
    document.getElementById('mp-open-email').addEventListener('click',()=>{
        const email=recipient.value.trim();
        if(!email||!recipient.checkValidity()||!/^[^\s?&#,;]+@[^\s?&#,;]+\.[^\s?&#,;]+$/.test(email)){
            status.textContent='Enter your current MP’s verified email address first.';recipient.focus();return;
        }
        if(!draft.value.trim()){status.textContent='Please write a message first.';draft.focus();return;}
        const mailto='mailto:'+email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(draft.value);
        if(mailto.length>7500){status.textContent='This draft is long. Copy it and paste it into your email application.';return;}
        window.location.href=mailto;
        status.textContent='Your email application can open the draft. Review it before sending.';
    });
    document.getElementById('mp-copy-email').addEventListener('click',async()=>{
        try{await navigator.clipboard.writeText(draft.value);status.textContent='Draft copied.';}
        catch{draft.focus();draft.select();status.textContent='Select and copy the message manually.';}
    });
});
