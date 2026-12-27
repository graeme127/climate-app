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
    const inTen = fraction => Math.round(fraction * 10);
    function initialise(panel) {
        const controls = panel.querySelector('[data-comparison-interactive]');
        const chart = panel.querySelector('[data-comparison-chart]');
        const select = panel.querySelector('[data-comparison-indicator]');
        const render = () => {
            const metric = synthetic[select.value];
            const scope = panel.querySelector('input[name="comparison-scope"]:checked').value;
            const counts = metric.counts[scope];
            const total = counts.reduce((sum, count) => sum + count, 0);
            const below = counts.slice(0, metric.bin).reduce((sum, count) => sum + count, 0);
            const shared = counts[metric.bin];
            const lower = metric.bin * metric.width;
            const upper = lower + metric.width;
            const max = Math.max(...counts);
            const group = panel.querySelector('input[name="comparison-scope"]:checked').nextElementSibling.textContent;
            panel.querySelector('[data-comparison-reading]').textContent = 'About ' + inTen(below / total) + ' in 10 example homes have fewer ' + metric.label + ' than this range.';
            panel.querySelector('[data-comparison-ties]').textContent = 'About ' + inTen(shared / total) + ' in 10 are in the same range (' + lower + '–' + (upper - 1) + ' days a year).';
            panel.querySelector('[data-comparison-min]').textContent = '0';
            panel.querySelector('[data-comparison-max]').textContent = String(counts.length * metric.width);
            panel.querySelector('[data-comparison-caption]').textContent = 'Example comparison: ' + group + ' · ' + lower + '–' + (upper - 1) + ' ' + metric.label + ' per year.';
            chart.setAttribute('aria-label', 'Illustrative distribution, ' + group + '. Example home in the ' + lower + ' to ' + (upper - 1) + ' days per year range. ' + counts.map((count,i) => (i * metric.width) + ' to ' + ((i+1)*metric.width-1) + ' days: ' + count + ' example homes').join('; '));
            chart.replaceChildren(...counts.map((count,i) => {
                const bar = document.createElement('div');
                bar.className = 'comparison-bar' + (i === metric.bin ? ' comparison-bar-selected' : '');
                bar.style.setProperty('--bar-height', (100 * count / max) + '%');
                bar.setAttribute('aria-hidden', 'true');
                bar.title = (i * metric.width) + '–' + ((i+1)*metric.width-1) + ' days: ' + count + ' example homes';
                return bar;
            }));
        };
        controls.addEventListener('change', render);
        render();
        controls.hidden = false;
    }
    document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-comparison-preview]').forEach(initialise));
})();
