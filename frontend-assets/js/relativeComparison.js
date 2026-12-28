/* Synthetic display fixtures only. Never use these as actual property rankings. */
(() => {
    const synthetic = {
        heat: { label: 'hot days', width: 5, bin: 8, counts: {
            suburb: [0,0,0,0,0,0,3,22,70,5,0,0],
            council:[0,0,0,0,4,10,19,21,26,13,6,1],
            region: [1,3,6,8,12,14,16,14,11,8,5,2],
            state:  [5,7,10,12,13,14,12,9,7,5,4,2],
            national:[12,13,13,12,11,10,8,7,5,4,3,2]
        }},
        nights: { label: 'warm nights', width: 10, bin: 5, counts: {
            suburb:[0,0,0,3,10,75,12,0,0,0,0,0],
            council:[0,0,3,8,16,35,23,12,3,0,0,0],
            region:[3,7,12,15,17,16,12,8,5,3,1,1],
            state:[16,12,11,11,10,9,8,7,6,5,3,2],
            national:[20,13,10,8,7,6,6,6,6,6,6,6]
        }},
        rain: { label:'heavy rain days', width: 2, bin: 7, counts: {
            suburb:[0,0,0,0,0,4,18,64,12,2,0,0],
            council:[0,0,1,3,7,12,20,26,16,9,4,2],
            region:[2,4,8,12,18,18,15,10,7,3,2,1],
            state:[10,14,16,15,13,10,8,6,4,2,1,1],
            national:[25,22,16,11,8,6,4,3,2,1,1,1]
        }}
    };
    // Separate fictional land-area weighting, for showing why these reference
    // populations are not interchangeable. This weighting has no scientific use.
    const exampleAreaWeights = [5,4,3,2,2,1,1,2,3,4,5,6];
    const inTen = fraction => {
        if (fraction === 0) return 'No';
        if (fraction === 1) return 'All';
        if (fraction < 0.1) return 'Fewer than 1 in 10';
        if (fraction > 0.9) return 'Nearly 10 in 10';
        return 'About ' + Math.round(fraction * 10) + ' in 10';
    };
    const share = fraction => fraction > 0 && fraction < .01 ? '<1%' : Math.round(fraction * 100) + '%';
    function initialise(panel) {
        const controls = panel.querySelector('[data-comparison-interactive]');
        const chart = panel.querySelector('[data-comparison-chart]');
        const select = panel.querySelector('[data-comparison-indicator]');
        const render = () => {
            const metric = synthetic[select.value];
            const selectedScope = panel.querySelector('input[name="comparison-scope"]:checked');
            const scope = selectedScope.value;
            const land = panel.querySelector('input[name="comparison-population"]:checked').value === 'land';
            const counts = metric.counts[scope].map((count,i) => land ? count * exampleAreaWeights[i] : count);
            const total = counts.reduce((sum, count) => sum + count, 0);
            const below = counts.slice(0, metric.bin).reduce((sum, count) => sum + count, 0) / total;
            const similar = counts[metric.bin] / total;
            const above = counts.slice(metric.bin + 1).reduce((sum, count) => sum + count, 0) / total;
            const lower = metric.bin * metric.width;
            const upper = lower + metric.width - 1;
            const scale = Math.max(.1, Math.ceil(Math.max(...counts) / total * 10) / 10);
            const group = selectedScope.nextElementSibling.textContent;
            const population = land ? 'example land area' : 'example homes';
            panel.querySelector('[data-comparison-population-note]').textContent = land ? 'Each area of land is weighted by its size, not how many homes are there.' : 'Each example home is counted once, including homes with the same climate estimate.';
            panel.querySelector('[data-comparison-context]').textContent = group + ' · ' + (land ? 'Land area' : 'Homes');
            panel.querySelector('[data-comparison-reading]').textContent = land ? 'About ' + share(below) + ' of the example land area has fewer ' + metric.label + ' than this range.' : inTen(below) + ' example homes have fewer ' + metric.label + ' than this range.';
            panel.querySelector('[data-comparison-ties]').textContent = land ? 'About ' + share(similar) + ' of the example land area is in the same range (' + lower + '–' + upper + ' days a year).' : inTen(similar) + ' example homes are in the same range (' + lower + '–' + upper + ' days a year).';
            for (const [key, fraction] of [['lower', below], ['similar', similar], ['higher', above]]) {
                panel.querySelector(`[data-comparison-share="${key}"]`).textContent = share(fraction);
                panel.querySelector(`[data-comparison-segment="${key}"]`).style.flexGrow = String(fraction);
            }
            panel.querySelector('[data-comparison-y-max]').textContent = share(scale);
            panel.querySelector('[data-comparison-min]').textContent = '0';
            panel.querySelector('[data-comparison-max]').textContent = String(counts.length * metric.width);
            panel.querySelector('[data-comparison-distribution-title]').textContent = 'Distribution of ' + population;
            panel.querySelector('[data-comparison-caption]').textContent = 'Example location: ' + lower + '–' + upper + ' ' + metric.label + ' per year.';
            chart.setAttribute('aria-label', 'Illustrative distribution of ' + population + ', ' + group + '. Example location in the ' + lower + ' to ' + upper + ' days per year range. ' + counts.map((count,i) => (i * metric.width) + ' to ' + ((i+1)*metric.width-1) + ' days: ' + share(count/total)).join('; '));
            chart.replaceChildren(...counts.map((count,i) => {
                const bar = document.createElement('div');
                bar.className = 'comparison-bar' + (i === metric.bin ? ' comparison-bar-selected' : '');
                bar.style.setProperty('--bar-height', (100 * count / total / scale) + '%');
                bar.setAttribute('aria-hidden', 'true');
                bar.title = (i * metric.width) + '–' + ((i+1)*metric.width-1) + ' days: ' + share(count/total) + ' of ' + population;
                return bar;
            }));
        };
        controls.addEventListener('change', render);
        render();
        controls.hidden = false;
    }
    document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-comparison-preview]').forEach(initialise));
})();
