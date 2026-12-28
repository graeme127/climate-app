function addEmissionToggleToButtons() {
    const control = document.getElementById('emission-selector');
    if (!control) return;
    const keyInfos = [...document.querySelectorAll('.summary-key-info')];
    const closeKeys = () => keyInfos.forEach(info => { info.open = false; });
    document.addEventListener('click', event => {
        keyInfos.forEach(info => { if (info.open && !info.contains(event.target)) info.open = false; });
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const openInfo = keyInfos.find(info => info.open);
        if (!openInfo) return;
        openInfo.open = false;
        openInfo.querySelector('summary')?.focus();
    });
    keyInfos.forEach(info => info.addEventListener('click', event => {
        if (event.target.closest('a')) info.open = false;
    }));
    const update = () => {
        closeKeys();
        const scenario = control.querySelector('input:checked')?.value || 'rcp45';
        document.querySelectorAll('[data-period-link]').forEach(link => { const url = new URL(link.href); url.searchParams.set('scenario', scenario); link.href = url.href; });
        document.querySelectorAll('[data-period-scenario]').forEach(input=>{input.value=scenario;});
        document.querySelectorAll('[data-scenario]').forEach(element => { element.hidden = element.dataset.scenario !== scenario; });
    };
    control.addEventListener('change', update);
    update();
}
