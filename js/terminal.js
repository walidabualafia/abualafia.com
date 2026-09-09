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

    function parseArgs(argString) {
        const raw = (argString || '').trim();
        if (!raw) return { flags: new Set(), paths: [] };
        const parts = raw.split(/\s+/);
        const flags = new Set(parts.filter(p => p.startsWith('-')));
        const paths = parts.filter(p => !p.startsWith('-'));
        return { flags, paths };
    }

    function setCwd(path) {
        cwd = normalizePath(path);
        // Update input prompt
        const promptEl = document.querySelector('.terminal-input-line .terminal-prompt');
        if (promptEl) promptEl.textContent = `visitor@cluster:${formatPromptPath(cwd)}$`;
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
        fsFile('/etc/hostname', 'walid-cluster');
        fsFile('/etc/hosts', [
            '127.0.0.1\\tlocalhost',
            '127.0.1.1\\twalid-cluster',
            '',
            '# The following lines are desirable for IPv6 capable hosts',
            '::1\\tlocalhost ip6-localhost ip6-loopback',
            'ff02::1\\tip6-allnodes',
            'ff02::2\\tip6-allrouters',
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
            'sudo:x:27:visitor',
            'grafana:x:472:',
            'prometheus:x:65534:',
            'users:x:100:visitor',
        ].join('\n'));

        // Use the existing MOTD text (keeps consistency)
        fsFile('/etc/motd', commands['cat /etc/motd']());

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
        document.querySelectorAll('.service-card').forEach(card => fsFile(HOME + '/projects/' + card.querySelector('.service-name').textContent + '.txt', portfolioText('#' + card.id)));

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

    function portfolioText(selector) {
        const source = document.querySelector(selector);
        if (!source) return 'content unavailable';
        const clone = source.cloneNode(true);
        clone.querySelectorAll('.panel-subtitle, .dashboard-actions, .section-index, .squeue-header, .job-stdout-header, .hero-actions, .terminal-launch').forEach(node => node.remove());
        clone.querySelectorAll('br').forEach(node => node.replaceWith(' '));
        clone.querySelectorAll('h1,h2,h3,h4,p,li,.sq-col,.module-group-title,.module-items span,.role-row,.event-entry,.panel-header,.stat-label,.stat-body,.syslog-entry,.interface-row,.service-tags,.net-if-header,.net-if-body').forEach(node => node.append('\n'));
        return clone.textContent.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    }
    function portfolioOutput(selector) { return escapeHtml(portfolioText(selector)); }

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
        const tokens = args ? args.split(/\s+/) : [];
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

    const commands = {
        help: () => `<span class="term-bold">Available commands:</span>

  <span class="term-info">Filesystem:</span>
  <span class="term-success">ls</span>           - list files (try: ls -a /etc)
  <span class="term-success">cd</span>           - change directory (try: cd /var/log)
  <span class="term-success">pwd</span>          - print working directory
  <span class="term-success">cat</span>          - print file contents

  <span class="term-success">about</span>        - learn about me
  <span class="term-success">experience</span>   - work experience
  <span class="term-success">skills</span>       - technical skills
  <span class="term-success">education</span>    - education background
  <span class="term-success">projects</span>     - view projects
  <span class="term-success">research</span>     - publications
  <span class="term-success">contact</span>      - get in touch
  <span class="term-success">goto</span>         - open a page (try: goto projects)
  <span class="term-success">resume</span>       - download CV
  <span class="term-success">clear</span>        - clear terminal
  <span class="term-success">help</span>         - this message

<span class="term-info">HPC commands:</span>
  <span class="term-success">squeue</span>       - sample Slurm queue (try: squeue -u walid)
  <span class="term-success">nvidia-smi</span>   - sample GPU status and processes
  <span class="term-success">module avail</span> - available modules
  <span class="term-success">sinfo</span>        - sample partitions (try: sinfo -p gpu)
  <span class="term-success">neofetch</span>     - system info
  <span class="term-success">htop</span>         - portfolio roles

<span class="term-muted">treasure hunt:</span> try <span class="term-success">cd /</span> then <span class="term-success">ls</span>, and check <span class="term-success">/etc</span> + <span class="term-success">/var/log</span>`,

        about: () => portfolioOutput('#profile'),
        experience: () => portfolioOutput('#dashboard-experience'),
        skills: () => portfolioOutput('#dashboard-skills'),
        education: () => portfolioOutput('#dashboard-education'),
        projects: () => portfolioOutput('#dashboard-projects'),
        research: () => portfolioOutput('#dashboard-research'),
        contact: () => portfolioOutput('#dashboard-contact'),
        echo: args => escapeHtml(args || ''),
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
            a.download = '';
            a.click();
            return `<span class="term-success">$ wget abualafia-curriculum-vitae.pdf</span>

Downloading resume... <span class="term-success">done</span>
<span class="term-muted">If download didn't start:</span> <a href="abualafia-curriculum-vitae.pdf" download>click here</a>`;
        },

        squeue: args => slurmOutput('squeue', args),
        'nvidia-smi': args => nvidiaOutput(args),
        'module avail': () => portfolioOutput('.module-list'),
        sinfo: args => slurmOutput('sinfo', args),
        neofetch: () => '<span class="term-success">walid@portfolio:~$</span>\n\n' + portfolioOutput('#profile') + '\n\n<span class="term-muted">shell: simulated · stack: html / css / javascript</span>',
        htop: () => '<span class="term-muted">portfolio roles / not live processes</span>\n\n' + portfolioOutput('.overview-details .panel:first-child'),
        'cat /etc/motd': () => "welcome to the portfolio shell.\nthis is a simulated playground. type help to explore.",

        // Filesystem helpers (simulated)
        pwd: () => `${cwd}`,

        cd: (args) => {
            const targetArg = (args || '').trim() || HOME;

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

        ls: (args) => {
            const parsed = parseArgs(args);
            const showAll = parsed.flags.has('-a') || parsed.flags.has('-la') || parsed.flags.has('-al');
            const targetArg = parsed.paths[0] || '';
            const target = resolvePath(targetArg);

            if (!hasPermission(target)) {
                return `<span class="term-error">ls: cannot open directory '${escapeHtml(targetArg || target)}': Permission denied</span>`;
            }

            if (!fsExists(target)) {
                return `<span class="term-error">ls: cannot access '${escapeHtml(targetArg || target)}': No such file or directory</span>`;
            }

            const node = fsGet(target);
            if (node.type === 'file') {
                return escapeHtml(target.split('/').pop() || target);
            }

            const items = node.children
                .filter(name => showAll || !name.startsWith('.'))
                .slice()
                .sort((a, b) => a.localeCompare(b));

            if (showAll) {
                items.unshift('..');
                items.unshift('.');
            }

            return items.map(name => {
                const full = normalizePath((target === '/' ? '' : target) + '/' + name);
                const n = fsGet(full);
                if (name === '.' || name === '..') {
                    return `<span class="term-muted">${escapeHtml(name)}</span>`;
                }
                if (n && n.type === 'dir') {
                    return `<span class="term-info">${escapeHtml(name)}/</span>`;
                }
                if (name.endsWith('.log') || name === 'syslog' || name === 'auth.log' || name === 'boot.log') {
                    return `<span class="term-muted">${escapeHtml(name)}</span>`;
                }
                if (name.endsWith('.conf') || name.endsWith('.ini') || name.endsWith('.yml') || name.endsWith('.yaml')) {
                    return `<span class="term-bold">${escapeHtml(name)}</span>`;
                }
                return escapeHtml(name);
            }).join('  ');
        },

        cat: (args) => {
            const targetArg = (args || '').trim();
            if (!targetArg) {
                return `<span class="term-error">cat: missing file operand</span>`;
            }

            const target = resolvePath(targetArg);

            if (!hasPermission(target)) {
                return `<span class="term-error">cat: ${escapeHtml(targetArg)}: Permission denied</span>`;
            }

            // Preserve old portfolio files behavior
            if (target === '/home/visitor/about.txt') return commands.about();
            if (target === '/home/visitor/experience.txt') return commands.experience();
            if (target === '/home/visitor/skills.txt') return commands.skills();
            if (target === '/home/visitor/education.log') return commands.education();
            if (target === '/home/visitor/contact.vcf') return commands.contact();
            if (target === '/home/visitor/resume.pdf') {
                return `<span class="term-muted">Binary file (PDF). Try:</span> <a href="abualafia-curriculum-vitae.pdf" download>download CV</a>`;
            }

            if (!fsExists(target)) {
                return `<span class="term-error">cat: ${escapeHtml(targetArg)}: No such file or directory</span>`;
            }

            const node = fsGet(target);
            if (node.type !== 'file') {
                return `<span class="term-error">cat: ${escapeHtml(targetArg)}: Is a directory</span>`;
            }

            return escapeHtml(node.content);
        },
    };

    // Easter egg commands
    const easterEggs = {
        sudo: () => `<span class="term-error">Permission denied: nice try, but you don't have sudo on this cluster.</span>
<span class="term-muted">Contact your sysadmin (that's me).</span>`,

        'rm -rf /': () => `<span class="term-error">rm: cannot remove '/': Operation not permitted</span>
<span class="term-muted">Did you really think that would work on an HPC cluster?</span>`,

        'rm -rf': () => `<span class="term-error">rm: missing operand</span>
<span class="term-muted">Nice try though.</span>`,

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

        whoami: () => `visitor

<span class="term-muted">Hint: try the 'about' command to learn about Walid</span>`,


        uname: () => 'portfolio shell / simulated unix environment',

        'uname -a': () => 'portfolio shell / html + css + javascript / simulated unix environment',

        uptime: () => `page session: ${Math.floor(performance.now() / 1000)} seconds`,

        date: () => new Date().toString(),



        exit: () => {
            setTimeout(() => closeTerminal(), 200);
            return `<span class="term-muted">Goodbye! Closing terminal...</span>`;
        },

        vim: () => `<span class="term-muted">You're trapped in vim! Just kidding, type :q to... wait, this isn't vim.</span>`,

        emacs: () => `<span class="term-muted">M-x butterfly... this is a web terminal, not Emacs.</span>`,
    };

    function executeCommand(raw) {
        const trimmed = raw.trim();
        if (!trimmed) return;

        addCommandLine(trimmed);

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
            const argStr = trimmed.slice((parts[0] + ' ' + parts[1]).length).trim();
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
            addOutput(`<span class="term-error">command not found: ${escapeHtml(trimmed)}</span>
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
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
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
