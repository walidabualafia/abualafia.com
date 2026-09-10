/* Architecture explorer. Evidence is read from the portfolio, never invented telemetry. */
const Stack = (() => {
    const layers = {
        compute: { source: '.metrics-grid', route: 'experience/job-ce2', label: 'Explore experience', stage: '01 / allocate compute' },
        storage: { source: '#evidence-storage', route: 'experience/job-ce2', label: 'Explore experience', stage: '02 / move the data' },
        orchestration: { source: '#project-ondemand-multi-cluster .service-desc', route: 'projects/project-ondemand-multi-cluster', label: 'Explore project', stage: '03 / schedule the workload' },
        models: { source: '#project-mlops-toolkit .service-desc', route: 'projects/project-mlops-toolkit', label: 'Explore project', stage: '04 / train the model' },
        tools: { source: '#project-pipeline-skill-zoo .service-desc', route: 'projects/project-pipeline-skill-zoo', label: 'Explore project', stage: '05 / run pipelines through the agent harness' },
    };
    let timer = null;
    let tracing = false;
    let traceButton, playback;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function select(key) {
        const layer = layers[key];
        if (!layer) return;
        document.querySelectorAll('[data-layer]').forEach(button => {
            const selected = button.dataset.layer === key;
            button.classList.toggle('selected', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
        document.getElementById('stack-path').textContent = '~/stack/' + key;
        let description = document.querySelector(layer.source)?.textContent.trim().replace(/\s+/g, ' ') || '';
        if (key === 'compute') {
            description = [...document.querySelectorAll('.metrics-grid .panel')].slice(0, 3).map(panel =>
                `${panel.querySelector('.stat-value').textContent}${panel.querySelector('.stat-plus')?.textContent || ''} ${panel.querySelector('.panel-title').textContent.toLowerCase()}`
            ).join(' · ') + '.';
        }
        document.getElementById('stack-description').textContent = description;
        const link = document.getElementById('stack-link');
        link.href = '#/' + layer.route;
        link.textContent = layer.label + ' ↗';
    }
    function stop(clear = true) {
        clearTimeout(timer);
        timer = null;
        tracing = false;
        if (traceButton) traceButton.innerHTML = '<span aria-hidden="true">▶</span> Trace a workload';
        if (clear && playback) playback.textContent = '';
    }
    function trace() {
        if (tracing) { stop(); return; }
        tracing = true;
        traceButton.innerHTML = '<span aria-hidden="true">■</span> Stop trace';
        const keys = Object.keys(layers);
        if (motion.matches) {
            select('tools');
            playback.textContent = 'architecture walkthrough: compute → data → orchestration → model → tools.';
            stop(false);
            return;
        }
        let index = 0;
        function next() {
            const key = keys[index++];
            select(key);
            playback.textContent = 'walkthrough / ' + layers[key].stage;
            if (index < keys.length) timer = setTimeout(next, 1600);
            else timer = setTimeout(() => {
                playback.textContent = 'one workload. five layers. one connected system.';
                stop(false);
            }, 1600);
        }
        next();
    }
    function init() {
        traceButton = document.getElementById('stack-trace');
        playback = document.getElementById('stack-playback');
        document.querySelectorAll('[data-layer]').forEach(button => {
            button.addEventListener('click', () => { stop(); select(button.dataset.layer); });
            button.addEventListener('keydown', event => {
                const buttons = [...document.querySelectorAll('[data-layer]')];
                let index = buttons.indexOf(button);
                if (event.key === 'ArrowDown') index = (index + 1) % buttons.length;
                else if (event.key === 'ArrowUp') index = (index + buttons.length - 1) % buttons.length;
                else return;
                event.preventDefault(); buttons[index].focus(); buttons[index].click();
            });
        });
        traceButton.addEventListener('click', trace);
        window.addEventListener('pageChanged', () => stop());
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
        motion.addEventListener('change', () => stop());
        select('compute');
    }
    return { init };
})();
