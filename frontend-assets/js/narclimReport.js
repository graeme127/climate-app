// Independent, accessible NARCliM2.0 visualisation. No external chart library needed.
(() => {
    let periods = [
        { id: 'near', label: 'Near term', range: '2020–2039', short: '2020–39', year: 2029.5 },
        { id: 'mid', label: 'Mid-century', range: '2040–2059', short: '2040–59', year: 2049.5 },
        { id: 'late', label: 'Late century', range: '2080–2099', short: '2080–99', year: 2089.5 }
    ];
    let pathways = [
        { id: 'ssp126', label: 'Low', name: 'SSP1-2.6', color: '#147c78', dash: '6 3', shape: 'square' },
        { id: 'ssp245', label: 'Medium', name: 'SSP2-4.5', color: '#9b6b10', dash: '', shape: 'circle' },
        { id: 'ssp370', label: 'High', name: 'SSP3-7.0', color: '#b44838', dash: '2 3', shape: 'triangle' }
    ];
    const info = {
        temperature: { label: 'Mean temperature', qualifier: 'Annual average air temperature', tone: 'temperature', positive: 'Warmer annual average', negative: 'Cooler annual average' },
        rainfall: { label: 'Annual rainfall', qualifier: 'Percentage change in annual rainfall', tone: 'rainfall', positive: 'More rainfall on average', negative: 'Less rainfall on average' },
        heat: { label: 'Hot days', qualifier: 'Days reaching 35°C or higher', tone: 'heat', positive: 'More hot days each year', negative: 'Fewer hot days each year' },
        fire: { label: 'Severe fire weather', qualifier: 'Days with FFDI greater than 50', tone: 'fire', positive: 'More severe fire-weather days', negative: 'Fewer severe fire-weather days' }
    };
    const visualPalette = pathways.map(({color,dash,shape}) => ({color,dash,shape}));
    const defaultPeriodLabels = {near:'Near term',mid:'Mid-century',late:'Late century'};
    const isValue = value => typeof value === 'number' && Number.isFinite(value);
    const roundValue=(value,units) => Math.sign(value)*Number(Math.abs(value).toFixed(units==='°C'||Math.abs(value)<1?1:0));
    const valueText = (value,units) => {
        if (!isValue(value)) return 'No data';
        const rounded=roundValue(value,units);
        if(value!==0&&rounded===0)return (value<0?'−':'+')+'<0.1';
        return `${rounded > 0 ? '+' : ''}${rounded.toLocaleString('en-AU',{maximumFractionDigits:1})}`;
    };
    const valueAt = (row, pathway, period) => row.values?.[pathway]?.[period];
    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const svgEl = (tag, attributes, text) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [key,value] of Object.entries(attributes ?? {})) node.setAttribute(key, value);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    function yScale(values) {
        const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
        const rough = (hi - lo || 1) / 4;
        const magnitude = 10 ** Math.floor(Math.log10(rough));
        const step = [1,2,2.5,5,10].map(n => n*magnitude).find(n => n >= rough) || magnitude*10;
        const bottom = Math.floor(lo / step) * step;
        const top = Math.max(bottom + step, Math.ceil(hi / step) * step);
        const ticks = Array.from({length: Math.round((top-bottom)/step)+1}, (_,i) => bottom+i*step);
        const decimals = Math.min(8, Math.max(0, Math.ceil(-Math.log10(step)) + (step/magnitude === 2.5 ? 1 : 0)));
        return { bottom, top, ticks, label: value => Math.abs(value) < step*1e-6 ? '0' : Number(value.toFixed(decimals)).toString() };
    }
    function chart(row, chosen, horizon) {
        const values = pathways.flatMap(pathway => periods.map(period => valueAt(row,pathway.id,period.id))).filter(isValue);
        if (!values.length) return el('p','nsw-chart-empty','No model values available for this indicator.');
        const range = yScale(values);
        const left=49, right=337, top=20, bottom=127;
        const x = year => periods.length === 1 ? (left+right)/2 : left + 11 + (year-periods[0].year)/(periods.at(-1).year-periods[0].year)*(right-left-22);
        const y = value => bottom - (value-range.bottom)/(range.top-range.bottom)*(bottom-top);
        const description = pathways.map(pathway => `${pathway.label}: ${periods.map(period => `${period.range} ${valueText(valueAt(row,pathway.id,period.id),row.units)}`).join(', ')}`).join('; ');
        const svg = svgEl('svg',{ viewBox:'0 0 350 154', class:'nsw-chart', role:'img', 'aria-label': `${row.name}, change in ${row.units}. ${description}.` });
        const selected = periods.find(p=>p.id===horizon);
        const selectedX = x(selected.year);
        svg.append(svgEl('rect',{x:selectedX-9,y:top-5,width:18,height:bottom-top+10,rx:8,fill:'#eef2ed'}));
        for (const tick of range.ticks) {
            const yy=y(tick), zero=Math.abs(tick)<(range.top-range.bottom)*1e-7;
            svg.append(svgEl('line',{x1:left,y1:yy,x2:right,y2:yy,stroke:zero?'#8b9b98':'#e0e9e4','stroke-width':zero?'1.25':'1',...(zero?{'stroke-dasharray':'4 3'}:{})}));
            svg.append(svgEl('text',{x:left-8,y:yy+4,'text-anchor':'end',class:'nsw-axis-label'},range.label(tick)));
        }
        svg.append(svgEl('text',{x:left,y:10,class:'nsw-axis-unit'},row.units));
        svg.append(svgEl('line',{x1:selectedX,y1:top-3,x2:selectedX,y2:bottom+3,stroke:'#8b9b98','stroke-width':'1','stroke-dasharray':'2 3'}));
        for (const period of periods) svg.append(svgEl('text',{x:x(period.year),y:145,'text-anchor':'middle',class:period.id===horizon?'nsw-axis-selected':'nsw-axis-label'},period.short));
        // Render selected pathway last, making it prominent without suppressing the others.
        for (const pathway of [...pathways.filter(p=>p.id!==chosen),pathways.find(p=>p.id===chosen)]) {
            const active=pathway.id===chosen;
            let current=null;
            for (const period of periods) {
                const value=valueAt(row,pathway.id,period.id);
                if (!isValue(value)) { current=null; continue; } // no interpolation across gaps
                const point={x:x(period.year),y:y(value)};
                if(current)svg.append(svgEl('line',{x1:current.x,y1:current.y,x2:point.x,y2:point.y,stroke:pathway.color,'stroke-width':active?'2.9':'1.7','stroke-dasharray':pathway.dash,'stroke-linecap':'round',opacity:active?'1':'.82'}));
                current=point;
            }
            for (const period of periods) {
                const value=valueAt(row,pathway.id,period.id);
                if (!isValue(value)) continue;
                const xx=x(period.year),yy=y(value),size=active?3.5:2.8;
                if(active&&period.id===horizon)svg.append(svgEl('circle',{cx:xx,cy:yy,r:7.5,fill:'#fff',stroke:pathway.color,'stroke-width':'1.6'}));
                const common={fill:pathway.color,stroke:'#fff','stroke-width':'.65'};
                const mark=pathway.shape==='triangle'?svgEl('path',{d:`M ${xx} ${yy-size-1} L ${xx-size-1} ${yy+size} L ${xx+size+1} ${yy+size} Z`,...common}):pathway.shape==='square'?svgEl('rect',{x:xx-size,y:yy-size,width:size*2,height:size*2,rx:'0.6',...common}):svgEl('circle',{cx:xx,cy:yy,r:size,...common});
                mark.append(svgEl('title',{},`${pathway.name} · ${period.range}: ${valueText(value,row.units)} ${row.units}`));
                svg.append(mark);
            }
        }
        return svg;
    }
    function impactStatement(row, value) {
        if (!isValue(value)) return 'No projection is available for this selection.';
        const change = roundValue(value,row.units), amount = Math.abs(change).toLocaleString('en-AU',{maximumFractionDigits:1});
        const direction = change > 0 ? 'increase' : 'decrease';
        const little = change === 0;
        switch (row.key) {
            case 'temperature':
                return (little ? 'Annual average temperature is projected to change very little at the displayed precision.' :
                    `Annual average temperature is projected to be ${amount}°C ${change > 0 ? 'warmer' : 'cooler'}.`) +
                    (change > 0 ? ' Warmer outdoor conditions may increase cooling needs; indoor heat also depends on shading, insulation and ventilation.' : ' Indoor comfort also depends on the design of your home.');
            case 'heat':
                return (little ? 'The number of very hot days is projected to change very little at the displayed precision.' :
                    `Days reaching 35°C are projected to ${direction} by about ${amount} days per year.`) +
                    (change > 0 ? ' More hot days may increase heat exposure and cooling needs.' : ' Very hot days can affect indoor comfort even if their frequency does not increase.');
            case 'rainfall':
                return (little ? 'Annual rainfall is projected to change very little at the displayed precision.' :
                    `Annual rainfall is projected to ${direction} by about ${amount}%.`) +
                    (change < 0 ? ' Lower rainfall may affect rainwater collection. Annual totals alone cannot establish drought or flood risk.' : ' Annual rainfall totals alone cannot establish drought or flood risk.');
            case 'fire':
                return (little ? 'The frequency of severe fire-weather days is projected to change very little at the displayed precision.' :
                    `Severe fire-weather days are projected to ${direction} by about ${amount} days per year.`) +
                    ' This describes regional weather, not whether this home is bushfire-prone or likely to be damaged.';
            default:
                return little ? 'Little change is projected at the displayed precision.' : `The projected change is ${valueText(value,row.units)} ${row.units}.`;
        }
    }
    function card(row, pathway, horizon) {
        const meta=info[row.key] || {label:row.name,qualifier:'Change from the modelled baseline',tone:'generic',positive:'Projected increase',negative:'Projected decrease'};
        const article=el('article',`nsw-card nsw-card-${meta.tone}`);
        article.dataset.indicator=row.key || 'indicator';
        const header=el('div','nsw-card-heading');
        header.append(el('h4','',meta.label),el('p','',meta.qualifier));
        const v=valueAt(row,pathway,horizon);
        const metric=el('div','nsw-card-metric');
        const num=el('strong','nsw-card-number',valueText(v,row.units));
        if (isValue(v)) num.append(el('small','',row.units)); else num.classList.add('nsw-no-value');
        const interpretation=!isValue(v)?'Unavailable for this selection':roundValue(v,row.units)===0?'Little change at displayed precision':v>0?meta.positive:meta.negative;
        metric.append(num,el('p','nsw-card-meaning',interpretation));
        const comparisons=el('div','nsw-card-comparisons');
        for (const p of pathways) {
            const item=el('div',`nsw-comparison${p.id===pathway?' nsw-comparison-active':''}`);
            const label=el('span',''); const dot=el('i',`nsw-mark nsw-mark-${p.shape}`); dot.style.setProperty('--scenario-color',p.color); label.append(dot,document.createTextNode(p.label));
            item.append(label,el('strong','',valueText(valueAt(row,p.id,horizon),row.units))); comparisons.append(item);
        }
        article.append(header,metric,chart(row,pathway,horizon),comparisons);
        return article;
    }
    document.addEventListener('DOMContentLoaded', () => {
        const panel=document.getElementById('nsw-projections');
        if(!panel)return;
        const button=document.getElementById('nsw-load'),status=document.getElementById('nsw-status'),results=document.getElementById('nsw-results');
        const body=document.getElementById('nsw-values'),cards=document.getElementById('nsw-cards');
        let report;
        const render=()=>{
            if(!report)return;
            const path=pathways.find(p=>p.id===panel.querySelector('input[name="nsw-pathway"]:checked')?.value)||pathways[Math.floor(pathways.length/2)];
            const horizon=periods.find(p=>p.id===panel.querySelector('input[name="nsw-horizon"]:checked')?.value)||periods[Math.floor(periods.length/2)];
            document.getElementById('nsw-selection-title').textContent=`${horizon.label} change · ${horizon.range}`;
            document.getElementById('nsw-selection-description').textContent=`${path.label} emissions (${path.name}) · Relative to ${report.metadata?.baseline?.start ?? 1990}–${report.metadata?.baseline?.end ?? 2009}`;
            cards.replaceChildren(...report.rows.map(row=>card(row,path.id,horizon.id)));
            const impactPanel=document.getElementById('nsw-impact-summary'), impactList=document.getElementById('nsw-impact-list');
            document.getElementById('nsw-impact-period').textContent=`${path.label} emissions · ${horizon.range}, compared with ${report.metadata?.baseline?.start ?? 1990}–${report.metadata?.baseline?.end ?? 2009}`;
            impactList.replaceChildren(...report.rows.map(row=>{
                const item=el('li','impact-item');
                item.dataset.impactKey=row.key;
                item.append(el('strong','', (info[row.key]?.label || row.name)+'.'),document.createTextNode(' '+impactStatement(row,valueAt(row,path.id,horizon.id))));
                return item;
            }));
            impactPanel.hidden=!report.rows.length;
            const actionList=document.getElementById('nsw-action-list'), actionPanel=document.getElementById('nsw-home-actions');
            const selected=key=>valueAt(report.rows.find(row=>row.key===key) || {},path.id,horizon.id);
            const actions=[];
            const heat=selected('heat'),temp=selected('temperature'),rain=selected('rainfall');
            if((isValue(heat)&&heat>=.05)||(isValue(temp)&&temp>=.05)) actions.push({title:'Prepare for warmer conditions',message:'Explore shading, insulation, glazing and ventilation appropriate to your building and local climate.',link:'https://www.yourhome.gov.au/passive-design/introduction',label:'YourHome passive design guide'});
            if(isValue(rain)&&rain<=-.05) actions.push({title:'Consider water resilience',message:'Review water efficiency and whether rainwater storage suits local rainfall, roof area and water needs. Annual rainfall alone does not measure drought or flood risk.',link:'https://www.yourhome.gov.au/water/rainwater',label:'YourHome rainwater guide'});
            actionList.replaceChildren(...actions.map(action=>{
                const item=el('div','nsw-action');const link=el('a','',action.label);link.href=action.link;
                item.append(el('strong','',action.title),el('p','',action.message),link);return item;
            }));
            actionPanel.hidden=!actions.length;
            body.replaceChildren();
            for(const row of report.rows){
                const tr=el('tr'); const th=el('th','',row.name); th.scope='row'; tr.append(th);
                for(const period of periods){
                    const v=valueAt(row,path.id,period.id);
                    const td=el('td',isValue(v)?'':'nsw-missing',isValue(v)?`${valueText(v,row.units)} ${row.units}`:'No data');
                    if(horizon.id===period.id)td.classList.add('nsw-table-focus'); tr.append(td);
                }
                body.append(tr);
            }
        };
        const showReport=payload=>{
            report=payload;
            if (payload.metadata?.horizons?.length && payload.metadata?.scenarios?.length) {
                periods=payload.metadata.horizons.map(({id,start,end})=>({id,label:defaultPeriodLabels[id]||`${start}–${end}`,range:`${start}–${end}`,short:`${start}–${String(end).slice(-2)}`,year:(start+end)/2})).sort((a,b)=>a.year-b.year);
                pathways=payload.metadata.scenarios.map(({id,name,label},i)=>({id,name,label:label.replace(/ emissions$/i,''),...visualPalette[i%visualPalette.length]}));
            }
            if(!report.available){status.textContent='No model values were returned for this location. Coverage or service availability may be limited.';results.hidden=true;return;}
            render();results.hidden=false;
            document.getElementById('nsw-accessed').textContent=`Accessed ${report.accessed}.`;
            status.textContent=report.partial?'Some projections are unavailable. Missing values are not treated as zero.':'';
        };
        panel.querySelectorAll('input[name="nsw-pathway"],input[name="nsw-horizon"]').forEach(input=>input.addEventListener('change',render));
        if(panel.dataset.example){
            try{showReport(JSON.parse(panel.dataset.example));}catch{status.textContent='The saved example is unavailable.';}
        }
        button?.addEventListener('click',async()=>{
            button.disabled=true;button.textContent='Loading…';status.textContent='Retrieving official NSW model projections…';panel.setAttribute('aria-busy','true');
            try{
                const response=await fetch('/api/narclim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:Number(panel.dataset.lat),lon:Number(panel.dataset.lon)}),signal:AbortSignal.timeout(16000)});
                const payload=await response.json();if(!response.ok)throw new Error('Service unavailable');
                showReport(payload);
            }catch{status.textContent=report?.available?'Refresh failed. The last retrieved results remain visible.':'Could not load NSW projections. Please try again later.';}
            finally{button.disabled=false;button.textContent='Refresh NSW projections';panel.setAttribute('aria-busy','false');}
        });
    });
})();
