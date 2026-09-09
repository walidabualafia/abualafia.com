/* Quiet discovery. Shortcuts never intercept typing or browser key combinations. */
const Eggs = (() => {
    function isTyping(event) {
        return event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])') || event.ctrlKey || event.metaKey || event.altKey || event.isComposing;
    }
    function init() {
        const shortcuts = document.getElementById('shortcuts-overlay');
        const openHelp = () => Dialogs.open(shortcuts);
        document.getElementById('shortcuts-btn').addEventListener('click', openHelp);
        shortcuts.querySelector('.shortcuts-close').addEventListener('click', Dialogs.close);
        shortcuts.addEventListener('click', event => { if (event.target === shortcuts) Dialogs.close(); });
        document.addEventListener('keydown', event => {
            if (isTyping(event) || Dialogs.isOpen() || event.repeat || event.defaultPrevented) return;
            if (event.key === 't') { event.preventDefault(); Terminal.openTerminal(); }
            else if (/^[1-7]$/.test(event.key)) { event.preventDefault(); Router.navigateTo(Router.pages[Number(event.key) - 1]); }
            else if (event.key === '?') { event.preventDefault(); openHelp(); }
        });
        const code = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
        let index = 0;
        document.addEventListener('keydown', event => {
            if (isTyping(event) || Dialogs.isOpen()) return;
            index = event.key === code[index] ? index + 1 : (event.key === code[0] ? 1 : 0);
            if (index !== code.length) return;
            index = 0;
            Terminal.openTerminal();
            const message = document.createElement('div');
            message.className = 'term-output term-success';
            message.textContent = '\n[ achievement unlocked: curious engineer ]\n+30 lives. unlimited curiosity.\n\nthere is more to find. try: ls -a /etc\n';
            document.getElementById('terminal-output').append(message);
            const body = document.getElementById('terminal-body');
            body.scrollTop = body.scrollHeight;
        });
        console.info('%c>_ curious minds welcome. try the terminal: press t.', 'color:#b5f4cf;font-family:monospace');
    }
    return { init };
})();
