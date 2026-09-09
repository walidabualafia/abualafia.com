# walid / portfolio

A minimal portfolio with native system typography, light surfaces, a dark interactive infrastructure map, and a simulated Unix shell. No framework, build step, runtime dependencies, or backend.

## Run locally

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765`. The existing GitHub Pages / custom-domain setup is unchanged.

## Updating content

`index.html` is the content source. Edit the text in its labeled sections; the terminal reads the same HTML, including hidden pages. Names and technical terms keep their intended capitalization. The lowercase personal wordmark and Unix paths preserve the site’s engineering character. Do not lowercase URLs or shell commands.

| Content | Location in `index.html` |
| --- | --- |
| Introduction, role, affiliation, education, location | `#profile` |
| Infrastructure figures and their context | `.metrics-grid` |
| Current roles and milestones | `.overview-details` |
| Work history and responsibilities | `#dashboard-experience` |
| Technologies, certifications, focus areas | `#dashboard-skills` |
| Education and awards | `#dashboard-education` |
| Publications | `#dashboard-research` |
| Project descriptions and tags | `#dashboard-projects` |
| Email, social links, location and CV | `#dashboard-contact` |
| Search/social descriptions and Person structured data | `<head>` |

When changing a role, update its overview summary, detailed work-history entry, and search/social metadata together. Keep projected graduation dates marked as expected. The existing numerical claims and credentials were retained from the original portfolio; they were not independently verified.

Keep `id` attributes stable: links such as `#/experience/job-ce2` and `#/projects/project-mlops-toolkit` open a specific entry. The stack inspector reads project descriptions and the `#evidence-storage` work-history item directly. Its selectors and destinations live in `js/stack.js`. Update those mappings when replacing the featured work. The five-layer layout already accommodates compute, storage, orchestration, models, and software/tooling without requiring a visual redesign.

Replace `abualafia-curriculum-vitae.pdf` to update the downloadable CV. `profile.png` is the portrait. Public links and the terminal download use those same files.

## Implementation

- `css/theme.css`: light palette, native system typography, focus treatment, reduced motion. The stack and terminal define their own dark palettes.
- `css/layout.css`: translucent top navigation, document spacing, shared panels.
- `css/dashboards.css`: overview, architecture map, section-specific layouts.
- `css/responsive.css`: phone/tablet layouts, translucent mobile navigation, safe areas, print view.
- `css/terminal.css`: shell and virtual-keyboard layout.
- `js/router.js`: hash routes, deep links, navigation state, route focus.
- `js/dialogs.js`: shared modal focus containment, background isolation, focus restoration.
- `js/stack.js`: layer selection and cancellable workload walkthrough.
- `js/panels.js`: accessible work-history disclosures.
- `js/terminal.js`: simulated filesystem and commands; portfolio text is read from the page.
- `js/eggs.js`: shortcuts and hidden discoveries.
- `js/app.js`: immediate initialization.

The architecture walkthrough is illustrative, not a live cluster connection. Metrics are static portfolio claims, not telemetry. Motion stops when a visitor leaves the overview or hides the tab; reduced-motion users receive the entire trace as text. Content and work-history details remain readable without JavaScript.

The terminal's `squeue`, `sinfo`, and `nvidia-smi` commands use dedicated, labeled example snapshots in `js/terminal.js`. They follow Slurm's default columns and NVIDIA's R550-style GPU/process layout. These fictional jobs and nodes are separate from portfolio claims. Slurm views support `-p`/`--partition`, `-h`/`--noheader`, and (for `squeue`) `-u`/`--user`; `--help` lists the supported subset. Wide output preserves spaces and scrolls horizontally, including with the keyboard when focused.

## Favicon

The generated mint `w` is used in the browser tab and header. See `assets/icons/README.md` for the generation prompt and source. `favicon.ico` includes 16, 32 and 48px variants; dedicated PNGs provide browser and Apple touch icons. The old SVG favicon was removed.

## Regression checklist

- Visit all seven routes at 320, 390, 768, 1024, 1440 and 1920px; check long text and horizontal overflow.
- Follow a stack evidence link; confirm the correct project or expanded role appears.
- Operate roles and stack layers with the keyboard; use browser back/forward.
- Open mobile “more”, navigate to a secondary page, and verify its active state.
- Open the shell with `t`; test `about`, `goto projects`, `echo`, command history, Tab completion and the filesystem hunt.
- Verify Tab/Shift+Tab remain inside dialogs, Escape closes them, and focus returns to the opener.
- Start/stop the trace; check reduced motion and background-tab cancellation.
- Disable JavaScript and check that content and the CV are accessible.
- Check local asset/download links and the browser console.

The `legacy/` directory preserves earlier portfolio versions and is not loaded by this site.
