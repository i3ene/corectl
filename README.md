![logo](/public/logo.svg)

# Corectl

Angular administration UI for the `Corefile` in Kubernetes ConfigMap
`kube-system/coredns`. UI components and theme use Spartan NG (local Helm
components under `libs/ui`). Every color is a CSS variable in `src/styles.css`
with light and dark values (Spartan tokens plus app tokens such as `--warning`,
`--live` and `--chart-*`); components use the matching Tailwind utilities
(e.g. `bg-warning`) or `var(--…)`, never fixed color values.
Metrics charts use a brighter palette in light mode, including the cache hit
ratio donut.

When adding a server block, press Space after an address or zone to turn it
into a removable chip. With the input empty, Backspace removes the last chip.
You can click Add without a trailing space after the last address.

## Development

```shell
npm ci
npm start
npm test -- --watch=false
npm run build
```

Set `CORECTL_KUBE_CONFIG` to choose how the server authenticates:

- `auto` (default): use the pod's service account when Kubernetes service environment variables
  are present; otherwise use the client's standard kubeconfig loading (`KUBECONFIG` or `~/.kube/config`).
- `kubeconfig`: force local kubeconfig loading. Set `KUBECONFIG` to select a file, or leave
  it unset to use `~/.kube/config`.
- `in-cluster`: require the Kubernetes service environment and use the mounted service account.
  The Helm chart uses this mode and does not mount a local kubeconfig.

For example, in PowerShell, set `$env:CORECTL_KUBE_CONFIG = 'kubeconfig'` and
`$env:KUBECONFIG = 'C:\path\to\kubeconfig'` before running `npm start`.

The application backend needs permission to get, update, and watch the ConfigMap, and to list
CoreDNS pods and access `pods/proxy` in `kube-system` for the live metrics overview. Routes render
on the client and fetch configuration at runtime; building does not contact Kubernetes.

## Kubernetes deployment

Push a stable release tag, such as `v0.1.0`, to trigger the **Publish to GitHub Container
Registry** workflow. It uses GitHub Actions' `GITHUB_TOKEN` to publish a `linux/amd64` image
at `ghcr.io/i3ene/corectl:0.1.0` and a matching Helm OCI chart at
`oci://ghcr.io/i3ene/charts/corectl` with version `0.1.0`. The packaged chart defaults to
that image and tag. The workflow does not deploy to Kubernetes.

With a clean working tree, run `npm version` with a stable version, or a bump such as
`patch`, `minor`, or `major`. npm updates `package.json` and `package-lock.json`,
commits the bump, and creates the matching local Git tag. Push the branch and tag
explicitly to publish:

```shell
npm version 0.1.0
git push
git push origin v0.1.0
```

```shell
helm upgrade --install corectl oci://ghcr.io/i3ene/charts/corectl --version 0.1.0 --namespace corectl --create-namespace
kubectl --namespace corectl port-forward svc/corectl 4000:4000
```

Configure the two GHCR packages' visibility separately. For private packages, authenticate
Helm to `ghcr.io` with a token that can read the chart and configure an image pull secret
for the cluster. If a package already exists, grant this repository write access to it in
the package's Actions settings before publishing.

To publish to a different registry or build for another node architecture, build and push
the image yourself and install from the local chart:

```shell
docker build -t registry.example.com/corectl:0.1.0 .
docker push registry.example.com/corectl:0.1.0
helm upgrade --install corectl ./charts/corectl --namespace corectl --create-namespace --set image.repository=registry.example.com/corectl --set-string image.tag=0.1.0
kubectl --namespace corectl port-forward svc/corectl 4000:4000
```

Open `http://localhost:4000`. The chart creates a single replica, a ClusterIP Service and a
service account with a Role and RoleBinding in `kube-system`; the Helm installer needs
permission to create those RBAC resources there. Save targets `kube-system/coredns`. Metrics
require the CoreDNS pods to expose their Prometheus endpoint through the Kubernetes API proxy.
The `/healthz` probes check the web process without calling the Kubernetes API.

Set these environment variables on the Corectl container, or use the corresponding Helm
values. Changes take effect when the Corectl pod restarts.

| Environment variable               | Helm value                      | Default | Controls                                                    |
| ---------------------------------- | ------------------------------- | ------: | ----------------------------------------------------------- |
| `CORECTL_METRICS_INTERVAL_SECONDS` | `metrics.updateIntervalSeconds` |      10 | CoreDNS sampling and browser refresh interval, in seconds   |
| `CORECTL_CHART_HISTORY_MINUTES`    | `metrics.chartHistoryMinutes`   |      15 | Maximum age of samples shown in charts, in minutes          |
| `CORECTL_EVENT_RETENTION_HOURS`    | `metrics.eventRetentionHours`   |   Unset | Maximum event age, in hours                                 |
| `CORECTL_EVENT_RETENTION_COUNT`    | `metrics.eventRetentionCount`   |   Unset | Maximum number of events kept                               |

