import { test, expect } from '@playwright/test';

test('homepage and sample report are responsive', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your home. Your climate. Your future.');
    await expect(page.getByRole('link', { name: 'Climometer home' })).toHaveText('climometer');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeDisabled();
    const pin = page.locator('#address-form svg.search-pin');
    await expect(pin).toBeVisible();
    await expect(pin).toHaveAttribute('aria-hidden','true');
    const pinBox = await pin.boundingBox();
    const inputBox = await page.locator('#address-search').boundingBox();
    expect(Math.abs(pinBox.y + pinBox.height / 2 - inputBox.y - inputBox.height / 2)).toBeLessThanOrEqual(2);
    expect(pinBox.width).toBeGreaterThanOrEqual(20);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('homepage.png'), fullPage: true });
    await expect(page.getByRole('link', { name: 'Explore a sample report' })).toHaveCount(0);
    await page.goto('/data-overview?address=demo');
    await expect(page.getByText('Sample data only.')).toBeVisible();
    await expect(page.getByText('Central Sydney example',{exact:true})).toBeVisible();
    const temperature = page.locator('[data-indicator=temperature] .nsw-card-number');
    await expect(temperature).toContainText('+1.3');
    await expect(page.locator('#nsw-impact-list')).toContainText('1.3°C warmer');
    await page.locator('label[for=pathway-high]').click();
    await page.locator('label[for=horizon-late]').click();
    await expect(temperature).toContainText('+3.3');
    await expect(page.locator('#nsw-impact-list')).toContainText('3.3°C warmer');
    await expect(page.getByRole('heading',{name:'Late century change · 2080–2099'})).toBeVisible();
    await expect(page.locator('#nsw-cards svg[role=img]')).toHaveCount(4);
    await page.locator('#nsw-projections').screenshot({ path: testInfo.outputPath('nsw-outlook.png') });
    await page.locator('label[for=pathway-medium]').click();
    await page.locator('label[for=horizon-mid]').click();
    await expect(page.getByRole('heading', { name: 'Annual mean temperature' })).toBeVisible();
    await page.getByText('Very high', { exact: true }).click();
    await expect(page.getByText('Projected mean · RCP 8.5').first()).toBeVisible();
    await expect(page.getByText('Projected mean · RCP 4.5').first()).toBeHidden();
    await page.getByText('View yearly trends').first().click();
    await page.getByText('View data table').first().click();
    await expect(page.locator('.trend-details table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('sample-report.png'), fullPage: true });
});

test('address suggestions can be selected and are invalidated when edited', async ({ page }) => {
    await page.route('**/api/addresses', route => route.fulfill({ json: { results: [{ id: 'GANSW12345', label: 'Example Road, NSW' }] } }));
    await page.goto('/');
    const input = page.getByRole('combobox');
    await input.fill('Example');
    await expect(page.getByRole('option', { name: 'Example Road, NSW' })).toBeVisible();
    await input.press('ArrowDown'); await input.press('Enter');
    await expect(input).toHaveValue('Example Road, NSW');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeEnabled();
    await input.fill('Another place');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeDisabled();
});

test('address search handles a non-JSON response and recovers', async ({page})=>{
    let calls=0;
    await page.route('**/api/addresses', route=> ++calls===1 ? route.fulfill({status:502,contentType:'text/html',body:'<!doctype html><h1>Bad gateway</h1>'}) : route.fulfill({json:{results:[{id:'GANSW12345',label:'Example Road, NSW'}]}}));
    await page.goto('/');
    const input=page.getByRole('combobox');
    await input.fill('Example');
    await expect(page.locator('#address-status')).toContainText('temporarily unavailable');
    await input.fill('Example Road');
    await expect(page.getByRole('option',{name:'Example Road, NSW'})).toBeVisible();
    await input.press('ArrowDown'); await input.press('Enter');
    await expect(page.getByRole('button',{name:'Explore my climate'})).toBeEnabled();
});

