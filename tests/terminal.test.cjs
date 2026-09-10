// Run with: node --test tests/terminal.test.cjs (no installed dependencies).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/terminal.js'), 'utf8');
const profile = {
    '#profile .identity-name': 'Walid Abu Al-Afia',
    '#profile .identity-title': 'Computational Engineer II',
    '#profile .identity-org': "St. Jude Children's Research Hospital",
    '.location-primary': 'Memphis, TN',
    '.overview-details .role-row:last-child .role-name': 'M.S. Computer Science',
    '.overview-details .role-row:last-child .role-org': 'UT Austin',
};
function subject() {
    const document = {
        querySelector: selector => ({ textContent: profile[selector] || '', getAttribute: () => '', querySelectorAll: () => [], querySelector: child => document.querySelector(child) }),
        querySelectorAll: () => [],
    };
    const context = vm.createContext({ document, performance, TextEncoder, Date, Intl, Router: { pages: [] } });
    const exposed = 'return { commands, shellWords, fsInit, fsNodes, sampleProcesses, easterEggs };';
    vm.runInContext(source.replace('return { init, openTerminal, closeTerminal };', exposed) + '\nglobalThis.subject = Terminal;', context);
    return context.subject;
}
function plain(html) {
    return html.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
        .replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
}
function screen(html) { return plain(html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1] || ''); }

test('Lmod has aligned versioned modulefiles and session-local loaded/default states', () => {
    const { commands } = subject();
    let output = screen(commands.module('avail'));
    assert.match(output, /\/apps\/modulefiles\/Core/);
    assert.match(output, /gcc\/12\.3\.0 \(D,L\)/);
    assert.match(output, /python\/3\.11\.8 \(L\)/);
    assert.match(output, /mlops-toolkit\/site/);
    const data = output.split('\n').filter(line => /^(gcc|python|rust|pytorch|jupyter)/.test(line));
    for (const line of data) assert(line.length <= 78, line);
    assert.equal(commands.module('load python'), '');
    output = screen(commands.module('-t list'));
    assert.match(output, /python\/3\.12\.2/);
    assert.doesNotMatch(output, /python\/3\.11\.8/);
    commands.module('load cuda');
    assert.match(screen(commands.module('list')), /cuda\/12\.4/);
    commands.module('unload python');
    assert.doesNotMatch(screen(commands.module('list')), /python/);
    assert.match(screen(commands.module('avail cuda')), /cuda\/12\.4/);
    assert.doesNotMatch(screen(commands.module('avail cuda')), /gcc\/12/);
    assert.match(plain(commands.module('load "<script>"')), /unknown/);
    assert(!commands.module('load "<script>"').includes('<script>'));
    commands.module('purge');
    assert.equal(screen(commands.module('list')), 'No modules loaded');
    assert.match(screen(commands.module('avail missing')), /No module/);
    assert.match(plain(commands.module('list extra')), /takes no arguments/);
});

test('Neofetch separates simulated machine fields from current portfolio facts', () => {
    const { commands } = subject();
    const output = screen(commands.neofetch(''));
    assert.match(output, /visitor@cluster/);
    for (const label of ['OS:', 'Host:', 'Kernel:', 'Uptime:', 'Shell:', 'CPU:', 'GPU:', 'Memory:', 'Role:', 'Org:', 'Study:']) {
        assert.equal(output.split('\n').find(line => line.includes(label)).indexOf(label), 29);
    }
    assert.match(output, /Computational Engineer/);
    assert.match(output, /UT Austin/);
    assert.doesNotMatch(output, /portfolio:~\$/);
    assert.match(screen(commands.neofetch('--off')), /^visitor@cluster/);
    assert.match(plain(commands.neofetch('--bad')), /unsupported option/);
});

test('htop shows real process columns and matching GPU workload PIDs', () => {
    const { commands } = subject();
    const output = screen(commands.htop(''));
    assert.match(output, /Tasks:.*thr; 4 running/);
    assert.match(output, /Load average:/);
    assert.match(output, /PID\s+USER\s+PRI\s+NI\s+VIRT\s+RES\s+SHR\s+S\s+CPU%\s+MEM%\s+TIME\+\s+Command/);
    assert.match(output, /python -m mlops_toolkit.train/);
    assert.doesNotMatch(output, /Current|M\.S\.|Computational Engineer/);
    const filtered = screen(commands.htop('-u walid'));
    assert.match(filtered, /28419/); assert.doesNotMatch(filtered, /prometheus|visitor|grafana/);
    const pid = screen(commands.htop('--pid=28419,28420'));
    assert.match(pid, /28419/); assert.match(pid, /28420/); assert.doesNotMatch(pid, /rsync/);
    assert.match(plain(commands.htop('-p bad')), /invalid PID/);
    assert.match(plain(commands.htop('-u')), /requires an argument/);
    assert.match(plain(commands.htop('--help')), /static snapshot/);
});