For example, pass `--set metrics.updateIntervalSeconds=30,metrics.chartHistoryMinutes=60`
to `helm upgrade`. Durations must be positive and can be fractional. The update
interval must be at least one second and the chart window must be at least as long as that
interval. Invalid durations log a warning and use their defaults; if the resulting chart
window is shorter than the interval, Corectl reports a configuration error at startup.
Longer chart windows or shorter intervals increase memory use and metrics response sizes.

Event age and count limits are independent. Leave either environment variable unset or blank
(or set its Helm value to `null`) to disable that limit. When both limits are set, expired events
are discarded and only the newest events up to the count are kept. The count must be a positive
integer. Invalid event limits log a warning and fall back to 24 hours or 1,000 events,
respectively. To keep the previous limits, use
`--set metrics.eventRetentionHours=24,metrics.eventRetentionCount=1000`.
Without either limit, the in-memory event log and metrics responses can grow until the backend restarts.

Open **Runtime configuration** at the bottom of the Metrics page to see the effective
sampling interval, chart history window, and event retention limits.

Corectl has no built-in user authentication. Keep the service private; if you expose it,
require authentication and authorization on a trusted reverse proxy for both the UI and
`/api`, and add the proxy's public hostname to the chart's `allowedHosts`. Configure the
proxy to support unbuffered Server-Sent Events. For a private registry, set `imagePullSecrets`
to reference a pull secret in the release namespace.

## Project layout

The Angular client in `src/app` is organized as follows; every component has separate
`.ts`, `.html` and `.css` files:

- `pages/`: routed pages (`dashboard`, `block`, `plugin`, `metrics`), named `*-page`.
- `components/`: reusable components, grouped into `common` (breadcrumb, view toggle),
  `layout` (header, display settings), `corefile` (block and plugin lists, forms, editors,
  save/reload) and `metrics` (charts, pod table).
- `services/`: injectable state and API access; `guards/`: route guards;
  `directives/`: shared attribute directives (e.g. `StaggerEnter` for entrance animations).
- `utils/`: pure helper functions such as metrics series and Corefile entry mapping.

Use `@corectl/<path from src>` for TypeScript imports across Corectl directories,
for example `@corectl/app/services/corefile.service` or `@corectl/shared/coredns/document`.
Keep same-directory imports relative (`./...`) and use `@spartan-ng/helm/...` for Spartan UI.
The root manifest is available as `@corectl/package.json`.

## Editing

- The header stays at the top while scrolling, with a translucent blurred background
  where supported (and an opaque fallback).
- The dashboard lists server blocks and reusable snippets together in Corefile
  order, with top-level imports shown separately.
- Above the editor list, the dashboard shows a collapsible **DNS traffic** section with response
  rates by response code and a cache-hit ratio, read directly from each CoreDNS pod's metrics endpoint (no
  external Prometheus server). Whether it is collapsed is remembered in the browser. **All
  metrics** (or **Metrics** in the header navigation) opens a dedicated page with queries by record type, average
  response time, cache hit ratio over time, cached records, and per-pod figures,
  including a passively observed Corefile reload state per pod and for the latest
  Corefile overall. Charts whose
  series add up can be switched between a line chart and a stacked bar chart; the choice is
  remembered per chart. The queries-by-record-type chart defaults to stacked bars until you
  choose a view. Hover a point in time, or focus a chart and use the arrow keys, to see its
  timestamp and values. The backend samples even with no clients connected and retains a
  shared rolling history in memory. New clients and page refreshes immediately
  receive the available history; restarting the backend clears it. Cache counters on the donut
  are cumulative since each pod started. Corectl reads the Prometheus port from the Corefile,
  including local snippet imports, and scrapes `/metrics` on each pod through the Kubernetes
  API proxy. The listener must be reachable on the pod IP (for example, `prometheus :9153`).
  If the port cannot be resolved from the Corefile (for example, because of a file import or
  environment variable), Corectl tries `9153`. If no `prometheus` directive is configured,
  the Metrics link is disabled. Use the plus button beside it to add `prometheus :9153`
  to a server block in the draft, then review and save the Corefile manually.
  When CoreDNS refuses the metrics connection after a port is first detected or changed,
  Corectl shows **Pending Prometheus setup** for up to three minutes while retrying. Persistent
  refusals surface as a warning with the port and a listener/reload hint.
  The backend keeps an event log of Corefile saves made with Corectl (from any browser),
  Corefile changes made without Corectl (for example with kubectl, Helm or another controller),
  and observed reload attempts or failure-counter increases. Events within the metrics history
  are marked on chart timelines. Each kind has its own color and icon (save, external change,
  reload attempt, reload failure) above the chart; hover an icon for details. When several
  events fall on one sample, the most important kind is shown. The **Events** card lists all
  retained events grouped by day; each day separator sits on the older side of its events.
  Each page reads oldest first (newest at the bottom, scrolled into view). Use the sort
  icon to switch to newest first; the first page always holds the newest events. There is a
  time-range filter (presets or a custom day range picker with start and end times), an
  event-type filter and pagination. Hovering or focusing an event
  highlights its time in every chart. The optional event age and count limits govern
  which events are kept. **Delete all events** clears the shared event log after confirmation,
  including events hidden by filters, without changing metrics samples or the Corefile.
  Restarting the backend also clears the event log.