test('NSW projections consent, pathway switching, missing values and layout', async ({ page }) => {
    const { default: ejs } = await import('ejs');
    const panel = await ejs.renderFile('views/data-overview/narclim.ejs', { addressMetadata: { LATITUDE: -33.868, LONGITUDE: 151.208 } });
    await page.route('**/nsw-projections-test', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.min.css"><script src="/frontend-functions.min.js"></script></head><body><main class="report-main">${panel}</main></body></html>` }));
    let requested = 0;
    await page.route('**/api/narclim', route => {
        requested++;
        expect(route.request().postDataJSON()).toEqual({ lat: -33.868, lon: 151.208 });
        return route.fulfill({ json: { available: true, partial: true, accessed: '2026-12-26', rows: [{ key: 'rainfall', name: 'Annual rainfall', units: '%', values: { ssp126: { near: 0, mid: -4.3, late: null }, ssp245: { near: 2, mid: -6.977765, late: null }, ssp370: { near: -2, mid: null, late: -8 } } }] } });
    });
    await page.goto('/nsw-projections-test');
    await expect(page.getByRole('button', { name: 'Load NSW projections' })).toBeVisible();
    expect(requested).toBe(0);
    await page.getByRole('button', { name: 'Load NSW projections' }).click();
    await expect(page.locator('.nsw-card-number')).toContainText('-7');
    await expect(page.locator('#nsw-impact-list')).toContainText('rainfall is projected to decrease by about 7%');
    await expect(page.locator('#nsw-impact-list')).toContainText('cannot establish drought or flood risk');
    await expect(page.getByText('Consider water resilience')).toBeVisible();
    await expect(page.getByText('Prepare for warmer conditions')).toBeHidden();
    await expect(page.locator('.nsw-chart line[stroke="#b44838"]')).toHaveCount(0); // no line across unavailable mid-period
    await page.getByText('View values by pathway and period').click();
    await expect(page.getByRole('cell', { name: '-7 %' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'No data' })).toBeVisible();
    await page.locator('label[for=pathway-low]').click();
    await page.locator('label[for=horizon-near]').click();
    await expect(page.locator('.nsw-card-number')).toContainText('0');
    await expect(page.locator('#nsw-impact-list')).toContainText('change very little');
    await expect(page.locator('#nsw-home-actions')).toBeHidden();
    await expect(page.locator('label[for=horizon-near]')).toBeVisible();
    await expect(page.getByRole('cell', { name: '0 %', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '-4 %' })).toBeVisible();
    expect(requested).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});

test('local planning context distinguishes mapped designation, no match and unavailable', async ({ page }, testInfo) => {
    const { default: ejs } = await import('ejs');
    const panel = await ejs.renderFile('views/data-overview/planning-context.ejs', { demo: false, addressMetadata: {LATITUDE:-33.72,LONGITUDE:150.3} });
    await page.route('**/planning-test', route => route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.min.css"><script src="/frontend-functions.min.js"></script></head><body><main class="report-main">${panel}</main></body></html>`}));
    let requests=0;
    await page.route('**/api/planning-context', route => {
        requests++;
        expect(route.request().postDataJSON()).toEqual({lat:-33.72,lon:150.3});
        return requests === 1 ? route.fulfill({json:{status:'mapped',matches:[{category:'Vegetation Category 1',updated:'2025-05-14'}],accessed:'2026-12-26'}}) :
            requests === 2 ? route.fulfill({json:{status:'no-match',matches:[],accessed:'2026-12-26'}}) : route.fulfill({status:503,json:{status:'unavailable'}});
    });
    await page.goto('/planning-test');
    await expect(page.getByText('Not checked yet')).toBeVisible();
    expect(requests).toBe(0);
    await page.getByRole('button',{name:'Check bushfire map'}).click();
    await expect(page.getByText('Shown on the map')).toBeVisible();
    await expect(page.getByText('Vegetation Category 1')).toBeVisible();
    await expect(page.getByText('Check with your local council')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.locator('#planning-context').screenshot({path:testInfo.outputPath('planning-context.png')});
    await page.getByRole('button',{name:'Check again'}).click();
    await expect(page.getByText('Not shown on the map')).toBeVisible();
    await expect(page.locator('#planning-description')).toContainText('Other parts of the property may still be affected.');
    await expect(page.getByText('Vegetation Category 1')).toBeHidden();
    await page.getByRole('button',{name:'Check again'}).click();
    await expect(page.getByText('Map check unavailable')).toBeVisible();
    expect(requests).toBe(3);
});

test('national report responds to period changes and preserves the chosen pathway', async ({page},testInfo)=>{
    const {default:ejs}=await import('ejs');
    const {nationalClimateFixture,nationalAddressFixture:a}=await import('./national-fixture.js');
    const {buildClimateReport}=await import('../backend-functions/climateReport.js');
    const {reportCoverage}=await import('../backend-functions/reportCoverage.js');
    const {formatReportAddress}=await import('../backend-functions/reportAddress.js');
    const addressMetadata={id:a.id,label:a.label,LATITUDE:a.lat,LONGITUDE:a.lon,state:a.state,geocodeType:a.geocodeType,addressRelease:a.release,addressSource:'G-NAF Core'};
    await page.route(url=>url.protocol==='https:',route=>route.abort());
    await page.route('**/data-overview?address=GAVIC12345*',async route=>{
        const params=new URL(route.request().url()).searchParams;
        const report=await buildClimateReport(addressMetadata,{client:nationalClimateFixture,horizon:params.get('horizon')||'near'});
        const body=await ejs.renderFile('views/data-overview.ejs',{addressMetadata,addressHeading:formatReportAddress(addressMetadata.label),...report,demo:false,selectedScenario:params.get('scenario')||'rcp45',mpData:null,coverage:reportCoverage(addressMetadata),narclimExample:null});
        return route.fulfill({contentType:'text/html; charset=utf-8',body});
    });
    await page.goto('/data-overview?address=GAVIC12345');
    await expect(page.getByRole('heading',{name:'Example street',exact:true})).toBeVisible();
    await expect(page.locator('#comparison')).toContainText('Comparisons are being prepared');
    await expect(page.locator('#comparison details')).not.toHaveAttribute('open', '');
    await expect(page.locator('#comparison [data-comparison-reading]')).toBeHidden();
    await expect(page.locator('.report-address-locality')).toHaveText('Melbourne VIC 3000');
    await expect(page.getByRole('heading',{name:'Explore regional climate projections'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Annual rainfall'})).toBeVisible();
    await expect(page.locator('.model-comparison:visible')).toHaveCount(3);
    expect(await page.locator('.property-summary').evaluate(el=>el.getBoundingClientRect().top < document.querySelector('.indicator-grid').getBoundingClientRect().top)).toBeTruthy();
    await expect(page.locator('.summary-layout:visible .summary-findings li')).toHaveCount(3);
    await expect(page.locator('.summary-layout:visible')).toContainText('2050s');
    await expect(page.locator('.summary-layout:visible')).toContainText('2070s');
    await expect(page.locator('.summary-layout:visible .summary-legend')).toContainText(/Little\s+Moderate\s+Large/);
    await expect(page.locator('.summary-layout:visible .summary-cell.rating-reference')).toHaveCount(3);
    await expect(page.locator('.summary-layout:visible .summary-cell.rating-large')).toHaveCount(6);
    await expect(page.locator('.summary-layout:visible .summary-cell small')).toHaveCount(0);
    await expect(page.locator('.summary-layout:visible .summary-cell .sr-only')).toHaveCount(9);
    const visibleSummary=page.locator('.summary-layout:visible');
    const key=visibleSummary.locator('.summary-key-info > summary');
    const keyPanel=visibleSummary.locator('.summary-key-panel');
    await expect(keyPanel).toBeHidden();
    await key.click();
    await expect(keyPanel).toBeVisible();
    await expect(keyPanel).toContainText('At least as big as the usual year-to-year variation');
    await expect(keyPanel).toContainText('not ratings of property safety');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    await key.press('Escape');
    await expect(keyPanel).toBeHidden();
    await expect(key).toBeFocused();
    await key.press('Enter');
    await expect(keyPanel).toBeVisible();
    await page.locator('#summary-title').click();
    await expect(keyPanel).toBeHidden();
    await key.click();
    await expect(keyPanel).toBeVisible();
    await page.screenshot({path:testInfo.outputPath('summary-key-popover.png')});
    await key.click();
    await expect(keyPanel).toBeHidden();
    await expect(page.locator('#nsw-projections')).toHaveCount(0);
    await page.locator('label[for=btn-rcp85]').click();
    await expect(page.locator('.summary-layout[data-scenario=rcp85]')).toBeVisible();
    await expect(page.locator('.summary-layout[data-scenario=rcp45]')).toBeHidden();
    await expect(page.getByRole('link',{name:/2070s/})).toHaveAttribute('href',/scenario=rcp85/);
    await page.getByRole('link',{name:/2070s/}).click();
    await expect(page.locator('#btn-rcp85')).toBeChecked();
    await expect(page.getByRole('link',{name:/2070s/})).toHaveAttribute('aria-current','true');
    await expect(page.getByText('Projected mean · RCP 8.5').first()).toBeVisible();
    await expect(page.getByText('Projected mean · RCP 4.5').first()).toBeHidden();
    await expect(page.locator('[data-scenario=rcp85] .metric-period').first()).toContainText('2056–2085 · 30 years');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    await page.screenshot({path:testInfo.outputPath('national-outlook.png'),fullPage:true});
});

test('local hazard screen loads by consent and preserves independent map states',async({page},testInfo)=>{
    const {default:ejs}=await import('ejs');
    const panel=await ejs.renderFile('views/data-overview/hazard-screening.ejs',{demo:false,addressMetadata:{LATITUDE:-33.8568,LONGITUDE:151.2153}});
    await page.route('**/hazard-screen-test',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.min.css"><script src="/frontend-functions.min.js"></script></head><body><main class="report-main">${panel}</main></body></html>`}));
    let calls=0;
    await page.route('**/api/hazard-screening',route=>{
        calls++;
        expect(route.request().postDataJSON()).toEqual({lat:-33.8568,lon:151.2153});
        if(calls>1)return route.fulfill({status:503,json:{error:'Unavailable'}});
        return route.fulfill({json:{heat:{status:'rated',level:'high',category:5},flood:{status:'mapped',classes:['Flood Planning Area'],designations:[{designation:'Flood Planning Area',instrument:'Example LEP',currency:'2020-06-30'}]},bushfire:{status:'no-match',matches:[]},estuary:{baseline:{status:'no-match'},mid245:{status:'mapped'},late245:{status:'mapped'},mid585:{status:'unavailable'},late585:{status:'mapped'}},erosion:{baseline:{status:'unavailable'}},accessed:'2026-12-27'}});
    });
    await page.goto('/hazard-screen-test');
    expect(calls).toBe(0);
    await expect(page.locator('#hazard-results')).toBeHidden();
    await page.getByRole('button',{name:'Check local hazards'}).click();
    await expect(page.locator('#hazard-heat-rating')).toHaveText('High');
    await expect(page.locator('#hazard-flood-detail')).toContainText('Flood Planning Area');
    await expect(page.locator('#hazard-flood-source')).toContainText('Example LEP · Map record date: 2020-06-30');
    await expect(page.locator('#hazard-bushfire-detail')).toContainText('Other parts of the property may still be affected');
    await expect(page.locator('#hazard-bushfire-rating')).toHaveText('Not shown');
    await expect(page.locator('#hazard-estuary-mid')).toHaveText('Shown on map');
    await expect(page.locator('#hazard-estuary-finding')).toContainText('shown at this location on future maps (2050, 2100), but not on the 2020 map');
    await page.locator('#hazard-pathway').selectOption('585');
    await expect(page.locator('#hazard-estuary-mid')).toHaveText('Unavailable');
    await expect(page.locator('#hazard-estuary-finding')).toContainText('Map results are unavailable for 2050');
    await expect(page.locator('#hazard-erosion-finding')).toContainText('no map information is available');
    expect(calls).toBe(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    await page.locator('#hazard-screening').screenshot({path:testInfo.outputPath('hazard-screening.png')});
    await page.getByRole('button',{name:'Check again'}).click();
    await expect(page.locator('#hazard-status')).toContainText('temporarily unavailable');
    await expect(page.locator('#hazard-results')).toBeHidden();
});

test('optional science and action pages load local evidence and fit the viewport', async ({page}, testInfo)=>{
    await page.goto('/');
    await page.locator('.sky-menu summary').click();
    await page.getByRole('navigation',{name:'Main navigation'}).getByText('The science').click();
    await expect(page.getByRole('heading',{name:'How do we know the climate is changing?'})).toBeVisible();
    await expect(page.locator('.science-figure img')).toHaveCount(2);
    for(const img of await page.locator('.science-figure img').all()){
        await img.scrollIntoViewIfNeeded();
        await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0)).toBeTruthy();
    }
    await expect(page.getByRole('heading',{name:'The extra carbon has a fingerprint.'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    await page.screenshot({path:testInfo.outputPath('science.png'),fullPage:true});
    await page.getByRole('navigation',{name:'Main navigation'}).getByText('What can I do?').click();
    await expect(page.getByRole('heading',{name:'What can I do?'})).toBeVisible();
    await expect(page.getByText('$4.7 trillion')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    await page.screenshot({path:testInfo.outputPath('actions.png'),fullPage:true});
});

test('MP draft includes only the selected regional summary and already mapped hazards',async({page})=>{
    const {default:ejs}=await import('ejs');
    const panel=await ejs.renderFile('views/data-overview/report-actions.ejs',{mpData:null,voteSignals:[]});
    const mockSummary='<fieldset id="emission-selector"><input type="radio" value="rcp45" checked></fieldset><div class="summary-layout" data-scenario="rcp45"><ul class="summary-findings"><li>Average temperature could increase by 1°C.</li><li>Annual rainfall could not be compared with the observed climate.</li></ul></div>';
    const mockHazards='<div id="hazard-results"><span id="hazard-flood-rating" class="hazard-mapped">Mapped</span><span id="hazard-bushfire-rating" class="hazard-no-match">Not shown</span></div>';
    await page.route('**/mp-draft-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.min.css"><script src="/frontend-functions.min.js"></script></head><body><main class="report-main">${mockSummary}${mockHazards}${panel}</main></body></html>`}));
    await page.goto('/mp-draft-test');
    await expect(page.locator('#mp-draft-panel')).toBeHidden();
    await page.getByRole('button',{name:'Prepare my email'}).click();
    await expect(page.locator('#mp-draft')).toHaveValue(/Average temperature could increase by 1°C/);
    await expect(page.locator('#mp-draft')).toHaveValue(/NSW flood planning map shows this location within an identified flood planning area/);
    await expect(page.locator('#mp-draft')).not.toHaveValue(/bushfire-prone land|could not be compared/);
    await page.getByRole('button',{name:'Open email draft'}).click();
    await expect(page.locator('#mp-email-status')).toContainText('verified email address');
    const firstDraft=await page.locator('#mp-draft').inputValue();
    const firstSubject=await page.locator('#mp-subject').inputValue();
    await page.getByRole('button',{name:'Try different wording'}).click();
    expect(await page.locator('#mp-draft').inputValue()).not.toBe(firstDraft);
    expect(await page.locator('#mp-subject').inputValue()).not.toBe(firstSubject);
    await expect(page.locator('#mp-draft')).toHaveValue(/Average temperature could increase by 1°C/);
    await expect(page.locator('#mp-draft')).toHaveValue(/NSW flood planning map shows this location within an identified flood planning area/);
    await page.locator('#mp-draft').fill('My own edited message');
    await page.getByRole('button',{name:'Prepare my email'}).click();
    await expect(page.locator('#mp-draft')).toHaveValue('My own edited message');
});

test('MP draft prefers the explicitly loaded newer NSW projections without mixing model baselines',async({page})=>{
    const {default:ejs}=await import('ejs');
    const panel=await ejs.renderFile('views/data-overview/report-actions.ejs',{mpData:null,voteSignals:[]});
    const summary='<fieldset id="emission-selector"><input type="radio" value="rcp45" checked></fieldset><div class="summary-layout" data-scenario="rcp45"><ul class="summary-findings"><li>Older regional estimate.</li></ul></div><div id="nsw-results"><p id="nsw-selection-description">Medium emissions (SSP2-4.5) · Relative to 1990–2009</p><section id="nsw-impact-summary"><p id="nsw-impact-period">Medium emissions · 2040–2059, compared with 1990–2009</p><ul id="nsw-impact-list"><li>Average temperature is projected to be 1.3°C warmer.</li><li>Rainfall. No projection is available for this selection.</li></ul></section></div>';
    await page.route('**/mp-newer-draft-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html><head><script src="/frontend-functions.min.js"></script></head><body>${summary}${panel}</body></html>`}));
    await page.goto('/mp-newer-draft-test');
    await page.getByRole('button',{name:'Prepare my email'}).click();
    await expect(page.locator('#mp-draft')).toHaveValue(/NSW NARCliM2.0 projection/);
    await expect(page.locator('#mp-draft')).toHaveValue(/1.3°C warmer/);
    await expect(page.locator('#mp-draft')).not.toHaveValue(/Older regional estimate|No projection is available/);
});

test('regional locality search is readable and actionable on mobile and desktop', async ({page})=>{
    const {default:ejs}=await import('ejs');
    const {placeStates}=await import('../backend-functions/regionalPlaces.js');
    const html=await ejs.renderFile('views/places.ejs',{q:'Melbourne',state:'VIC',placeStates,result:{places:[{id:'VIC_102000',label:'Melbourne, VIC',feature:'LOCALITY',LATITUDE:-37.82429,LONGITUDE:144.97399}],truncated:false},message:null});
    await page.route('**/places-preview-test',route=>route.fulfill({contentType:'text/html',body:html}));
    await page.goto('/places-preview-test');
    await expect(page.getByRole('heading',{name:'Explore the climate where you live.'})).toBeVisible();
    await expect(page.getByLabel('Town or suburb')).toHaveValue('Melbourne');
    await expect(page.getByLabel('State or territory')).toHaveValue('VIC');
    await expect(page.getByRole('button',{name:'Find places'})).toBeVisible();
    await expect(page.getByRole('link',{name:/Melbourne, VIC/})).toHaveAttribute('href','/data-overview?place=VIC_102000');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
});

test('comparison preview changes geography and indicator without claiming a property ranking', async ({page}, testInfo) => {
    await page.goto('/data-overview?address=demo');
    const panel = page.locator('#comparison');
    await expect(panel).toContainText('Illustrative example only');
    await expect(panel.getByRole('radio', {name:'Australia'})).toBeChecked();
    await expect(panel.locator('[data-comparison-reading]')).toContainText('9 in 10');
    await panel.getByRole('radio', {name:'Suburb',exact:true}).check();
    await expect(panel.locator('[data-comparison-reading]')).toContainText('3 in 10');
    await expect(panel.locator('[data-comparison-ties]')).toContainText('7 in 10');
    await panel.getByLabel('Climate indicator').selectOption('rain');
    await expect(panel.locator('[data-comparison-reading]')).toContainText('heavy rain days');
    await expect(panel.locator('[data-comparison-chart] .comparison-bar')).toHaveCount(12);
    const homesReading=await panel.locator('[data-comparison-reading]').innerText();
    await panel.getByRole('radio',{name:'Land area',exact:true}).check();
    await expect(panel.locator('[data-comparison-reading]')).toContainText('example land area');
    await expect(panel.locator('[data-comparison-distribution-title]')).toHaveText('Distribution of example land area');
    await expect(panel.locator('[data-comparison-population-note]')).toContainText('weighted by its size');
    expect(await panel.locator('[data-comparison-reading]').innerText()).not.toBe(homesReading);
    await expect(panel.locator('[data-comparison-share]')).toHaveCount(3);
    await panel.getByRole('radio',{name:'Homes',exact:true}).check();
    await expect(panel.locator('[data-comparison-reading]')).toHaveText(homesReading);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await panel.screenshot({path:testInfo.outputPath('comparison-preview.png')});
});


test('home search switches between address and coordinates and submits privately', async ({page})=>{
    await page.goto('/');
    await expect(page.getByText('Choose an address from the suggested results.')).toHaveCount(0);
    await page.getByRole('button',{name:'Enter coordinates instead'}).click();
    const input=page.getByLabel('Enter coordinates in Australia (latitude, longitude)');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await expect(page.locator('#address-search')).toBeHidden();
    await input.fill('invalid');
    await page.getByRole('button',{name:'Explore my climate'}).click();
    await expect(page.locator('#coordinate-status')).toContainText('Enter latitude, then longitude');
    await page.getByRole('button',{name:'Enter a street address instead'}).click();
    await expect(page.locator('#address-search')).toBeFocused();
    await page.getByRole('button',{name:'Enter coordinates instead'}).click();
    await input.fill('-33.8688, 151.2093');
    await page.route('**/data-overview',route=>{
        expect(route.request().method()).toBe('POST');
        expect(new URLSearchParams(route.request().postData()).get('coordinates')).toBe('-33.8688, 151.2093');
        return route.fulfill({contentType:'text/html',body:'<h1>Coordinate test report</h1>'});
    });
    await page.getByRole('button',{name:'Explore my climate'}).click();
    await expect(page.getByRole('heading',{name:'Coordinate test report'})).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
});


test('report navigation follows visible sections and keeps local hazards ahead of comparisons', async ({page})=>{
    await page.goto('/data-overview?address=demo');
    const nav=page.getByRole('navigation',{name:'Report sections'});
    await expect(nav.getByRole('link',{name:'Summary'})).toHaveAttribute('aria-current','location');
    for(const link of await nav.getByRole('link').all()) {
        const href=await link.getAttribute('href');
        await expect(page.locator(href)).toHaveCount(1);
    }
    const ordering=await page.evaluate(()=>({hazard:document.querySelector('#hazard-screening')?.offsetTop,planning:document.querySelector('#local-planning')?.offsetTop,compare:document.querySelector('#comparison').offsetTop}));
    expect(ordering.hazard??ordering.planning).toBeLessThan(ordering.compare);
    await nav.getByRole('link',{name:'Compare',exact:true}).click();
    await expect(nav.getByRole('link',{name:'Compare',exact:true})).toHaveAttribute('aria-current','location');
    await expect.poll(async()=>page.evaluate(()=>document.querySelector('#comparison').getBoundingClientRect().top >= document.querySelector('[data-report-navigation]').getBoundingClientRect().bottom-1)).toBeTruthy();
    await nav.getByRole('link',{name:'Summary'}).click();
    await expect(nav.getByRole('link',{name:'Summary'})).toHaveAttribute('aria-current','location');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
});
