/* Shared modal behavior: isolate the background, contain focus, restore the opener. */
const Dialogs = (() => {
    let active = null;
    let opener = null;
    let previousOverflow = '';
    const inertStates = new Map();
    const focusable = 'a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]';

    function close() {
        if (!active) return;
        active.classList.remove('visible');
        active = null;
        inertStates.forEach((value, node) => { node.inert = value; });
        inertStates.clear();
        document.body.style.overflow = previousOverflow;
        if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
        opener = null;
    }

    function open(element, initialFocus) {
        if (active === element) return;
        close();
        opener = document.activeElement;
        active = element;
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.querySelectorAll('#app-shell > *').forEach(node => {
            if (node === element) return;
            inertStates.set(node, node.inert);
            node.inert = true;
        });
        element.classList.add('visible');
        (initialFocus || element.querySelector(focusable))?.focus({ preventScroll: true });
    }

    document.addEventListener('keydown', event => {
        if (!active) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close();
        } else if (event.key === 'Tab') {
            const items = [...active.querySelectorAll(focusable)].filter(node => node.getClientRects().length);
            const first = items[0], last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault(); last?.focus();
            } else if (!event.shiftKey && document.activeElement === last &&
                       !(last.id === 'terminal-input' && last.value.trim())) {
                event.preventDefault(); first?.focus();
            }
        }
    }, true);

    // Follow the visual viewport when a phone's on-screen keyboard opens.
    function syncViewport() {
        const viewport = window.visualViewport;
        document.documentElement.style.setProperty('--visual-height', `${viewport?.height || window.innerHeight}px`);
        document.documentElement.style.setProperty('--visual-top', `${viewport?.offsetTop || 0}px`);
    }
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    syncViewport();
    return { open, close, isOpen: () => !!active };
})();