- Reload states are derived only from observations; Corectl never probes, restarts or
  reconfigures CoreDNS. The backend reads the coredns ConfigMap on every sample and treats a
  changed Corefile as a new revision, regardless of which tool changed it. Each pod's
  coredns_reload_version_info hash and coredns_reload_failed_total counter from the sample
  before the change form its baseline: **Pending** means the pod still reports the old hash,
  **Reload observed** means it reports a new hash and the failure counter did not increase, and
  **Reload failed** means the counter increased. Pods without a baseline (new or restarted) are
  compared with the hash reported by already reloaded pods. Before the first observed change,
  or without a failure counter, the state is **Unknown**; pods without the
  eload metrics show
  **No metrics**. CoreDNS hashes its parsed server blocks rather than the Corefile text, so the
  expected hash cannot be calculated in advance, and it publishes the new hash even when a reload
  fails. "Reload observed" is therefore a strong indication, not proof, that the pod runs the
  latest Corefile. A failure can be missed if a pod restarts between two samples.
  If a refresh fails, an amber warning and a toast explain that cached charts may be out
  of date; polling retries automatically without repeating the toast for the same error.
- Notifications match the metrics warning banner's theme-aware colors, border and typography,
  using amber for warnings, red for errors, green for success and blue for information.
  Toasts use a soft tint over a blurred backdrop, with an opaque fallback when blur is unavailable.
  Technical details appear separately below the description. Timed notices have a remaining-time
  bar; the countdown
  pauses on hover, keyboard focus or a hidden tab. Persistent notices have no timer.
  New notifications should use `notify` from `src/app/utils/notify.ts` to share this behavior.
- Open a server block or snippet to see a separate card for every plugin
  occurrence, including repeated and unregistered external plugins.
  Snippet pages also list the server blocks and snippets that directly import them.
  In the Form and Raw import editors, choose a local snippet from the autocomplete
  or type a file path or glob directly.
- Initial loads show spartan skeletons matching the selected card/table layout, plugin
  settings or metrics charts. Placeholders disappear on success or failure; background
  refreshes keep existing content visible. Skeleton animations respect reduced motion.
- Breadcrumb dropdowns switch between server blocks and snippets (in separate groups),
  or between plugin occurrences in the currently selected block or snippet.
- To add a plugin, select it from the scrollable **Add plugin** dropdown or choose **Custom plugin…**
  to enter the name of an unregistered plugin.
- Every plugin card has a **Form** tab generated from the plugin's typed
  interface (`src/shared/coredns/plugins/I*.ts`): text, number, select, switch,
  list, nested group, repeated group, and variant controls. A **Raw** tab
  edits CoreDNS-syntax arguments and the options block for anything else.
  Edits carry over when switching tabs, and a preview shows the resulting
  declaration. Raw opens by default (with a reason) when the form cannot
  reproduce a declaration exactly, for example because of comments or syntax
  the typed parser does not model.
- Plugin cards start collapsed and show their arguments; click a card title to
  expand it, or use **Expand all** / **Collapse all**. Collapsed cards keep
  unapplied edits and mark them with a badge.
- The server block and snippet list and the plugin list can each be shown as cards
  or as a table. Switch with the layout toggle above the list. The choice is
  remembered per list in the browser. The plugin table shows each plugin's
  arguments; its pencil button opens the plugin on its own page
  (`/corefile/blocks/<block>/plugins/<plugin>`, or `/corefile/snippets/...`).
  Switching the plugin layout is disabled while a card has unapplied edits.
