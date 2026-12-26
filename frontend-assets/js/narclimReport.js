// User-initiated request: avoids delaying the main report or sending coordinates without notice.
document.addEventListener('DOMContentLoaded', () => {
    const panel = document.getElementById('nsw-projections');
    if (!panel) return;
    const button = document.getElementById('nsw-load');
    const status = document.getElementById('nsw-status');
    const results = document.getElementById('nsw-results');
    const scenario = document.getElementById('nsw-scenario');
    const body = document.getElementById('nsw-values');
    let report;
    const render = () => {
        if (!report) return;
        document.getElementById('nsw-print-scenario').textContent = scenario.options[scenario.selectedIndex].textContent;
        body.replaceChildren();
        for (const row of report.rows) {
            const tr = document.createElement('tr');
            const header = document.createElement('th'); header.scope = 'row'; header.textContent = row.name; tr.append(header);
            for (const key of ['near', 'mid', 'late']) {
                const td = document.createElement('td');
                const value = row.values?.[scenario.value]?.[key];
                if (typeof value === 'number' && Number.isFinite(value)) {
                    const rounded = Math.round(value * 10) / 10;
                    td.textContent = `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} ${row.units}`;
                } else { td.textContent = 'No data'; td.className = 'nsw-missing'; }
                tr.append(td);
            }
            body.append(tr);
        }
    };
    scenario.addEventListener('change', render);
    button.addEventListener('click', async () => {
        button.disabled = true; button.textContent = 'Loading…'; status.textContent = 'Retrieving official NSW model projections…'; panel.setAttribute('aria-busy', 'true');
        try {
            const response = await fetch('/api/narclim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: Number(panel.dataset.lat), lon: Number(panel.dataset.lon) }), signal: AbortSignal.timeout(16000) });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || 'The NSW service is temporarily unavailable. Please retry.');
            report = payload;
            if (!report.available) { status.textContent = 'No model values were returned for this location. Coverage may be limited near the coast or borders.'; results.hidden = true; return; }
            render(); results.hidden = false;
            document.getElementById('nsw-accessed').textContent = `Accessed ${report.accessed}.`;
            status.textContent = report.partial ? 'Some projections are unavailable; missing values are never treated as zero.' : 'All four indicators loaded.';
        } catch (error) {
            status.textContent = 'Could not load NSW projections. Please try again later.';
        } finally {
            button.disabled = false; button.textContent = 'Refresh NSW projections'; panel.setAttribute('aria-busy', 'false');
        }
    });
});
