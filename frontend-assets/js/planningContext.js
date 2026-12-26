(() => {
    document.addEventListener('DOMContentLoaded', () => {
        const panel = document.getElementById('planning-context');
        const button = document.getElementById('planning-load');
        if (!panel || !button) return;
        const result = document.getElementById('planning-result');
        const state = document.getElementById('planning-state');
        const description = document.getElementById('planning-description');
        const matches = document.getElementById('planning-matches');
        const accessed = document.getElementById('planning-accessed');
        const show = (kind, title, message, values = [], date = '') => {
            result.dataset.state = kind;
            state.textContent = title;
            description.textContent = message;
            matches.replaceChildren(...values.map(value => {
                const li = document.createElement('li');
                li.textContent = value.category + (value.updated ? ` · Map record updated ${value.updated}` : '');
                return li;
            }));
            matches.hidden = !values.length;
            accessed.hidden = !date;
            accessed.textContent = date ? `Map checked ${date}` : '';
        };
        button.addEventListener('click', async () => {
            button.disabled = true;
            button.textContent = 'Checking map…';
            show('idle', 'Checking official map', 'Retrieving the current mapped designation.');
            try {
                const response = await fetch('/api/planning-context', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lat: Number(panel.dataset.lat), lon: Number(panel.dataset.lon) }),
                    signal: AbortSignal.timeout(14000)
                });
                const payload = await response.json();
                if (!response.ok) throw new Error('Unavailable');
                if (payload.status === 'mapped' && Array.isArray(payload.matches) && payload.matches.length) {
                    show('mapped', 'Mapped designation at this point', 'The selected point intersects the NSW bushfire-prone land layer.', payload.matches, payload.accessed);
                } else if (payload.status === 'no-match') {
                    show('no-match', 'No mapped intersection returned', 'This does not establish that the property is outside a designation or safe from bushfire. Check the whole lot with your council.', [], payload.accessed);
                } else if (payload.status === 'outside-area') {
                    show('idle', 'Outside the NSW map search area', 'Check the current planning maps from your state or local council.');
                } else { throw new Error('Unavailable'); }
            } catch {
                show('unavailable', 'Map check unavailable', 'We could not check the map. Use the official property checker or contact your local council.');
            } finally {
                button.disabled = false;
                button.textContent = 'Check again';
            }
        });
    });
})();
