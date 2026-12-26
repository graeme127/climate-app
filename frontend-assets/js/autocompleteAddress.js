function autocompleteAddress(id) {
    const input = document.getElementById(id);
    const list = document.getElementById('address-options');
    const status = document.getElementById('address-status');
    const hidden = document.getElementById('address_id');
    const submit = document.getElementById('get-address');
    if (!input || !list || !status || !hidden || !submit || input.disabled) return;
    const unavailable = 'Address search is temporarily unavailable. Please try again shortly or explore the sample report.';
    let timer, controller, results = [], active = -1, generation = 0;
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
    const select = item => {
        controller?.abort(); clearTimeout(timer); generation++;
        input.value = item.label; hidden.value = item.id; submit.disabled = false; close();
        status.textContent = 'Address selected. Open your climate report.'; input.focus();
    };
    const render = () => {
        list.replaceChildren();
        results.forEach((item, i) => {
            const option = document.createElement('li');
            option.id = `address-option-${i}`; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', String(i === active));
            option.textContent = item.label;
            option.addEventListener('mousedown', e => e.preventDefault());
            option.addEventListener('click', () => select(item));
            list.append(option);
        });
        list.hidden = !results.length; input.setAttribute('aria-expanded', String(results.length > 0));
        if (active >= 0) input.setAttribute('aria-activedescendant', `address-option-${active}`);
        else input.removeAttribute('aria-activedescendant');
    };
    input.addEventListener('input', () => {
        hidden.value = ''; submit.disabled = true; close(); results = []; clearTimeout(timer); controller?.abort();
        const query = input.value.trim(); const current = ++generation;
        if (query.length < 3) { status.textContent = 'Enter at least three characters.'; return; }
        status.textContent = 'Searching for addresses…';
        timer = setTimeout(async () => {
            controller = new AbortController();
            try {
                const response = await fetch('/api/addresses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: query }), signal: controller.signal });
                if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Unexpected response');
                const data = await response.json();
                if (current !== generation) return;
                if (!response.ok) { status.textContent = typeof data?.error === 'string' ? data.error : unavailable; return; }
                if (!Array.isArray(data?.results)) throw new Error('Unexpected response');
                results = data.results.filter(item => typeof item?.id === 'string' && typeof item?.label === 'string'); active = -1; if (document.activeElement === input) render();
                status.textContent = results.length ? `${results.length} matching addresses. Choose one.` : 'No matching addresses in the current catalogue. Check your spelling and suburb.';
            } catch (error) { if (current === generation && error.name !== 'AbortError') status.textContent = unavailable; }
        }, 300);
    });
    input.addEventListener('keydown', event => {
        if (event.key === 'Escape') { close(); return; }
        if (!results.length || list.hidden) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); active = event.key === 'ArrowDown' ? (active + 1) % results.length : (active < 0 ? results.length - 1 : (active - 1 + results.length) % results.length); render(); }
        if (event.key === 'Enter' && active >= 0) { event.preventDefault(); select(results[active]); }
    });
    input.addEventListener('blur', close);
    input.addEventListener('focus', () => { if (!hidden.value && results.length) render(); });
    input.form.addEventListener('submit', event => {
        if (!hidden.value) { event.preventDefault(); status.textContent = 'Choose an address from the suggestions first.'; input.focus(); return; }
        submit.disabled = true; submit.textContent = 'Preparing report…';
    });
    window.addEventListener('pageshow', () => { submit.disabled = !hidden.value; submit.textContent = 'Explore my climate'; });
}