test('Slurm filters, headers, and NVIDIA borders retain their native alignment', () => {
    const { commands } = subject();
    const gpu = screen(commands['nvidia-smi'](''));
    for (const line of gpu.split('\n').filter(line => /^[+|]/.test(line))) assert.equal(line.length, 91, line);
    assert.equal(screen(commands.squeue('')).split('\n').length, 6);
    assert.equal(screen(commands.squeue('-u walid -p gpu')).split('\n').length, 3);
    assert.equal(screen(commands.squeue('--user=visitor --noheader')).split('\n').length, 2);
    assert.equal(screen(commands.squeue('-u nobody -h')), '');
    assert.equal(screen(commands.sinfo('-p gpu')).split('\n').length, 3);
    assert.match(plain(commands.squeue('-u')), /requires an argument/);
    assert(!commands.squeue('<script>').includes('<script>'));
});

test('quotes, long listings, hidden paths, and read-only errors behave consistently', () => {
    const t = subject(); t.fsInit(); const { commands } = t;
    assert.deepEqual(Array.from(t.shellWords('"MLOps Toolkit.txt" plain\\ name')), ['MLOps Toolkit.txt', 'plain name']);
    assert.throws(() => t.shellWords('"unfinished'), /unclosed quote/);
    assert.equal(plain(commands.echo('"hello world"')), 'hello world');
    assert.equal(plain(commands.echo('-e "one\\ntwo"')), 'one\ntwo');
    assert(!commands.echo('"<img src=x onerror=alert(1)>"').includes('<img'));
    t.fsNodes.set('/home/visitor/example file.txt', { type: 'file', content: '<hello>\nworld' });
    t.fsNodes.get('/home/visitor').children.push('example file.txt');
    assert.equal(screen(commands.cat('"example file.txt"')), '<hello>\nworld');
    assert.match(screen(commands.cat('-n "example file.txt"')), /1  <hello>\n\s+2  world/);
    assert.match(screen(commands.ls('-la')), /-rw-r--r--.*\.bashrc/);
    const resumeSize = fs.statSync(path.join(__dirname, '../abualafia-curriculum-vitae.pdf')).size;
    assert.match(screen(commands.ls('-la')), new RegExp(`${resumeSize}.*resume\\.pdf`));
    const resumeLine = screen(commands.ls('-lh')).split('\n').find(line => line.endsWith(' resume.pdf'));
    assert.equal(resumeLine.trim().split(/\s+/)[4], `${(resumeSize / 1024).toFixed(1)}K`);
    assert.doesNotMatch(screen(commands.ls('')), /\.bashrc/);
    assert.equal(commands.cd('/apps/modulefiles/Core'), '');
    assert.equal(commands.pwd(), '/apps/modulefiles/Core');
    assert.match(screen(commands.cat('cuda/12.4.lua')), /prepend_path/);
    assert.match(plain(commands.cat('/etc/shadow')), /Permission denied/);
    assert.match(plain(commands.cd('/root')), /Permission denied/);
    assert.match(plain(commands.cat('/missing')), /No such file/);
    assert.match(plain(t.easterEggs.rm('-rf /')), /Read-only file system/);
    assert(t.fsNodes.has('/home/visitor'));
    for (const [parent, node] of t.fsNodes) if (node.type === 'dir') {
        for (const child of node.children) assert(t.fsNodes.has((parent === '/' ? '' : parent) + '/' + child), `${parent}/${child}`);
    }
});

test('system and filesystem views share kernel, memory and host details', () => {
    const t = subject(); t.fsInit(); const { commands } = t;
    assert.equal(screen(commands.uname('')), 'Linux');
    assert.match(screen(commands.uname('-a')), /Linux cluster 6\.8\.0-52-generic/);
    assert.equal(screen(commands.cat('/etc/hostname')), 'cluster');
    assert.match(screen(commands.cat('/proc/version')), /6\.8\.0-52-generic/);
    assert.match(screen(commands.cat('/proc/meminfo')), /268435456 kB/);
    assert.equal((screen(commands.cat('/proc/cpuinfo')).match(/processor/g) || []).length, 32);
    assert.match(screen(commands.uptime('')), /1 user,  load average: 2\.41, 2\.09, 1\.83/);
    assert.match(plain(commands.date('-u +%F')), /^\d{4}-\d{2}-\d{2}$/);
    assert.match(plain(commands.date('-u')), /UTC/);
});
