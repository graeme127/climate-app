/* Report section navigation: native anchors, with an active location indicator. */
(() => {
    function init() {
        const nav = document.querySelector('[data-report-navigation]');
        const main = nav?.closest('main');
        if (!nav || !main) return;
        const entries = [...nav.querySelectorAll('a[href^="#"]')].map(link => ({link, target: document.getElementById(link.hash.slice(1))})).filter(entry => entry.target);
        if (!entries.length) return;
        let frame = 0;
        function update() {
            frame = 0;
            const threshold = nav.getBoundingClientRect().height + 72;
            let active = entries[0];
            for (const entry of entries) {
                if (entry.target.getBoundingClientRect().top <= threshold) active = entry;
            }
            if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) active = entries[entries.length - 1];
            for (const entry of entries) {
                if (entry === active) entry.link.setAttribute('aria-current', 'location');
                else entry.link.removeAttribute('aria-current');
            }
        }
        function schedule() { if (!frame) frame = requestAnimationFrame(update); }
        function measure() { main.style.setProperty('--report-nav-height', `${Math.ceil(nav.getBoundingClientRect().height)}px`); schedule(); }
        window.addEventListener('scroll', schedule, {passive: true});
        window.addEventListener('resize', measure, {passive: true});
        // Live data and disclosure panels can change section positions after loading.
        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(measure);
            observer.observe(nav); observer.observe(main);
        }
        measure();
    }
    document.addEventListener('DOMContentLoaded', init);
})();
