document.addEventListener('DOMContentLoaded',()=>{
    const generate=document.getElementById('mp-generate'), panel=document.getElementById('mp-draft-panel');
    if(!generate||!panel)return;
    const draft=document.getElementById('mp-draft'),recipient=document.getElementById('mp-recipient'),status=document.getElementById('mp-email-status');
    const subject=document.getElementById('mp-subject');
    const openings=[
        'I have been reviewing local climate projections on Climometer and would like to understand how parliament plans to respond to the changes our community may face.',
        'I am writing about the future climate of our area. Climometer helped me explore the regional projections, and I would appreciate your views on how we can prepare.',
        'After reading the climate outlook for my area on Climometer, I wanted to ask what practical steps are being taken to respond to the changing climate.',
        'I would appreciate your advice on how our community can prepare for climate change. I have been looking at the regional climate information provided by Climometer.',
        'The climate outlook published through Climometer has prompted me to consider how decisions made today could affect our community in the future.'
    ];
    const requests=[
        'Could you share your position on reducing greenhouse gas emissions, the steps you support to help communities adapt, and examples of your relevant parliamentary votes?',
        'What measures would you support to reduce emissions and prepare our electorate for a changing climate? I would be grateful for information about your voting record and upcoming policy priorities.',
        'How do you think government should balance reducing future emissions with making communities more resilient now? Please could you outline your relevant votes and proposed actions?',
        'I would value a clear explanation of your approach to emissions reduction, local climate preparedness and the parliamentary decisions you have supported so far.',
        'Could you tell me which emissions reduction and climate adaptation policies you support, and where I can learn more about your voting record and plans for our area?'
    ];
    const closings=[
        'Thank you for taking the time to consider my questions.',
        'I appreciate your time and would welcome a response.',
        'Thank you. I look forward to hearing your perspective.',
        'I would be grateful for any information you can share.',
        'Thank you for your attention to this issue.'
    ];
    const subjects=['Local climate outlook and your policy priorities','Questions about preparing our community for climate change','Climate projections for our community','Local climate preparedness and emissions policy','Your approach to our changing climate'];
    const pick=values=>values[Math.floor(Math.random()*values.length)];
    let lastBody='',lastSubject='',lastOpening='';
    function prepare(){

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
        const opening=pick(openings.filter(value=>value!==lastOpening));
        const evidence=findings.length?'For the '+scenarioLabel+', the report indicates:\n\n'+findings.map(f=>'• '+f).join('\n')+'\n\nThese are regional climate projections, not predictions of damage at a particular property.':'The available report does not have sufficient comparable projections to quantify local changes.';
        const question=pick(requests)+' I would also appreciate guidance on where to find reliable local hazard information.';
        const paragraphs=Math.random()<0.5?[opening,evidence+mappedText,question]:[opening,question,evidence+mappedText];
        lastOpening=opening;
        lastBody='Dear Member of Parliament,\n\n'+paragraphs.join('\n\n')+'\n\n'+pick(closings)+'\n\nKind regards,\n[Your name]';
        lastSubject=pick(subjects.filter(value=>value!==lastSubject));
        draft.value=lastBody;subject.value=lastSubject;
        panel.hidden=false;draft.focus();
    }
    generate.addEventListener('click',()=>{
        // Reopening never replaces the user's edits.
        if(!panel.hidden){draft.focus();return;}
        prepare();
    });
    document.getElementById('mp-reword').addEventListener('click',()=>{
        if((draft.value!==lastBody||subject.value!==lastSubject)&&!window.confirm('Replace your edited subject and message with another draft?'))return;
        prepare();status.textContent='New wording prepared. Review and personalise it before sending.';
    });
    document.getElementById('mp-open-email').addEventListener('click',()=>{
        const email=recipient.value.trim();
        if(!email||!recipient.checkValidity()||!/^[^\s?&#,;]+@[^\s?&#,;]+\.[^\s?&#,;]+$/.test(email)){
            status.textContent='Enter your current MP’s verified email address first.';recipient.focus();return;
        }
        if(!subject.value.trim()){status.textContent='Please enter an email subject.';subject.focus();return;}
        if(!draft.value.trim()){status.textContent='Please write a message first.';draft.focus();return;}
        const mailto='mailto:'+email+'?subject='+encodeURIComponent(subject.value.trim())+'&body='+encodeURIComponent(draft.value);
        if(mailto.length>7500){status.textContent='This draft is long. Copy it and paste it into your email application.';return;}
        window.location.href=mailto;
        status.textContent='Your email application can open the draft. Review it before sending.';
    });
    document.getElementById('mp-copy-email').addEventListener('click',async()=>{
        try{await navigator.clipboard.writeText(draft.value);status.textContent='Draft copied.';}
        catch{draft.focus();draft.select();status.textContent='Select and copy the message manually.';}
    });
});
