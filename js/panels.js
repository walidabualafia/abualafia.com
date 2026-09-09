/* Work history uses native buttons; expanded state has a single source of truth. */
const Panels = (() => {
    function expand(id, forceOpen = false) {
        const detail = document.getElementById(id);
        if (!detail?.classList.contains('squeue-detail')) return;
        const open = forceOpen || !detail.classList.contains('visible');
        document.querySelectorAll('.squeue-detail').forEach(node => node.classList.toggle('visible', node === detail && open));
        document.querySelectorAll('.squeue-row').forEach(row => {
            const expanded = row.dataset.job === id && open;
            row.classList.toggle('expanded-active', expanded);
            row.setAttribute('aria-expanded', String(expanded));
        });
    }
    function init() {
        document.querySelectorAll('.squeue-row').forEach(row => row.addEventListener('click', () => expand(row.dataset.job)));
    }
    return { init, expand };
})();