- On a server block, snippet or plugin page, a breadcrumb (**Corefile** → _Server
  block_ / _Snippet_ → _Plugin_, each labelled with its kind) links back to the parent
  pages, next to a back button that goes up one level. The Corefile and metrics pages
  have no breadcrumb; the header navigation switches between them.
- Drag the grip handle or use the arrow buttons to reorder server blocks and
  snippets on the first page, or plugins within a block or snippet. Leading and
  trailing comments move with their directive; top-level imports stay in place.
  A snippet definition must remain above its imports. Reordering is disabled
  while a card has unapplied edits.
- **Edit addresses** (the pencil icon next to the heading) on a server block page changes its addresses/zones (for
  example `.`, `example.org`, `.:5353`, `tls://example.org:853`). Each entry
  must be a single token without whitespace or commas, and duplicates are
  rejected. The block body and comments are kept.
- Add a server block on the first page by entering its addresses/zones
  (space-separated); it is appended at the end without plugins and opens for
  configuration. Addresses another block already serves are rejected (`.` and
  `dns://.:53` count as the same). The trash action removes a server block or
  snippet and its attached comments from the draft after confirmation. Remove
  local imports of a snippet before removing its definition.
- **Apply to draft** applies a card's local edits. **Save to Kubernetes** (the
  save icon in the header) is the only action that writes to the cluster. It
  first opens a confirmation dialog with a line diff of the changes since the
  last load or save. A successful save shows a confirmation toast; no reload
  is needed because the API returns the saved Corefile.
  Before saving, Corectl warns about unresolved local snippet imports, snippet
  order or cycles, and empty required typed fields. These checks are advisory;
  CoreDNS remains responsible for validating plugin semantics.
  Unapplied card edits block saving and navigation; applied drafts survive
  navigation within the app.
- The header's **Reload / Revert** button is disabled when the editor is in
  sync and while loading or saving. It shows a reload icon when a newer
  Kubernetes revision is waiting, when live sync is offline and there are no
  local edits, or when the Corefile still needs to load. With unsaved changes
  or unapplied edits and no known newer revision, it shows a revert icon.
  Both actions ask for confirmation before reloading or discarding edits.
  A ConfigMap `resourceVersion` protects against concurrent writers; conflicts
  keep the local draft intact. Non-overlapping edits can be merged, while
  overlapping edits require an explicit choice for each conflict.
- Live sync: the server watches the ConfigMap and pushes every change to all
  open clients via Server-Sent Events (`GET /api/corefile/events`). Clients
  without local changes reload automatically. Clients with saved-draft or
  unapplied card edits see a pulsing dot on the Reload button and a toast
  instead; the toast's **Reload** action opens the same confirmation dialog.
  Saving is blocked until they open Reload and decide: **Load changed Corefile**
  discards the local changes, **Keep my changes** keeps them and bases them on
  the new revision, so the next save overwrites the change made in Kubernetes.
  The header shows **Live** while the stream is connected.
- The **Display settings** menu (gear icon) in the header has a theme item
  (sun for light, moon for dark) that switches the theme on click. The theme follows the operating
  system until you pick one; the choice is stored in the browser
  (`localStorage`).
  Copy your changes before reloading after a conflict.
- **About** in the header menu shows the running app version and links to the
  project on GitHub.
- The same menu's **Page animations** option shows a zap icon when on and a
  crossed-out zap when off. It controls page transitions, staggered Metrics
  card entrances and chart motion. The choice is saved in the
  browser. These effects are skipped when the operating system requests reduced
  motion; page transitions also require browser support for View Transitions.
  On the Metrics page, each chart and the Pods table replace their skeleton
  when scrolled into view. Their entrance animations start at that point;
  cards appearing together are staggered top to bottom.
  When chart data first appears or you switch chart types, lines draw from left
  to right and stacked bars grow from the baseline, staggered from left to right.
  On live refreshes, new line segments draw in as existing points slide into
  their new positions. New bars rise after existing bars finish sliding.
  The cache donut sweeps to its current ratio and animates ratio changes between
  samples.
  Opening another page scrolls to the top, and browser Back and Forward
  restore the previous scroll position.

Unedited source, comments, unknown options, quoted values, placeholders,
snippets, and import statements are retained. Creating a snippet adds a named
`(snippet)` block. To reference it, add an `import` plugin and enter its name
without parentheses. Snippets remain definitions; the app does not inline them.
File/glob imports are displayed and preserved, not opened or expanded. Blocks
and snippets in imported files are therefore not editable here.

