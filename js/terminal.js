/* ===================================
   Interactive Terminal
   =================================== */

const Terminal = (() => {
    let overlay, body, output, input;
    let commandHistory = [];
    let historyIndex = -1;
    let cwd = '/home/visitor';
    const HOME = '/home/visitor';

    // -----------------------------------
    // Fake filesystem (tiny, realistic-ish)
    // -----------------------------------
    // Intentionally lightweight: enough to feel like Linux, not a full emulator.
    const fsNodes = new Map();
    const fsPermDenyPrefixes = ['/root'];

    function fsDir(path, children = []) {
        fsNodes.set(path, { type: 'dir', children: [...children] });
    }

    function fsFile(path, content) {
        fsNodes.set(path, { type: 'file', content });
    }

    function fsExists(path) {
        return fsNodes.has(path);
    }

    function fsGet(path) {
        return fsNodes.get(path);
    }

    function normalizePath(path) {
        if (!path) return '/';
        // Replace multiple slashes
        path = path.replace(/\/+/g, '/');
        // Remove trailing slash except root
        if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
        return path;
    }

    function resolvePath(inputPath) {
        let raw = (inputPath || '').trim();
        if (!raw || raw === '.') return cwd;
        if (raw === '~') return HOME;
        if (raw.startsWith('~/')) raw = HOME + raw.slice(1);

        const base = raw.startsWith('/') ? '' : cwd;
        const combined = normalizePath((base ? base + '/' : '/') + raw);

        const parts = combined.split('/').filter(Boolean);
        const stack = [];
        for (const p of parts) {
            if (p === '.') continue;
            if (p === '..') stack.pop();
            else stack.push(p);
        }
        return '/' + stack.join('/');
    }

    function hasPermission(path) {
        const p = normalizePath(path);
        return !fsPermDenyPrefixes.some(prefix => p === prefix || p.startsWith(prefix + '/'));
    }

    function formatPromptPath(path) {
        const p = normalizePath(path);
        if (p === HOME) return '~';
        if (p.startsWith(HOME + '/')) return '~' + p.slice(HOME.length);
        return p;
    }

    // Parse quotes and escaped spaces without evaluating JavaScript or shell code.
    function shellWords(text = '') {
        const words = []; let word = '', quote = null, started = false;
        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            if (char === '\\' && quote !== "'") {
                if (i + 1 >= text.length) throw new Error('unexpected end of line after backslash');
                if (quote === '"' && !['$', '`', '"', '\\'].includes(text[i + 1])) word += '\\';
                word += text[++i]; started = true;
            } else if (char === quote) { quote = null; started = true; }
            else if (!quote && (char === '"' || char === "'")) { quote = char; started = true; }
            else if (!quote && /\s/.test(char)) {
                if (started) words.push(word);
                word = ''; started = false;
            } else { word += char; started = true; }
        }
        if (quote) throw new Error('unexpected end of line: unclosed quote');
        if (started) words.push(word);
        return words;
    }
    function parseArgs(argString) {
        const flags = new Set(), paths = []; let positional = false;
        for (const token of shellWords(argString)) {
            if (token === '--' && !positional) { positional = true; continue; }
            if (!positional && token.startsWith('-') && token !== '-') {
                if (token.startsWith('--')) flags.add(token);
                else for (const flag of token.slice(1)) flags.add('-' + flag);
            } else paths.push(token);
        }
        return { flags, paths };
    }
    function fileContent(path) {
        const pages = { 'about.txt': 'about', 'experience.txt': 'experience', 'skills.txt': 'skills', 'education.log': 'education' };
        if (path.startsWith(HOME + '/') && pages[path.slice(HOME.length + 1)]) return portfolioDocument(pages[path.slice(HOME.length + 1)]);
        if (path === HOME + '/contact.vcf') {
            const vcard = value => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&');
            const email = document.querySelector('.net-interface[href^="mailto:"]')?.getAttribute('href').slice(7) || '';
            return ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + vcard(readText('.artifact-info h4')),
                'TITLE:' + vcard(readText('#profile .identity-title')), 'ORG:' + vcard(readText('#profile .identity-org')),
                'EMAIL;TYPE=INTERNET:' + email, 'URL:https://abualafia.com/', 'END:VCARD'].join('\n');
        }
        if (path === '/proc/uptime') return `${systemSeconds().toFixed(2)} ${(systemSeconds() * 29.8).toFixed(2)}`;
        return fsGet(path)?.content || '';
    }
    function lsOutput(args) {
        const { flags, paths } = parseArgs(args);
        if (flags.has('--help')) return screenOutput('Usage: ls [-aAlh1F] [--] [file ...]\n\n  -a  include . and ..       -A  include hidden entries\n  -l  long listing          -h  human-readable sizes with -l\n  -1  one entry per line     -F  append / to directories\n\nThis shell exposes a read-only simulated filesystem.', 'ls help');
        for (const flag of flags) if (!['-a', '-A', '-l', '-h', '-1', '-F'].includes(flag)) return commandError('ls', `invalid option '${flag}'; try ls --help`);
        const targets = paths.length ? paths : ['.'];
        const output = targets.map(targetArg => {
            const target = resolvePath(targetArg), node = fsGet(target);
            if (!hasPermission(target)) return `ls: cannot open directory '${targetArg}': Permission denied`;
            if (!node) return `ls: cannot access '${targetArg}': No such file or directory`;
            let names = node.type === 'dir' ? node.children.filter(name => flags.has('-a') || flags.has('-A') || !name.startsWith('.')).slice().sort() : [target.split('/').pop()];
            if (flags.has('-a') && node.type === 'dir') names.unshift('.', '..');
            const entries = names.map(name => {
                const path = node.type === 'file' ? target : resolvePath(target + '/' + name);
                const child = fsGet(path), directory = child?.type === 'dir';
                let display = /\s/.test(name) ? `'${name}'` : name;
                if (flags.has('-F') && directory) display += '/';
                if (!flags.has('-l')) return display;
                const rawSize = child?.size ?? (directory ? 4096 : new TextEncoder().encode(fileContent(path)).length);
                const size = flags.has('-h') && rawSize >= 1024 ? `${(rawSize / 1024).toFixed(1)}K` : String(rawSize);
                const owner = path === HOME || path.startsWith(HOME + '/') ? 'visitor' : 'root';
                const mode = child?.mode || (directory ? 'drwxr-xr-x' : '-rw-r--r--');
                return `${mode} ${directory ? '2' : '1'} ${owner.padEnd(7)} ${owner.padEnd(7)} ${size.padStart(7)} Sep  9 12:00 ${display}`;
            });
            const listing = flags.has('-l') || flags.has('-1') ? entries.join('\n') : columns(entries, 3, Math.max(18, ...entries.map(item => item.length + 3)));
            const title = targets.length > 1 ? targetArg + ':\n' : '';
            return title + listing;
        });
        return screenOutput(output.join('\n\n'), 'ls');
    }
    function catOutput(args) {
        const { flags, paths } = parseArgs(args);
        if (flags.has('--help')) return screenOutput('Usage: cat [-n] [--] file ...\n\n  -n  number output lines\n\nReads files from the simulated filesystem; stdin is not supported.', 'cat help');
        for (const flag of flags) if (flag !== '-n') return commandError('cat', `unsupported option '${flag}'; try cat --help`);
        if (!paths.length) return commandError('cat', 'missing file operand; this shell does not stream stdin');
        let lineNumber = 0;
        return paths.map(targetArg => {
            const target = resolvePath(targetArg), node = fsGet(target);
            if (!hasPermission(target) || node?.mode === '----------') return commandError('cat', `${targetArg}: Permission denied`);
            if (!node) return commandError('cat', `${targetArg}: No such file or directory`);
            if (node.type !== 'file') return commandError('cat', `${targetArg}: Is a directory`);
            if (target === HOME + '/resume.pdf') return '<span class="term-muted">Binary PDF. </span><a href="abualafia-curriculum-vitae.pdf" download="abualafia-resume.pdf">Download resume</a>';
            if (node.binary) return commandError('cat', `${targetArg}: binary preview unavailable in this simulated shell`);
            let text = fileContent(target);
            if (flags.has('-n')) text = text.split('\n').map(line => `${String(++lineNumber).padStart(6)}  ${line}`).join('\n');
            return screenOutput(text, `cat ${targetArg}`);
        }).join('');
    }
    function unameOutput(args) {
        const { flags, paths } = parseArgs(args);
        const values = new Map([['-s', 'Linux'], ['-n', sampleHost.name], ['-r', sampleHost.kernel],
            ['-v', '#53-Ubuntu SMP PREEMPT_DYNAMIC'], ['-m', 'x86_64'], ['-p', 'x86_64'], ['-i', 'x86_64'], ['-o', 'GNU/Linux']]);
        if (flags.has('--help')) return screenOutput('Usage: uname [-asnrvmpio]\n\nPrint selected system information for the simulated workstation.', 'uname help');
        if (paths.length) return commandError('uname', 'extra operand');
        for (const flag of flags) if (flag !== '-a' && !values.has(flag)) return commandError('uname', `invalid option '${flag}'`);
        if (!flags.size) flags.add('-s');
        return screenOutput([...values].filter(([flag]) => flags.has('-a') || flags.has(flag)).map(([, value]) => value).join(' '), 'uname', 'Simulated workstation');
    }
    function uptimeOutput(args) {
        if (args === '--help') return screenOutput('Usage: uptime [-p]\n\n  -p  show uptime in a readable format\n\nWorkstation uptime and load averages are illustrative.', 'uptime help');
        if (args && args !== '-p' && args !== '--pretty') return commandError('uptime', 'unsupported option; try uptime --help');
        const clock = new Date().toLocaleTimeString('en-GB', { hour12: false });
        const elapsed = systemSeconds();
        const time = elapsed >= 3600 ? `${Math.floor(elapsed / 86400)} days, ${Math.floor(elapsed / 3600) % 24}:${String(Math.floor(elapsed / 60) % 60).padStart(2, '0')}` : `${Math.floor(elapsed / 60)} min`;
        return screenOutput(args ? 'up ' + uptimeText() : ` ${clock} up ${time},  1 user,  load average: ${sampleHost.load.replaceAll(' ', ', ')}`, 'uptime', 'Simulated workstation · uptime and load are illustrative');
    }
    function dateOutput(args) {
        if (args === '--help') return screenOutput('Usage: date [-u] [+FORMAT]\n\nSupports %Y %m %d %H %M %S %a %b %Z %F %T %% (read-only).', 'date help');
        const words = shellWords(args);
        const utc = words.includes('-u') || words.includes('--utc');
        const formats = words.filter(word => !['-u', '--utc'].includes(word));
        if (formats.length > 1 || (formats[0] && !formats[0].startsWith('+'))) return commandError('date', 'unsupported argument; try date --help');
        const now = new Date(), zone = utc ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone;
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'short', weekday: 'short' }).formatToParts(now).map(part => [part.type, part.value]));
        const month = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short' }).format(now);
        const values = { Y: parts.year, m: parts.month, d: parts.day, H: parts.hour, M: parts.minute, S: parts.second, a: parts.weekday, b: month, Z: parts.timeZoneName, F: `${parts.year}-${parts.month}-${parts.day}`, T: `${parts.hour}:${parts.minute}:${parts.second}`, '%': '%' };
        const pattern = formats[0]?.slice(1) || '%a %b %d %T %Z %Y';
        return escapeHtml(pattern.replace(/%([A-Za-z%])/g, (match, key) => values[key] ?? match));
    }

    function setCwd(path) {
        cwd = normalizePath(path);
        // Update input prompt
        const promptEl = document.querySelector('.terminal-input-line .terminal-prompt');
        if (promptEl) promptEl.textContent = `visitor@cluster:${formatPromptPath(cwd)}$`;
        const titlePath = document.querySelector('.terminal-title-bar .tt-path');
        if (titlePath) titlePath.textContent = formatPromptPath(cwd);
    }

    function fsInit() {
        // Root directories
        fsDir('/', ['bin', 'boot', 'dev', 'etc', 'home', 'lib', 'proc', 'root', 'run', 'tmp', 'usr', 'var']);
        fsDir('/bin', ['bash', 'cat', 'cd', 'echo', 'ls', 'pwd', 'sh']);
        fsDir('/boot', ['config-6.8.0', 'vmlinuz-6.8.0', 'initrd.img-6.8.0']);
        fsDir('/dev', ['null', 'zero', 'random', 'urandom', 'tty']);
        fsDir('/home', ['visitor']);
        fsDir('/home/visitor', ['about.txt', 'experience.txt', 'skills.txt', 'education.log', 'contact.vcf', 'projects', 'resume.pdf', 'README']);
        fsDir('/proc', ['cpuinfo', 'meminfo', 'uptime', 'version']);
        fsDir('/root', ['.bashrc', '.profile', 'README']); // permission denied by default
        ['.bashrc', '.profile', 'README'].forEach(name => fsFile('/root/' + name, ''));
        fsDir('/run', ['lock', 'systemd']);
        fsDir('/tmp', []);
        fsDir('/usr', ['bin', 'local', 'share']);
        fsDir('/usr/bin', ['ssh', 'scp', 'vim', 'emacs', 'htop', 'neofetch']);
        fsDir('/usr/local', ['bin', 'share']);
        fsDir('/var', ['cache', 'lib', 'log', 'spool', 'tmp']);
        fsDir('/var/log', ['syslog', 'auth.log', 'boot.log', 'kern.log', 'slurm', 'grafana', 'prometheus', 'ondemand']);
        fsDir('/var/log/slurm', ['slurmctld.log', 'slurmd.log']);
        fsDir('/var/log/grafana', ['grafana.log']);
        fsDir('/var/log/prometheus', ['prometheus.log']);
        fsDir('/var/log/ondemand', ['nginx_access.log', 'nginx_error.log']);
        fsDir('/var/lib', ['dpkg', 'systemd', '.cache']);
        fsDir('/var/lib/.cache', ['.sjhpc']);
        fsDir('/var/lib/.cache/.sjhpc', ['README', '.flag']);
        fsDir('/etc', ['os-release', 'issue', 'hostname', 'hosts', 'resolv.conf', 'passwd', 'group', 'shadow', 'motd', 'profile', 'ssh', 'slurm', 'prometheus', 'grafana', '.cluster_vault']);
        fsDir('/etc/ssh', ['sshd_config']);
        fsDir('/etc/slurm', ['slurm.conf']);
        fsDir('/etc/prometheus', ['prometheus.yml']);
        fsDir('/etc/grafana', ['grafana.ini']);

        // Files (kept short but realistic)
        fsFile('/etc/os-release', [
            'NAME=\"Ubuntu\"',
            'VERSION=\"24.04.1 LTS (Noble Numbat)\"',
            'ID=ubuntu',
            'ID_LIKE=debian',
            'PRETTY_NAME=\"Ubuntu 24.04.1 LTS\"',
            'VERSION_ID=\"24.04\"',
            'HOME_URL=\"https://www.ubuntu.com/\"',
            'SUPPORT_URL=\"https://help.ubuntu.com/\"',
            'BUG_REPORT_URL=\"https://bugs.launchpad.net/ubuntu/\"',
        ].join('\n'));

        fsFile('/etc/issue', 'Ubuntu 24.04.1 LTS \\n \\l');
        fsFile('/etc/hostname', sampleHost.name);
        fsFile('/etc/hosts', [
            '127.0.0.1\tlocalhost',
            '127.0.1.1\tcluster',
            '',
            '# The following lines are desirable for IPv6 capable hosts',
            '::1\tlocalhost ip6-localhost ip6-loopback',
            'ff02::1\tip6-allnodes',
            'ff02::2\tip6-allrouters',
        ].join('\n'));

        fsFile('/etc/resolv.conf', [
            '# This file is managed by systemd-resolved',
            'nameserver 1.1.1.1',
            'nameserver 8.8.8.8',
            'search cluster.local',
        ].join('\n'));

        fsFile('/etc/passwd', [
            'root:x:0:0:root:/root:/bin/bash',
            'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin',
            'syslog:x:104:110::/home/syslog:/usr/sbin/nologin',
            'grafana:x:472:472:Grafana:/usr/share/grafana:/usr/sbin/nologin',
            'prometheus:x:65534:65534:Prometheus:/var/lib/prometheus:/usr/sbin/nologin',
            'visitor:x:1000:1000:Visitor:/home/visitor:/bin/bash',
        ].join('\n'));

        fsFile('/etc/group', [
            'root:x:0:',
            'adm:x:4:syslog,visitor',
            'sudo:x:27:',
            'grafana:x:472:',
            'prometheus:x:65534:',
            'users:x:100:visitor',
        ].join('\n'));

        // Use the existing MOTD text (keeps consistency)
        fsFile('/etc/motd', 'Welcome to the portfolio shell.\nThis is a simulated research workstation. Type help to explore.');

        fsFile('/etc/profile', [
            '# /etc/profile: system-wide .profile file for the Bourne shell (sh(1))',
            '# This is a simulated environment inside a portfolio terminal.',
            'export PATH=\"/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\"',
        ].join('\n'));

        fsFile('/etc/ssh/sshd_config', [
            '# OpenSSH server configuration file',
            'Port 22',
            'PermitRootLogin prohibit-password',
            'PasswordAuthentication no',
            'KbdInteractiveAuthentication no',
            'UsePAM yes',
            'X11Forwarding no',
            'AcceptEnv LANG LC_*',
        ].join('\n'));

        fsFile('/etc/slurm/slurm.conf', [
            '# slurm.conf - simulated configuration (portfolio)',
            'ClusterName=stjude-hpc',
            'SlurmctldHost=slurmctld01',
            'AuthType=auth/munge',
            'StateSaveLocation=/var/spool/slurmctld',
            'SlurmctldPort=6817',
            'SlurmdPort=6818',
            'SchedulerType=sched/backfill',
            'SelectType=select/cons_tres',
            'GresTypes=gpu',
            'PartitionName=main-hpc Nodes=ALL Default=YES MaxTime=INFINITE State=UP',
        ].join('\n'));

        fsFile('/etc/prometheus/prometheus.yml', [
            '# prometheus.yml - simulated',
            'global:',
            '  scrape_interval: 15s',
            'scrape_configs:',
            '  - job_name: \"node_exporter\"',
            '    static_configs:',
            '      - targets: [\"node01:9100\", \"node02:9100\"]',
            '  - job_name: \"slurm_exporter\"',
            '    static_configs:',
            '      - targets: [\"slurmctld01:8080\"]',
        ].join('\n'));

        fsFile('/etc/grafana/grafana.ini', [
            '; grafana.ini - simulated',
            '[server]',
            'http_port = 3000',
            '',
            '[security]',
            'disable_gravatar = true',
            'cookie_secure = true',
        ].join('\n'));

        // Logs (short but plausible)
        fsFile('/var/log/boot.log', [
            'systemd[1]: Starting Boot Sequence (portfolio)...',
            'kernel: Linux version 6.8.0 (gcc) #1 SMP PREEMPT_DYNAMIC',
            'systemd[1]: Started OpenSSH server.',
            'systemd[1]: Started Prometheus.',
            'systemd[1]: Started Grafana.',
            'slurmctld[901]: slurmctld version 23.x started on cluster stjude-hpc',
            'systemd[1]: Reached target Multi-User System.',
            '',
            'motd: \"Curious sysadmins: check /etc/.cluster_vault\"',
        ].join('\n'));

        fsFile('/var/log/syslog', [
            'Feb 07 12:00:01 walid-cluster systemd[1]: Started Daily apt download activities.',
            'Feb 07 12:02:11 walid-cluster prometheus[812]: TSDB started',
            'Feb 07 12:03:02 walid-cluster grafana[833]: HTTP Server Listen',
            'Feb 07 12:06:54 walid-cluster sshd[1022]: Server listening on 0.0.0.0 port 22.',
        ].join('\n'));

        fsFile('/var/log/auth.log', [
            'Feb 07 12:06:54 walid-cluster sshd[1022]: Server listening on 0.0.0.0 port 22.',
            'Feb 07 12:07:10 walid-cluster sshd[1099]: Invalid user admin from 203.0.113.44 port 52311',
            'Feb 07 12:07:12 walid-cluster sshd[1099]: pam_unix(sshd:auth): authentication failure',
            'Feb 07 12:07:20 walid-cluster sshd[1099]: Failed password for invalid user admin from 203.0.113.44 port 52311 ssh2',
        ].join('\n'));

        fsFile('/var/log/kern.log', [
            'Feb 07 12:00:00 walid-cluster kernel: audit: initializing netlink subsys',
            'Feb 07 12:00:00 walid-cluster kernel: sched: RT throttling activated',
            'Feb 07 12:00:01 walid-cluster kernel: Initialized GPU subsystem (simulated)',
        ].join('\n'));

        fsFile('/var/log/slurm/slurmctld.log', [
            'Feb 07 12:00:03 slurmctld[901]: debug: slurmctld started',
            'Feb 07 12:00:04 slurmctld[901]: sched: Backfill scheduler started',
            'Feb 07 12:01:22 slurmctld[901]: job_submit: JobId=100006 Name=computation_engineer State=RUNNING',
        ].join('\n'));

        fsFile('/var/log/slurm/slurmd.log', [
            'Feb 07 12:00:10 slurmd[955]: slurmd started',
            'Feb 07 12:01:25 slurmd[955]: Launching job 100006 batch script',
        ].join('\n'));

        fsFile('/var/log/grafana/grafana.log', [
            't=2026-02-07T12:03:02Z lvl=info msg=\"Starting Grafana\"',
            't=2026-02-07T12:03:03Z lvl=info msg=\"HTTP Server Listen\" address=0.0.0.0:3000',
        ].join('\n'));

        fsFile('/var/log/prometheus/prometheus.log', [
            'ts=2026-02-07T12:02:11Z level=info msg=\"Starting Prometheus\"',
            'ts=2026-02-07T12:02:12Z level=info msg=\"Server is ready to receive web requests.\"',
        ].join('\n'));

        fsFile('/var/log/ondemand/nginx_access.log', [
            '127.0.0.1 - - [07/Feb/2026:12:10:01 +0000] \"GET /pun/sys/dashboard HTTP/1.1\" 200 1024 \"-\" \"Mozilla/5.0\"',
        ].join('\n'));

        fsFile('/var/log/ondemand/nginx_error.log', [
            '2026/02/07 12:10:01 [notice] 1#1: using the \"epoll\" event method',
        ].join('\n'));

        // Home files (point to existing terminal content)
        fsFile('/home/visitor/README', [
            'Welcome, curious sysadmin.',
            '',
            'This is a simulated filesystem inside a portfolio terminal.',
            'Try:',
            '  cd /',
            '  ls',
            '  ls -a /etc',
            '  cat /var/log/boot.log',
        ].join('\n'));

        ['about.txt', 'experience.txt', 'skills.txt', 'education.log', 'contact.vcf', 'resume.pdf'].forEach(name => fsFile(HOME + '/' + name, ''));
        fsDir(HOME + '/projects', [...document.querySelectorAll('.service-name')].map(node => node.textContent + '.txt'));
        document.querySelectorAll('.service-card').forEach(card => fsFile(HOME + '/projects/' + card.querySelector('.service-name').textContent + '.txt', projectDocument(card)));

        // Fill out every advertised directory/file so ls, cd and cat agree.
        ['/lib', '/run/lock', '/run/systemd', '/usr/share', '/usr/local/bin', '/usr/local/share',
            '/var/cache', '/var/spool', '/var/tmp', '/var/lib/dpkg', '/var/lib/systemd'].forEach(path => fsDir(path));
        fsFile('/proc/version', `Linux version ${sampleHost.kernel} (buildd@portfolio) #53-Ubuntu SMP PREEMPT_DYNAMIC`);
        fsFile('/proc/uptime', '');
        fsFile('/proc/meminfo', [
            `MemTotal:       ${String(sampleHost.memory * 1024).padStart(12)} kB`,
            `MemFree:        ${String((sampleHost.memory - sampleHost.usedMemory) * 1024).padStart(12)} kB`,
            `MemAvailable:   ${String((sampleHost.memory - sampleHost.usedMemory) * 1024).padStart(12)} kB`,
            `SwapTotal:      ${String(sampleHost.swap * 1024).padStart(12)} kB`,
            'SwapFree:            8388608 kB',
        ].join('\n'));
        fsFile('/proc/cpuinfo', Array.from({ length: sampleHost.cpus }, (_, i) =>
            `processor\t: ${i}\nvendor_id\t: AuthenticAMD\nmodel name\t: ${sampleHost.cpu} 16-Core Processor\n` +
            `cpu MHz\t\t: 3000.000\nphysical id\t: 0\nsiblings\t: 32\ncore id\t\t: ${i % 16}\ncpu cores\t: 16` +
            `\nflags\t\t: fpu sse sse2 avx avx2`).join('\n\n'));
        fsFile('/etc/shadow', ''); fsGet('/etc/shadow').mode = '----------';
        fsFile(HOME + '/.bashrc', '# Portfolio shell configuration (simulated)\nexport EDITOR=vim\n');
        fsGet(HOME).children.push('.bashrc');
        fsGet('/etc/passwd').content += '\nwalid:x:1001:1001:Walid Abu Al-Afia:/home/walid:/bin/bash\nslurm:x:64030:64030:Slurm:/var/lib/slurm:/usr/sbin/nologin';
        fsDir('/home/walid', []); fsGet('/home').children.push('walid');
        fsDir('/apps', ['modulefiles']); fsGet('/').children.push('apps');
        fsDir('/apps/modulefiles', ['Core', 'Research']);
        ['Core', 'Research'].forEach(group => fsDir('/apps/modulefiles/' + group));
        moduleCatalog.forEach(([group, fullName]) => {
            const [name, version] = fullName.split('/');
            const parent = '/apps/modulefiles/' + group;
            if (!fsExists(parent + '/' + name)) {
                fsDir(parent + '/' + name); fsGet(parent).children.push(name);
            }
            fsGet(parent + '/' + name).children.push(version + '.lua');
            fsFile(parent + '/' + name + '/' + version + '.lua', `-- Illustrative portfolio modulefile\nwhatis("${fullName}")\nprepend_path("PATH", "/apps/${fullName}/bin")`);
        });
        ['/bin', '/usr/bin', '/boot', '/dev'].forEach(parent => {
            fsGet(parent).children.forEach(name => {
                if (fsExists(parent + '/' + name)) return;
                fsFile(parent + '/' + name, '');
                fsGet(parent + '/' + name).binary = !['null', 'zero'].includes(name);
                fsGet(parent + '/' + name).mode = parent === '/dev' ? 'crw-rw-rw-' : '-rwxr-xr-x';
            });
        });
        fsGet(HOME + '/resume.pdf').size = 27677;

        // Treasure hunt (dotfiles + small trail of hints)
        fsFile('/etc/.cluster_vault', [
            '# vault: do not commit real secrets here',
            '# (this is a fake file for a portfolio easter egg)',
            '',
            'If you are reading this, you\'re the kind of person I love working with.',
            '',
            'Hint 1: Logs rarely lie.',
            'Hint 2: Try: cat /var/log/boot.log',
            '',
            'Next: /var/lib/.cache/.sjhpc/README',
        ].join('\n'));

        fsFile('/var/lib/.cache/.sjhpc/README', [
            'stjude-hpc: scratch notes (simulated)',
            '',
            'Rule 0: no secrets in repos.',
            'Rule 1: observability beats guesswork.',
            '',
            'If you\'re here, you\'re close.',
            'Try: ls -a /var/lib/.cache/.sjhpc',
        ].join('\n'));

        fsFile('/var/lib/.cache/.sjhpc/.flag', [
            'FLAG{curious_sysadmin_detected}',
            '',
            'Nice. You found the treasure hunt.',
            'If you enjoyed this, open the terminal and type: about',
        ].join('\n'));
    }

    // Illustrative snapshots, independent of the portfolio's career/metric cards.
    // Slurm defaults: https://slurm.schedmd.com/{squeue,sinfo}.html
    const sampleJobs = [
        ['100042', 'gpu', 'train', 'walid', 'PD', '0:00', '1', '(Resources)'],
        ['100041', 'main-hpc', 'rnaseq', 'visitor', 'PD', '0:00', '2', '(Priority)'],
        ['100040', 'gpu', 'finetune', 'walid', 'R', '2:34:18', '1', 'gpu01'],
        ['100039', 'main-hpc', 'align', 'visitor', 'R', '1-04:12:09', '4', 'cpu[001-004]'],
        ['100038', 'main-hpc', 'assemble', 'walid', 'R', '6:08:42', '2', 'cpu[005-006]'],
    ];
    const samplePartitions = [
        ['main-hpc*', 'up', 'infinite', '6', 'alloc', 'cpu[001-006]'],
        ['main-hpc*', 'up', 'infinite', '10', 'idle', 'cpu[007-016]'],
        ['gpu', 'up', '2-00:00:00', '1', 'alloc', 'gpu01'],
        ['gpu', 'up', '2-00:00:00', '1', 'drain', 'gpu02'],
    ];

    function fixedTable(rows, widths, rightAligned = []) {
        return rows.map(row => row.map((value, i) => {
            const text = String(value);
            return rightAligned.includes(i) ? text.padStart(widths[i] || 0) : text.padEnd(widths[i] || 0);
        }).join(' ').trimEnd()).join('\n');
    }

    function snapshotOutput(text, label) {
        return `<div class="term-snapshot-note">Simulated snapshot · ${escapeHtml(label)}</div>` +
            `<pre class="term-screen" tabindex="0" role="region" aria-label="${escapeHtml(label)}">${escapeHtml(text)}</pre>`;
    }

    function slurmOutput(command, args) {
        const isQueue = command === 'squeue';
        let rows = isQueue ? sampleJobs : samplePartitions;
        let noHeader = false;
        const tokens = shellWords(args);
        for (let i = 0; i < tokens.length; i++) {
            const [flag, inlineValue] = tokens[i].split('=');
            if (flag === '--help') {
                return escapeHtml(`Usage: ${command} [-h] [-p partition]${isQueue ? ' [-u user]' : ''}\n\nSimulated shell: only these options are supported.\n  -h, --noheader    Omit column headings\n  -p, --partition   Filter by partition${isQueue ? '\n  -u, --user        Filter by user' : ''}`);
            }
            if (flag === '-h' || flag === '--noheader') { noHeader = true; continue; }
            const userFilter = isQueue && (flag === '-u' || flag === '--user');
            if (userFilter || flag === '-p' || flag === '--partition') {
                const value = inlineValue ?? tokens[++i];
                if (!value || value.startsWith('-')) return `<span class="term-error">${command}: option ${escapeHtml(flag)} requires an argument</span>`;
                const values = value.split(',');
                rows = rows.filter(row => values.includes(row[userFilter ? 3 : isQueue ? 1 : 0].replace(/\*$/, '')));
            } else {
                return `<span class="term-error">${command}: unsupported option: ${escapeHtml(tokens[i])}\nTry '${command} --help' for supported options.</span>`;
            }
        }
        const header = isQueue
            ? ['JOBID', 'PARTITION', 'NAME', 'USER', 'ST', 'TIME', 'NODES', 'NODELIST(REASON)']
            : ['PARTITION', 'AVAIL', 'TIMELIMIT', 'NODES', 'STATE', 'NODELIST'];
        const widths = isQueue ? [18, 9, 8, 8, 2, 10, 6, 0] : [9, 5, 10, 6, 6, 0];
        return snapshotOutput(fixedTable(noHeader ? rows : [header, ...rows], widths,
            isQueue ? [0, 1, 2, 3, 4, 5, 6] : [2, 3, 4]), `${command} · example cluster`);
    }

    function nvidiaOutput(args) {
        if (args) return '<span class="term-error">nvidia-smi: this simulated shell supports the default view only. Try: nvidia-smi</span>';
        // R550-style layout: 91 characters, including borders. These values are
        // a fixed example of gpu01, not measurements of the visitor's hardware.
        const border = '+' + '-'.repeat(89) + '+';
        const divider = '+' + [41, 24, 22].map(width => '-'.repeat(width)).join('+') + '+';
        const fullRow = text => '| ' + text.padEnd(87) + ' |';
        const gpuRow = (a, b, c) => '| ' + a.padEnd(39) + ' | ' + b.padEnd(22) + ' | ' + c.padStart(20) + ' |';
        const lines = [
            'Wed Sep  9 12:34:56 2026',
            border,
            fullRow('NVIDIA-SMI 550.54.15              Driver Version: 550.54.15      CUDA Version: 12.4'),
            '|' + divider.slice(1),
            gpuRow('GPU  Name                 Persistence-M', 'Bus-Id          Disp.A', 'Volatile Uncorr. ECC'),
            gpuRow('Fan  Temp   Perf          Pwr:Usage/Cap', '          Memory-Usage', 'GPU-Util  Compute M.'),
            gpuRow('', '', 'MIG M.'),
            '|' + [41, 24, 22].map(width => '='.repeat(width)).join('+') + '|',
            gpuRow('  0  NVIDIA A100-SXM4-80GB           On', '  00000000:31:00.0 Off', '0'),
            gpuRow('N/A   63C    P0            286W / 400W', '  40960MiB / 81920MiB', '96%      Default'),
            gpuRow('', '', 'Disabled'),
            divider,
            gpuRow('  1  NVIDIA A100-SXM4-80GB           On', '  00000000:4B:00.0 Off', '0'),
            gpuRow('N/A   61C    P0            274W / 400W', '  40960MiB / 81920MiB', '94%      Default'),
            gpuRow('', '', 'Disabled'),
            divider,
            '',
            border,
            fullRow('Processes:'),
            fullRow(' GPU   GI   CI        PID   Type   Process name                              GPU Memory'),
            fullRow('       ID   ID                                                               Usage'),
            '|' + '='.repeat(89) + '|',
            fullRow('   0   N/A  N/A     28419      C   python                                      40956MiB'),
            fullRow('   1   N/A  N/A     28420      C   python                                      40956MiB'),
            border,
        ];
        return snapshotOutput(lines.join('\n'), 'nvidia-smi · gpu01');
    }

    // One explicitly fictional workstation backs system information and /proc.
    const sampleHost = {
        name: 'cluster', os: 'Ubuntu 24.04.1 LTS', kernel: '6.8.0-52-generic',
        cpu: 'AMD EPYC 7313', cpus: 32, gpu: 'NVIDIA A100-SXM4-80GB',
        memory: 262144, usedMemory: 48234, swap: 8192, load: '2.41 2.09 1.83',
        bootAge: 17 * 86400 + 4 * 3600 + 12 * 60,
    };
    const shellStarted = performance.now();
    const sessionSeconds = () => Math.floor((performance.now() - shellStarted) / 1000);
    const systemSeconds = () => sampleHost.bootAge + sessionSeconds();
    function uptimeText() {
        const seconds = systemSeconds();
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor(seconds / 3600) % 24;
        const minutes = Math.floor(seconds / 60) % 60;
        return [days && `${days} days`, hours && `${hours} hours`, `${minutes} mins`].filter(Boolean).join(', ');
    }
    function readText(selector, root = document) {
        const source = root.querySelector(selector);
        if (!source) return '';
        const clone = source.cloneNode ? source.cloneNode(true) : source;
        clone.querySelectorAll('br').forEach(node => node.replaceWith(' '));
        return clone.textContent.trim().replace(/\s+/g, ' ');
    }
    function wrapText(text, width = 78, indent = '') {
        const lines = []; let line = indent;
        for (const word of text.split(/\s+/)) {
            if (line.length > indent.length && line.length + word.length + 1 > width) {
                lines.push(line); line = indent;
            }
            line += (line.length > indent.length ? ' ' : '') + word;
        }
        if (line.trim()) lines.push(line);
        return lines.join('\n');
    }
    function sectionTitle(text) { return `${text}\n${'─'.repeat(Math.min(78, text.length))}`; }
    function screenOutput(text, label, note = '', formatLine = escapeHtml) {
        const caption = note ? `<div class="term-snapshot-note">${escapeHtml(note)}</div>` : '';
        const content = text.split('\n').map(formatLine).join('\n');
        return `${caption}<pre class="term-screen" tabindex="0" role="region" aria-label="${escapeHtml(label)}">${content}</pre>`;
    }
    function commandError(command, message) {
        return `<span class="term-error">${escapeHtml(command + ': ' + message)}</span>`;
    }
    function projectDocument(card) {
        return [sectionTitle(readText('.service-name', card)), readText('.service-status', card), '',
            wrapText(readText('.service-desc', card)), '',
            'Stack: ' + [...card.querySelectorAll('.service-tags span')].map(tag => tag.textContent).join(' · ')].join('\n');
    }
    function portfolioDocument(page) {
        const root = document.querySelector('#dashboard-' + page);
        if (page === 'about') {
            return [sectionTitle(readText('#profile .identity-name')), readText('#profile .hero-statement'), '',
                readText('#profile .identity-title'), readText('#profile .identity-org'), '',
                wrapText(readText('#profile .identity-subtitle')), wrapText(readText('#profile .hero-location'))].join('\n');
        }
        if (page === 'experience') {
            return [...root.querySelectorAll('.squeue-row')].map(row => {
                const detail = document.getElementById(row.dataset.job);
                return [sectionTitle(readText('.sq-name', row)), readText('.sq-partition', row),
                    `${readText('.sq-time', row)}  |  ${readText('.sq-state', row)}`, '',
                    ...[...detail.querySelectorAll('li')].map(li => wrapText('• ' + li.textContent.trim(), 78, '  '))].join('\n');
            }).join('\n\n');
        }
        if (page === 'projects') {
            return [...root.querySelectorAll('.service-card')].map(projectDocument).join('\n\n');
        }
        if (page === 'skills') {
            const groups = [...root.querySelectorAll('.module-group')].map(group => [
                sectionTitle(readText('.module-group-title', group)),
                wrapText([...group.querySelectorAll('.module-items span')].map(tag => tag.textContent).join(' · ')),
            ].join('\n'));
            groups.push(sectionTitle('Languages') + '\n' + [...root.querySelectorAll('.interface-row')].map(row =>
                `${readText('.if-name', row).padEnd(12)} ${readText('.if-desc', row)}`).join('\n'));
            groups.push(sectionTitle('Certification') + '\n' + [readText('.cert-info h4', root), readText('.cert-info p', root), readText('.cert-year', root)].join('\n'));
            groups.push(sectionTitle('Focus areas') + '\n' + wrapText([...root.querySelectorAll('.focus-tag')].map(tag => tag.textContent).join(' · ')));
            return groups.join('\n\n');
        }
        if (page === 'education') {
            const lines = [...root.querySelectorAll('.syslog-entry')].map(row => {
                const date = readText('.syslog-time', row);
                const degree = readText('.syslog-msg strong', row);
                const grade = readText('.syslog-status-ok', row);
                const text = degree && grade ? [degree, grade].join(' · ') : readText('.syslog-msg', row);
                return (date ? '\n' : '') + wrapText((date ? date + '  |  ' : '') + text);
            });
            const courses = [...root.querySelectorAll('.module-group')].map(group =>
                readText('.module-group-title', group) + '\n' + wrapText([...group.querySelectorAll('.module-items span')].map(tag => tag.textContent).join(' · ')));
            return [sectionTitle('Education'), ...lines, '', sectionTitle('Selected coursework'), courses.join('\n\n'), '', sectionTitle('Awards & honors'),
                ...[...root.querySelectorAll('.award-item')].map(item => wrapText(item.textContent.trim()))].join('\n');
        }
        if (page === 'research') {
            const abstract = root.querySelector('.pub-abstract').cloneNode(true);
            abstract.querySelector('.pub-abstract-label')?.remove();
            return [wrapText(readText('.pub-title', root)), '─'.repeat(78), readText('.pub-venue', root), '',
                wrapText(readText('.pub-authors', root)), '', sectionTitle('Abstract'), wrapText(abstract.textContent.trim()), '',
                readText('.pub-doi', root), readText('.pub-pages', root),
                root.querySelector('.pub-link').href, '', sectionTitle('Research interests'),
                wrapText([...root.querySelectorAll('.focus-tag')].map(tag => tag.textContent).join(' · '))].join('\n');
        }
        if (page === 'contact') {
            return [sectionTitle(readText('#profile .identity-name')), '',
                ...[...root.querySelectorAll('.net-interface')].map(link => `${readText('.net-if-name', link).padEnd(12)} ${link.getAttribute('href').replace(/^mailto:/, '')}`), '',
                readText('.location-primary', root), readText('.location-secondary', root), readText('.location-origin', root), '',
                'Resume: run resume to download the PDF.'].join('\n');
        }
        return '';
    }

    // Illustrative Lmod catalog: versions are examples, not a production inventory.
    // Layout and marker semantics: https://lmod.readthedocs.io/en/latest/010_user.html
    const moduleCatalog = [
        ['Core', 'gcc/11.4.0'], ['Core', 'gcc/12.3.0', true],
        ['Core', 'python/3.11.8'], ['Core', 'python/3.12.2', true],
        ['Core', 'rust/1.76.0'], ['Core', 'go/1.22.1'], ['Core', 'java/21.0.2'],
        ['Core', 'r/4.3.2'], ['Core', 'ruby/3.3.0'], ['Core', 'cuda/12.4'],
        ['Core', 'openmpi/4.1.6'], ['Core', 'apptainer/1.3.1'], ['Core', 'cmake/3.28.3'],
        ['Research', 'pytorch/2.2.1'], ['Research', 'jupyterlab/4.1.2'],
        ['Research', 'alphafold/2.3.2'], ['Research', 'cryosparc/4.4.1'],
        ['Research', 'mlops-toolkit/site'], ['Research', 'ondemand/3.1.0'],
    ];
    const loadedModules = new Set(['gcc/12.3.0', 'python/3.11.8']);
    function columns(items, count = 3, width = 26) {
        const lines = [], height = Math.ceil(items.length / count);
        for (let row = 0; row < height; row++) {
            lines.push(Array.from({ length: count }, (_, col) => (items[col * height + row] || '').padEnd(width)).join('').trimEnd());
        }
        return lines.join('\n');
    }
    function moduleOutput(args) {
        const tokens = shellWords(args);
        const terse = tokens.includes('-t') || tokens.includes('--terse');
        const words = tokens.filter(word => !['-t', '--terse'].includes(word));
        const action = words.shift() || 'help';
        if (['help', '--help', '-h'].includes(action)) {
            return screenOutput('Usage: module [options] subcommand [args ...]\n\n' +
                '  avail [name]       List available modulefiles; optionally filter by name\n' +
                '  list               List currently loaded modules\n' +
                '  load name [...]    Load a module (default version when omitted)\n' +
                '  unload name [...]  Unload a module\n' +
                '  purge              Unload all modules\n' +
                '  -t, --terse        One module per line for avail and list\n\n' +
                'Module state is simulated for this browser session.\n' +
                'Try "module load cuda", then "module list".', 'module help');
        }
        if (action === 'avail' || action === 'av') {
            if (words.some(word => word.startsWith('-'))) return commandError('module', 'unsupported option; try module help');
            const matches = moduleCatalog.filter(([, name]) => words.every(word => name.includes(word)));
            if (!matches.length) return screenOutput('No module(s) or extension(s) found!', 'module avail', 'Simulated module environment · versions are illustrative');
            if (terse) return screenOutput(matches.map(([, name]) => name).join('\n'), 'module avail', 'Simulated module environment');
            const sections = ['Core', 'Research'].map(group => {
                const entries = matches.filter(([g]) => g === group).map(([, name, defaultVersion]) => {
                    const markers = [defaultVersion && 'D', loadedModules.has(name) && 'L'].filter(Boolean);
                    return name + (markers.length ? ` (${markers.join(',')})` : '');
                });
                return entries.length ? `------------------ /apps/modulefiles/${group} ------------------\n${columns(entries)}` : '';
            }).filter(Boolean);
            return screenOutput(sections.join('\n\n') + '\n\nWhere:\n  D: Default Module    L: Module is loaded\n\nUse "module load <name>" to load a module.', 'module avail', 'Simulated module environment · versions are illustrative');
        }
        if (action === 'list') {
            if (words.length) return commandError('module', 'list takes no arguments; try module help');
            const entries = [...loadedModules];
            return screenOutput(entries.length ? (terse ? entries.join('\n') : 'Currently Loaded Modules:\n' + columns(entries.map((name, i) => ` ${i + 1}) ${name}`), 2, 34)) : 'No modules loaded', 'module list', 'Simulated module environment');
        }
        if (action === 'purge') {
            if (words.length) return commandError('module', 'purge takes no arguments');
            loadedModules.clear(); return '';
        }
        if (action === 'load' || action === 'unload') {
            if (!words.length) return commandError('module', `${action} requires a module name`);
            const resolved = [];
            for (const spec of words) {
                const candidates = moduleCatalog.filter(([, name]) => name === spec || name.split('/')[0] === spec);
                const selected = candidates.find(([, , defaultVersion]) => defaultVersion) || candidates.at(-1);
                if (!selected) return commandError('Lmod', `The following module(s) are unknown: "${spec}"`);
                resolved.push(selected[1]);
            }
            for (let i = 0; i < resolved.length; i++) {
                const name = resolved[i];
                for (const loaded of loadedModules) {
                    if (loaded === words[i] || (!words[i].includes('/') && loaded.split('/')[0] === words[i]) ||
                        (action === 'load' && loaded.split('/')[0] === name.split('/')[0])) loadedModules.delete(loaded);
                }
                if (action === 'load') loadedModules.add(name);
            }
            return '';
        }
        return commandError('module', `unknown subcommand '${action}'; try module help`);
    }

    function neofetchOutput(args) {
        if (args === '--help') return screenOutput('Usage: neofetch [--off]\n\n  --off    Hide the ASCII logo\n\nCustom portfolio configuration; workstation values are simulated.', 'neofetch help');
        if (args && args !== '--off') return commandError('neofetch', 'unsupported option; try neofetch --help');
        // A custom ASCII logo is supported by Neofetch; fields follow its normal layout.
        const logo = [
            '                         ',
            '  __      __             ',
            '  \\ \\    / /             ',
            '   \\ \\/\\/ /              ',
            '    \\_/\\_/               ',
            '                         ',
            '  walid / infrastructure  ',
        ];
        const details = [
            ['OS', `${sampleHost.os} x86_64`], ['Host', `${sampleHost.name} (research sandbox)`],
            ['Kernel', sampleHost.kernel], ['Uptime', uptimeText()], ['Packages', '1842 (dpkg)'],
            ['Shell', 'bash 5.2.21'], ['Terminal', 'portfolio shell'],
            ['CPU', `${sampleHost.cpu} (${sampleHost.cpus}) @ 3.000GHz`],
            ['GPU', `2 × ${sampleHost.gpu}`], ['Memory', `${sampleHost.usedMemory}MiB / ${sampleHost.memory}MiB`],
            ['', ''], ['Name', readText('#profile .identity-name')],
            ['Role', readText('#profile .identity-title')], ['Org', readText('#profile .identity-org')],
            ['Location', readText('.location-primary')], ['Focus', 'AI infrastructure · MCP · HPC'],
            ['Study', readText('.overview-details .role-row:last-child .role-name') + ' · ' + readText('.overview-details .role-row:last-child .role-org')],
        ];
        const info = [`visitor@${sampleHost.name}`, '─'.repeat(8 + sampleHost.name.length), ...details.map(([key, value]) => key ? `${key}: ${value}` : '')];
        const logoWidth = 29;
        const lines = info.map((line, i) => (args === '--off' ? '' : (logo[i] || '').padEnd(logoWidth)) + line);
        return screenOutput(lines.join('\n'), 'neofetch', 'Simulated workstation · profile fields are from this portfolio', (line, index) => {
            const left = args === '--off' ? '' : `<span class="term-success" aria-hidden="true">${escapeHtml(line.slice(0, logoWidth))}</span>`;
            const value = args === '--off' ? line : line.slice(logoWidth);
            const colon = value.indexOf(':');
            const formatted = colon > 0 ? `<span class="term-info">${escapeHtml(value.slice(0, colon + 1))}</span>${escapeHtml(value.slice(colon + 1))}` : escapeHtml(value);
            return left + (index < 2 ? `<span class="term-success">${formatted}</span>` : formatted);
        });
    }

    // Static process sample: ordinary executables performing portfolio-related work.
    const sampleProcesses = [
        [28419, 'walid', 20, 0, '18.2G', '8234M', '412M', 'R', 122.8, 3.1, '12:34.56', 'python -m mlops_toolkit.train'],
        [28420, 'walid', 20, 0, '16.4G', '6144M', '384M', 'R', 56.4, 2.3, '08:21.09', 'python alphafold_api.py'],
        [29103, 'walid', 20, 0, '12.6G', '4096M', '256M', 'S', 21.7, 1.6, '04:12.73', 'cryosparc_master'],
        [30122, 'walid', 20, 0, '1024M', '256M', '18M', 'R', 10.1, 0.1, '02:48.19', 'rsync -a /data/cryo-em/ /imaging/'],
        [812, 'prometheus', 20, 0, '3240M', '1024M', '32M', 'S', 2.2, 0.4, '01:36.44', 'prometheus --config.file=/etc/prometheus/prometheus.yml'],
        [30130, 'walid', 20, 0, '2048M', '512M', '64M', 'S', 1.8, 0.2, '00:42.18', 'jupyter-lab --no-browser'],
        [833, 'grafana', 20, 0, '1744M', '384M', '24M', 'S', 0.9, 0.1, '00:18.92', 'grafana server'],
        [31842, 'visitor', 20, 0, '124M', '8120K', '4096K', 'R', 0.5, 0.0, '00:00.31', 'htop'],
        [901, 'slurm', 20, 0, '256M', '64M', '12M', 'S', 0.2, 0.0, '00:08.14', 'slurmctld -D'],
        [31001, 'visitor', 20, 0, '9216K', '5120K', '3328K', 'S', 0.0, 0.0, '00:00.02', '-bash'],
    ];
    function htopOutput(args) {
        const tokens = shellWords(args); let rows = [...sampleProcesses];
        for (let i = 0; i < tokens.length; i++) {
            const [flag, inline] = tokens[i].split('=');
            if (['--help', '-h'].includes(flag)) return screenOutput('Usage: htop [-u user] [-p pid[,pid...]]\n\n  -u, --user    Show a user’s processes\n  -p, --pid     Show selected process IDs\n\nThis portfolio renders a static snapshot, not an interactive process manager.', 'htop help');
            if (!['-u', '--user', '-p', '--pid'].includes(flag)) return commandError('htop', `unsupported option '${flag}'; try htop --help`);
            const value = inline ?? tokens[++i];
            if (!value || value.startsWith('-')) return commandError('htop', `option ${flag} requires an argument`);
            const isUser = flag === '-u' || flag === '--user';
            if (!isUser && !/^\d+(,\d+)*$/.test(value)) return commandError('htop', 'invalid PID list');
            rows = rows.filter(row => value.split(',').includes(String(row[isUser ? 1 : 0])));
        }
        const meter = (label, filled, value) => `${label.padStart(3)}[${('|'.repeat(filled)).padEnd(18)}${value.padStart(12)}]`;
        const lines = [
            meter('Avg', 2, '6.8%') + '   Tasks: 186, 642 thr; 4 running',
            meter('Mem', 4, '47.1G/256G') + `   Load average: ${sampleHost.load}`,
            meter('Swp', 0, '0K/8.00G') + `   Uptime: ${Math.floor(systemSeconds() / 86400)} days, ${[Math.floor(systemSeconds() / 3600) % 24, Math.floor(systemSeconds() / 60) % 60, systemSeconds() % 60].map(value => String(value).padStart(2, '0')).join(':')}`,
            '',
        ];
        const header = ['PID', 'USER', 'PRI', 'NI', 'VIRT', 'RES', 'SHR', 'S', 'CPU%', 'MEM%', 'TIME+', 'Command'];
        const formatted = rows.map(row => row.map((value, i) => i === 8 || i === 9 ? value.toFixed(1) : value));
        const table = fixedTable([header, ...formatted], [6, 10, 3, 3, 5, 5, 5, 1, 5, 5, 9, 0], [0, 2, 3, 4, 5, 6, 8, 9, 10]);
        lines.push(...table.split('\n'));
        return screenOutput(lines.join('\n'), 'htop', `Simulated htop snapshot · ${sampleHost.cpus} CPUs · workloads inspired by this portfolio`, (line, index) => {
            const klass = index === 4 ? 'term-table-heading' : index === 5 && rows.length ? 'term-table-selected' : index < 3 ? 'term-success' : '';
            return klass ? `<span class="${klass}">${escapeHtml(line)}</span>` : escapeHtml(line);
        });
    }

    const commands = {
        help: () => `<span class="term-bold">Available commands:</span>

  <span class="term-info">Filesystem:</span>
  <span class="term-success">ls</span>           - list files (try: ls -a /etc)
  <span class="term-success">cd</span>           - change directory (try: cd /var/log)
  <span class="term-success">pwd</span>          - print working directory
  <span class="term-success">cat</span>          - print file contents (supports quoted paths)
  <span class="term-success">echo</span>         - print text
  <span class="term-success">whoami</span>       - current user
  <span class="term-success">uname -a</span>     - sample system information
  <span class="term-success">uptime</span>       - sample workstation uptime and load
  <span class="term-success">date</span>         - current date and time
  <span class="term-success">exit</span>         - close terminal

  <span class="term-success">about</span>        - learn about me
  <span class="term-success">experience</span>   - work experience
  <span class="term-success">skills</span>       - technical skills
  <span class="term-success">education</span>    - education background
  <span class="term-success">projects</span>     - view projects
  <span class="term-success">research</span>     - publications
  <span class="term-success">contact</span>      - get in touch
  <span class="term-success">goto</span>         - open a page (try: goto projects)
  <span class="term-success">resume</span>       - download resume
  <span class="term-success">clear</span>        - clear terminal
  <span class="term-success">help</span>         - this message

<span class="term-info">HPC commands:</span>
  <span class="term-success">squeue</span>       - sample Slurm queue (try: squeue -u walid)
  <span class="term-success">nvidia-smi</span>   - sample GPU status and processes
  <span class="term-success">module avail</span> - sample modulefiles (try: module list)
  <span class="term-success">sinfo</span>        - sample partitions (try: sinfo -p gpu)
  <span class="term-success">neofetch</span>     - system and profile summary
  <span class="term-success">htop</span>         - sample process viewer (try: htop -u walid)

<span class="term-muted">treasure hunt:</span> try <span class="term-success">cd /</span> then <span class="term-success">ls</span>, and check <span class="term-success">/etc</span> + <span class="term-success">/var/log</span>`,

        about: () => screenOutput(portfolioDocument('about'), 'about'),
        experience: () => screenOutput(portfolioDocument('experience'), 'experience'),
        skills: () => screenOutput(portfolioDocument('skills'), 'skills'),
        education: () => screenOutput(portfolioDocument('education'), 'education'),
        projects: () => screenOutput(portfolioDocument('projects'), 'projects'),
        research: () => screenOutput(portfolioDocument('research'), 'research'),
        contact: () => screenOutput(portfolioDocument('contact'), 'contact'),
        echo: args => {
            const words = shellWords(args); let escapes = false;
            while (words.length && /^-[neE]+$/.test(words[0])) {
                for (const flag of words.shift().slice(1)) { if (flag === 'e') escapes = true; if (flag === 'E') escapes = false; }
            }
            let text = words.join(' ');
            if (escapes) text = text.replace(/\\([ntr\\])/g, (_, char) => ({ n: '\n', t: '\t', r: '\r', '\\': '\\' })[char]);
            return escapeHtml(text);
        },
        goto: args => {
            const page = args.toLowerCase();
            if (!Router.pages.includes(page)) return '<span class="term-error">unknown page. try: goto projects</span>';
            Router.navigateTo(page);
            closeTerminal();
            return '';
        },

        resume: () => {
            // Trigger download
            const a = document.createElement('a');
            a.href = 'abualafia-curriculum-vitae.pdf';
            a.download = 'abualafia-resume.pdf';
            a.click();
            return `<span class="term-success">Resume download requested.</span>
<span class="term-muted">If download didn't start:</span> <a href="abualafia-curriculum-vitae.pdf" download="abualafia-resume.pdf">click here</a>`;
        },

        squeue: args => slurmOutput('squeue', args),
        'nvidia-smi': args => nvidiaOutput(args),
        module: args => moduleOutput(args),
        sinfo: args => slurmOutput('sinfo', args),
        neofetch: args => neofetchOutput(args),
        htop: args => htopOutput(args),

        // Filesystem helpers (simulated)
        pwd: () => `${cwd}`,

        cd: (args) => {
            if (args === '--help') return screenOutput('Usage: cd [dir]\n\nChange directory in the simulated filesystem. With no argument, go home.', 'cd help');
            const words = shellWords(args);
            if (words.length > 1) return commandError('cd', 'too many arguments');
            const targetArg = words[0] || HOME;

            // Convenience: allow `cd overview` to navigate dashboards
            const dash = targetArg.toLowerCase();
            if (Router?.pages?.includes?.(dash)) {
                Router.navigateTo(dash);
                closeTerminal();
                return `<span class="term-success">Navigating to ${escapeHtml(dash)}...</span>`;
            }

            const target = resolvePath(targetArg);

            if (!hasPermission(target)) {
                return `<span class="term-error">cd: ${escapeHtml(targetArg)}: Permission denied</span>`;
            }

            if (!fsExists(target)) {
                return `<span class="term-error">cd: ${escapeHtml(targetArg)}: No such file or directory</span>`;
            }

            const node = fsGet(target);
            if (node.type !== 'dir') {
                return `<span class="term-error">cd: ${escapeHtml(targetArg)}: Not a directory</span>`;
            }

            setCwd(target);
            return '';
        },

        ls: args => lsOutput(args),
        cat: args => catOutput(args),
        uname: args => unameOutput(args),
        uptime: args => uptimeOutput(args),
        date: args => dateOutput(args),
        whoami: args => args ? commandError('whoami', 'extra operand') : 'visitor',

    };

    // Easter egg commands
    const easterEggs = {
        sudo: () => commandError('sudo', 'visitor is not in the sudoers file.'),

        rm: args => {
            const { paths } = parseArgs(args);
            return paths.length ? paths.map(path => commandError('rm', `cannot remove '${path}': Read-only file system`)).join('\n') : commandError('rm', 'missing operand');
        },

        coffee: () => `<span class="term-info">
      ( (
       ) )
    ........
    |      |]
    \\      /
     \`----'
</span>
Here's your coffee ☕
Double espresso, Memphis style.`,

        mars: () => `<span class="term-success">
          .  *  .   *    .  *
       *    __  *    .      *
    .   *  /  \\    .   *  .
      .   |    |  *    .
   *      |    |      *   .
     .    |    |   .    *
  *    .__|    |__ .      *
       \\          /   .
        \\        /  *
         \\______/
</span>
<span class="term-muted">A relic from the old Martian theme. The red planet remembers.</span>`,

        hack: () => `<span class="term-success">
Initializing breach protocol...
[████████████████████████] 100%

ACCESS GRANTED: Welcome to Olympus Mons Base 🚀

...just kidding. This is a portfolio site.
</span>
<span class="term-muted">Try 'help' for actual commands.</span>`,

        matrix: () => `<span class="term-success">Wake up, engineer...</span>
<span class="term-info">The red pill shows you how deep the HPC rabbit hole goes.</span>
<span class="term-muted">Follow the blinking LED... 🟢</span>`,

        exit: () => {
            setTimeout(() => closeTerminal(), 200);
            return `<span class="term-muted">Goodbye! Closing terminal...</span>`;
        },

        vim: () => '<span class="term-muted">vim: editor emulation is unavailable in this read-only portfolio shell.</span>',

        emacs: () => '<span class="term-muted">emacs: editor emulation is unavailable in this read-only portfolio shell.</span>',
    };

    function executeCommand(raw) {
        const trimmed = raw.trim();
        if (!trimmed) return;

        addCommandLine(trimmed);

        try { shellWords(trimmed); } catch (error) { addOutput(commandError('bash', error.message)); scrollToBottom(); return; }
        const lower = trimmed.toLowerCase();
        const parts = trimmed.split(/\s+/);
        const cmd1 = (parts[0] || '').toLowerCase();
        const cmd2 = (parts[1] || '').toLowerCase();
        const restArgs = trimmed.slice(parts[0].length).trim();
        const twoWord = cmd2 ? `${cmd1} ${cmd2}` : '';

        if (lower === 'clear') {
            clearTerminal();
            return;
        }

        // Prefer multiword commands (e.g., \"module avail\")
        if (twoWord && Object.hasOwn(commands, twoWord)) {
            const handler = commands[twoWord];
            const argStr = trimmed.replace(/^\S+\s+\S+\s*/, '');
            const result = typeof handler === 'function' ? handler(argStr) : handler;
            if (result) addOutput(result);
        } else if (Object.hasOwn(commands, cmd1)) {
            const handler = commands[cmd1];
            const result = typeof handler === 'function' ? handler(restArgs) : handler;
            if (result) addOutput(result);
        } else if (Object.hasOwn(easterEggs, lower)) {
            const handler = easterEggs[lower];
            const result = typeof handler === 'function' ? handler(restArgs) : handler;
            if (result) addOutput(result);
        } else if (Object.hasOwn(easterEggs, cmd1)) {
            const result = easterEggs[cmd1](restArgs);
            if (result) addOutput(result);
        }
        // Unknown
        else {
            addOutput(`<span class="term-error">bash: ${escapeHtml(cmd1)}: command not found</span>
<span class="term-muted">Type 'help' to see available commands</span>`);
        }

        scrollToBottom();
    }

    function addCommandLine(cmd) {
        const block = document.createElement('div');
        block.className = 'term-block';
        block.innerHTML = `<div class="term-cmd-line"><span class="terminal-prompt">visitor@cluster:${escapeHtml(formatPromptPath(cwd))}$</span> <span class="term-cmd-text">${escapeHtml(cmd)}</span></div>`;
        output.appendChild(block);
    }

    function addOutput(html) {
        const div = document.createElement('div');
        div.className = 'term-output';
        div.innerHTML = html;
        output.appendChild(div);
        while (output.childElementCount > 200) output.firstElementChild.remove();
    }

    function clearTerminal() {
        output.innerHTML = '';
        const welcome = document.createElement('div');
        welcome.className = 'terminal-welcome';
        welcome.innerHTML = `<p>Terminal cleared. Type <span class="term-highlight">help</span> for commands.</p>`;
        output.appendChild(welcome);
    }

    function scrollToBottom() {
        body.scrollTop = body.scrollHeight;
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    }

    function openTerminal() {
        Router.closeMore();
        Dialogs.open(overlay, input);
    }

    function closeTerminal() {
        if (overlay.classList.contains('visible')) Dialogs.close();
    }

    function autocomplete(partial) {
        const allCmds = [...Object.keys(commands), ...Object.keys(easterEggs)];
        const matches = allCmds.filter(c => c.startsWith(partial));
        if (matches.length === 1) {
            input.value = matches[0];
        } else if (matches.length > 1) {
            addCommandLine(partial);
            addOutput(`<span class="term-info">Suggestions:</span> ${matches.join('  ')}`);
            scrollToBottom();
        }
    }

    function init() {
        overlay = document.getElementById('terminal-overlay');
        body = document.getElementById('terminal-body');
        output = document.getElementById('terminal-output');
        input = document.getElementById('terminal-input');

        if (!overlay || !input) return;

        // Initialize fake filesystem once
        if (fsNodes.size === 0) {
            fsInit();
        }
        setCwd(HOME);

        // Input handling
        input.addEventListener('keydown', (e) => {
            if (e.isComposing) return;
            if (e.ctrlKey && e.key === 'l') { e.preventDefault(); clearTerminal(); return; }
            if (e.ctrlKey && e.key === 'c') { e.preventDefault(); input.value = ''; return; }
            if (e.key === 'Enter') {
                const cmd = input.value;
                if (cmd.trim()) {
                    commandHistory.push(cmd);
                    if (commandHistory.length > 100) commandHistory.shift();
                    historyIndex = commandHistory.length;
                    executeCommand(cmd);
                }
                input.value = '';
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (historyIndex > 0) {
                    historyIndex--;
                    input.value = commandHistory[historyIndex];
                }
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (historyIndex < commandHistory.length - 1) {
                    historyIndex++;
                    input.value = commandHistory[historyIndex];
                } else {
                    historyIndex = commandHistory.length;
                    input.value = '';
                }
            } else if (e.key === 'Tab' && !e.shiftKey && input.value.trim()) {
                e.preventDefault();
                if (input.value.trim()) {
                    autocomplete(input.value.trim().toLowerCase());
                }
            }
        });

        // Focus input on body click
        body.addEventListener('click', event => {
            if (!event.target.closest('a,button,.term-screen') && !window.getSelection()?.toString()) input.focus();
        });

        window.visualViewport?.addEventListener('resize', () => {
            if (overlay.classList.contains('visible')) requestAnimationFrame(scrollToBottom);
        });

        // Close button
        const closeBtn = document.getElementById('terminal-close');
        if (closeBtn) closeBtn.addEventListener('click', closeTerminal);

        // Close on backdrop
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeTerminal();
        });

        // Open buttons
        const topBtn = document.getElementById('topbar-terminal-btn');
        const sideBtn = document.getElementById('sidebar-terminal-btn');
        const mobileBtn = document.getElementById('mobile-terminal-btn');

        document.querySelectorAll('[data-open-terminal]').forEach(button => button.addEventListener('click', openTerminal));
        if (topBtn) topBtn.addEventListener('click', openTerminal);
        if (sideBtn) sideBtn.addEventListener('click', (e) => { e.preventDefault(); openTerminal(); });
        if (mobileBtn) mobileBtn.addEventListener('click', (e) => { e.preventDefault(); openTerminal(); Router.closeMore(); });

        // Escape to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlay.classList.contains('visible')) {
                closeTerminal();
            }
        });
    }

    return { init, openTerminal, closeTerminal };
})();
