/* Hash routes work on static hosting, including links to a specific role/project. */
const Router = (() => {
    const pages = ['overview', 'experience', 'skills', 'education', 'research', 'projects', 'contact'];
    const pageTitles = { overview: 'overview', experience: 'experience', skills: 'skills & technologies', education: 'education', research: 'research', projects: 'projects', contact: 'contact' };
    let currentPage = null;

    function closeMore(restoreFocus = false) {
        const button = document.getElementById('mobile-more-btn');
        document.getElementById('mobile-more-menu').classList.remove('visible');
        button.setAttribute('aria-expanded', 'false');
        if (restoreFocus) button.focus();
    }

    function handleHash(initial = false) {
        if (location.hash === '#main-content') return;
        const [requested, targetId] = location.hash.replace(/^#\/?/, '').split('/');
        const page = pages.includes(requested) ? requested : 'overview';
        if (requested && !pages.includes(requested)) history.replaceState(null, '', '#/overview');
        const changed = page !== currentPage;
        currentPage = page;
        const target = document.getElementById('dashboard-' + page);
        document.querySelectorAll('.dashboard').forEach(node => node.classList.toggle('active', node === target));
        document.querySelectorAll('[data-page]').forEach(link => {
            const selected = link.dataset.page === page;
            link.classList.toggle('active', selected);
            if (selected) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        document.getElementById('mobile-more-btn').classList.toggle('active', ['research', 'projects', 'contact'].includes(page));
        document.getElementById('breadcrumb-text').textContent = pageTitles[page];
        document.title = `walid abu al-afia / ${pageTitles[page]}`;
        closeMore();
        if (!initial) Dialogs.close();
        const detail = targetId ? document.getElementById(targetId) : null;
        if (detail && target.contains(detail)) {
            if (detail.classList.contains('squeue-detail')) Panels.expand(detail.id, true);
            detail.tabIndex = -1;
            detail.focus({ preventScroll: true });
            detail.scrollIntoView({ block: 'center', behavior: 'instant' });
        } else if (!initial) {
            target.querySelector('h1').focus({ preventScroll: true });
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        if (changed) window.dispatchEvent(new CustomEvent('pageChanged', { detail: { page } }));
    }

    function init() {
        window.addEventListener('hashchange', () => handleHash());
        const sidebar = document.getElementById('sidebar');
        const toggle = document.getElementById('sidebar-toggle');
        if (window.matchMedia('(max-width: 1180px)').matches) sidebar.classList.remove('expanded');
        toggle.setAttribute('aria-expanded', String(sidebar.classList.contains('expanded')));
        toggle.addEventListener('click', () => {
            const expanded = sidebar.classList.toggle('expanded');
            toggle.setAttribute('aria-expanded', String(expanded));
        });
        const button = document.getElementById('mobile-more-btn');
        const menu = document.getElementById('mobile-more-menu');
        button.addEventListener('click', () => {
            const open = menu.classList.toggle('visible');
            button.setAttribute('aria-expanded', String(open));
            if (open) menu.querySelector('a').focus();
        });
        menu.addEventListener('click', event => {
            if (event.target.closest('a')) closeMore();
        });
        document.addEventListener('click', event => {
            if (!button.contains(event.target) && !menu.contains(event.target)) closeMore();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && menu.classList.contains('visible')) closeMore(true);
        });
        document.addEventListener('focusin', event => {
            if (!button.contains(event.target) && !menu.contains(event.target)) closeMore();
        });
        window.matchMedia('(min-width: 769px)').addEventListener('change', event => {
            if (event.matches) closeMore();
        });
        handleHash(true);
    }
    return { init, navigateTo: page => { location.hash = '#/' + page; }, getCurrentPage: () => currentPage, pages, closeMore };
})();