The parser checks Corefile structure, **not** every plugin's semantics or
availability. CoreDNS validates those when loading. Saving the ConfigMap does
not restart CoreDNS or prove that it accepted the configuration; enable CoreDNS
`reload` or arrange a rollout and monitor CoreDNS logs.

The API has no built-in authentication or authorization. Run it behind your
deployment's authenticated access controls, not on a public unauthenticated
endpoint.

## External plugin extensions

External CoreDNS plugins must already be compiled into the deployed CoreDNS
binary. Corectl neither downloads Go code nor installs plugins in CoreDNS.
See the [CoreDNS external plugin catalog](https://coredns.io/explugins/).

Corectl UI extensions are trusted **build-time TypeScript modules**:

1. Add `src/plugins/<plugin-name>/index.ts`, exporting a `PluginDefinition`.
2. Register it in `externalPlugins` in `src/plugins/index.ts`.
3. Rebuild and deploy Corectl.

The included `fanout` folder is a complete example. A typed extension supplies
the config interface, a parser class (static `parse(declaration)` returning an
instance whose `config` follows the interface, plus `toString()` to serialize
it), and a `Schema<T>` describing the form. `definePlugin` checks at compile
time that the parser and schema describe the same interface, including that
required text fields are marked `required` and optional lists, groups, and
variants are marked `optional`:

```typescript
import { Schema } from '@corectl/shared/coredns/schema';
import {
  formatDeclaration,
  line,
  parseRawDeclaration,
  splitArgs,
} from '@corectl/server/k8s/coredns/plugins/util';
import { definePlugin } from '@corectl/plugins/plugin-definition';

export interface ICustom {
  zone?: string;
  upstreams: string[];
  timeout?: string;
  verbose: boolean;
}

export class CustomPlugin {
  readonly name = 'custom';
  config: ICustom = { zone: undefined, upstreams: [], timeout: undefined, verbose: false };

  toString(): string {
    const c = this.config;
    const lines = [c.timeout ? line('timeout', c.timeout) : '', c.verbose ? 'verbose' : ''];
    return formatDeclaration(this.name, [c.zone ?? '', ...c.upstreams], lines.filter(Boolean));
  }

  static parse(declaration: string): CustomPlugin {
    const plugin = new CustomPlugin();
    const { args, lines } = parseRawDeclaration(declaration, plugin.name);
    [plugin.config.zone, ...plugin.config.upstreams] = args;
    for (const { directive, rest } of lines) {
      if (directive === 'timeout') plugin.config.timeout = splitArgs(rest)[0];
      if (directive === 'verbose') plugin.config.verbose = true;
    }
    return plugin;
  }
}

const customSchema: Schema<ICustom> = {
  zone: { kind: 'text', label: 'Zone', placeholder: '.' },
  upstreams: { kind: 'list', label: 'Upstreams' },
  timeout: { kind: 'text', label: 'Timeout', placeholder: '5s' },
  verbose: { kind: 'flag', label: 'Verbose logging' },
};

export const custom = definePlugin({
  name: 'custom',
  title: 'Custom resolver',
  docs: 'https://coredns.io/explugins/',
  plugin: CustomPlugin,
  schema: customSchema,
});
```

Field kinds follow the property type: `flag` (boolean), `text` or `select`
(string), `list` (string array, optionally with `choices`), `group` (object),
`groupList` (object array), and `variant` (union discriminated by `type`).
Keep unmodelled option lines in a `string[]` property so they are preserved.
Plugins without a definition, or whose declaration the parser cannot
reproduce exactly, use the Raw editor. Duplicate or invalid registration names
fail explicitly.

For custom UI, set `editor` to an Angular component implementing
`PluginEditorComponent`; it replaces the generated form. Declare required
signal inputs:

```typescript
readonly value = input.required<PluginEditorValue>();
readonly update = input.required<(value: PluginEditorValue) => void>();
```

Render controls from `value()` and call `update()(nextValue)` to modify the local
draft. `PluginEditorValue` contains raw CoreDNS `arguments` and `body` (`null`
means no options block). The host supplies Apply, Reset, validation and saving.
Use Spartan NG components and honor a disabled ancestor fieldset during saving.
Do not perform cluster writes in custom editors. Only install extensions you
trust: these components execute with the application's privileges; they are not
sandboxed or dynamically loaded from a Corefile.

## API

- `GET /api/corefile`: returns `source`, `resourceVersion`, parsed `serverBlocks`,
  `snippets`, and top-level `imports`.
- `PUT /api/corefile`: accepts `{ source, resourceVersion }`; returns the saved
  source and new version. Structural errors return 400, stale writes 409, and
  Kubernetes failures an explicit error. Other ConfigMap keys and metadata are
  preserved.
