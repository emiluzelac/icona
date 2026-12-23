import {
  Button,
  Dialog,
  DialogPanel,
  DialogTitle,
  Field,
  Input,
  Label,
  Tab,
  TabGroup,
  TabList
} from "@headlessui/react";
import {
  createElement,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  useEffect,
  type ReactNode
} from "react";
import * as Icona from "@emiluzelac/icona";
import {
  iconCategories,
  iconaOriginals,
  iconNames,
  iconStyles
} from "@emiluzelac/icona";
import type { IconaIconProps, IconaStyle } from "@emiluzelac/icona";
import { IconaMark } from "./IconaMark";
import keywords from "../../../../svg/keywords.json";

type IconComponent = (props: IconaIconProps) => JSX.Element;
const iconMap = Icona as unknown as Record<string, IconComponent>;

const STYLE_SUFFIXES = [...iconStyles].sort((a, b) => b.length - a.length);
const STYLE_ORDER: IconaStyle[] = [
  "Linear",
  "Bold",
  "Outline",
  "Broken",
  "LineDuotone",
  "BoldDuotone"
];

function splitName(name: string): { base: string; style: IconaStyle } {
  for (const s of STYLE_SUFFIXES) {
    if (name.endsWith(s)) {
      return { base: name.slice(0, -s.length), style: s as IconaStyle };
    }
  }
  return { base: name, style: "Linear" };
}

function searchTokens(base: string): string {
  return base
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase();
}

/** Split CamelCase into space-separated words for display (e.g. "ArrowUp" → "Arrow Up"). */
function displayName(base: string): string {
  return base
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .trim();
}

const categoryOf = new Map(iconCategories.flatMap((c) => c.icons.map((base) => [base, c] as const)));
const originals = new Set(iconaOriginals);

/** "alt-arrow-down" → "AltArrowDown", as the package names it. */
function componentBase(file: string): string {
  const name = file.split(/[^a-zA-Z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  return /^\d/.test(name) ? `Icon${name}` : name;
}

/** Everyday words for each icon ("gear" → Settings), from svg/keywords.json. */
const wordsOf = new Map<string, string[]>();
{
  const { $comment: _, ...words } = keywords as Record<string, string | string[]>;
  const bases = iconCategories.flatMap((c) => c.icons);
  for (const [word, files] of Object.entries(words)) {
    for (const file of files as string[]) {
      const base = componentBase(file);
      const hits = file.endsWith("*") ? bases.filter((b) => b.startsWith(base)) : [base];
      for (const hit of hits) wordsOf.set(hit, [...(wordsOf.get(hit) ?? []), ...word.split("-"), word]);
    }
  }
}

/** What the category list can select besides a category's id. */
const ALL = "all";
const ORIGINALS = "originals";

const indexed = iconNames.map((name) => {
  const { base, style } = splitName(name);
  const category = categoryOf.get(base);
  return {
    name,
    base,
    style,
    category: category?.id ?? "",
    original: originals.has(base),
    haystack: `${name.toLowerCase()} ${searchTokens(base)}`,
    nameWords: searchTokens(base).replace(/([a-z])(\d)/g, "$1 $2").split(" "),
    keywords: wordsOf.get(base) ?? [],
    categoryWords: category?.label.toLowerCase().split(/[^a-z]+/).filter(Boolean) ?? []
  };
});

type Item = (typeof indexed)[number];

/** How well one typed word fits an icon: lower is better, null is no match. */
function rank(item: Item, token: string): number | null {
  if (item.nameWords.includes(token)) return 0;
  if (item.keywords.includes(token)) return 1;
  if (item.nameWords.some((w) => w.startsWith(token))) return 2;
  if (item.haystack.includes(token)) return 3;
  if (item.keywords.some((w) => w.startsWith(token))) return 4;
  if (item.categoryWords.some((w) => w.startsWith(token))) return 5;
  return null;
}

function inSelection(item: Item, selection: string): boolean {
  if (selection === ALL) return true;
  if (selection === ORIGINALS) return item.original;
  return item.category === selection;
}

/* Theme -------------------------------------------------------------------- */

type Theme = "light" | "dark";

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const attr = document.documentElement.getAttribute("data-theme");
    return attr === "light" || attr === "dark" ? attr : "light";
  });

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("icona-theme", next);
      return next;
    });
  };

  return { theme, toggleTheme };
}

/* App ---------------------------------------------------------------------- */

export function App() {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<IconaStyle>("Linear");
  const [active, setActive] = useState<string | null>(null);
  const deferred = useDeferredValue(query);
  const { theme, toggleTheme } = useTheme();

  const [selection, setSelection] = useState(ALL);
  const scrollRef = useRef<HTMLElement>(null);

  // Everything the search matches in this style, whatever the category, best first.
  const matches = useMemo(() => {
    const tokens = deferred.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = indexed.filter((it) => it.style === style);
    if (tokens.length === 0) return list;
    return list
      .map((it) => {
        const ranks = tokens.map((t) => rank(it, t));
        return { it, score: ranks.includes(null) ? null : ranks.reduce<number>((sum, r) => sum + (r ?? 0), 0) };
      })
      .filter((m): m is { it: Item; score: number } => m.score !== null)
      .sort((x, y) => x.score - y.score)
      .map((m) => m.it);
  }, [deferred, style]);

  const options = useMemo(
    () =>
      [
        { id: ALL, label: "All icons" },
        { id: ORIGINALS, label: "Icona originals" },
        ...iconCategories
      ].map(({ id, label }) => ({
        id,
        label,
        count: matches.filter((it) => inSelection(it, id)).length
      })),
    [matches]
  );

  const filtered = useMemo(
    () => matches.filter((it) => inSelection(it, selection)),
    [matches, selection]
  );
  const selectedLabel = options.find((o) => o.id === selection)?.label ?? "All icons";
  const searching = deferred.trim() !== "";

  // Browsing everything is grouped under headings; a search or a category is one list.
  const groups =
    selection === ALL && !searching
      ? iconCategories.map((c) => ({
          id: c.id,
          label: c.label,
          items: filtered.filter((it) => it.category === c.id)
        }))
      : [{ id: selection, label: searching ? (selection === ALL ? "Results" : `Results in ${selectedLabel}`) : selectedLabel, items: filtered }];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selection, deferred]);

  const styleIndex = STYLE_ORDER.indexOf(style);

  return (
    <div className="flex h-dvh flex-col">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-gray-200 dark:border-white/10 bg-white dark:bg-slate-900">
        <header className="px-4 pt-4 pb-2 sm:px-6 sm:pt-5 sm:pb-3">
          <div className="flex items-center justify-between">
            {/* Brand */}
            <div className="flex items-center gap-2.5">
              <IconaMark size={26} className="shrink-0" />
              <div className="flex items-baseline gap-2.5">
                <h1 className="text-lg leading-none font-semibold tracking-tight text-gray-900 dark:text-white">
                  Icona
                </h1>
                <p className="text-sm leading-none text-gray-500 dark:text-slate-400">
                  {iconNames.length.toLocaleString()} icons &middot; {STYLE_ORDER.length} styles
                </p>
              </div>
            </div>

            {/* Theme toggle */}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
        </header>

        <div className="px-4 pb-3 sm:px-6 sm:pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            {/* Search */}
            <Field className="min-w-0 sm:min-w-64 sm:flex-1">
              <Label className="sr-only">Search icons</Label>
              <Input
                autoFocus
                type="search"
                placeholder="Search icons, e.g. heart, gear, email…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="block w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-white/5 px-3 py-1.5 text-sm/6 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/40 focus:not-data-focus:outline-none data-focus:outline-2 data-focus:-outline-offset-2 data-focus:outline-blue-500/40 dark:data-focus:outline-white/25"
              />
            </Field>

            {/* Category, on screens without room for the sidebar */}
            <select
              aria-label="Category"
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
              className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-slate-800 px-3 py-2 text-sm/6 text-gray-900 dark:text-white sm:w-56 lg:hidden"
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} ({o.count.toLocaleString()})
                </option>
              ))}
            </select>

            {/* Style tabs */}
            <TabGroup
              selectedIndex={styleIndex >= 0 ? styleIndex : 0}
              onChange={(i) => setStyle(STYLE_ORDER[i])}
              className="-mx-4 sm:mx-0"
            >
              <TabList className="no-scrollbar flex gap-1 overflow-x-auto px-4 pb-1 sm:overflow-visible sm:px-0 sm:pb-0">
                {STYLE_ORDER.map((s) => (
                  <Tab
                    key={s}
                    className="shrink-0 cursor-pointer rounded-full px-3 py-1 text-sm/6 font-medium text-gray-600 dark:text-slate-300 focus:not-data-focus:outline-none data-focus:outline data-focus:outline-gray-400 dark:data-focus:outline-white/40 data-hover:bg-gray-100 dark:data-hover:bg-white/5 data-selected:bg-gray-900 data-selected:text-white dark:data-selected:bg-white/15 dark:data-selected:text-white data-selected:data-hover:bg-gray-700 dark:data-selected:data-hover:bg-white/20"
                  >
                    {s}
                  </Tab>
                ))}
              </TabList>
            </TabGroup>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* ── Categories ──────────────────────────────────────────────────── */}
        <nav
          aria-label="Categories"
          className="hidden w-60 shrink-0 overflow-y-auto border-r border-gray-200 dark:border-white/10 px-3 py-4 lg:block"
        >
          <ul className="space-y-0.5">
            {options
              // While searching, only the categories with something in them.
              .filter((o) => !searching || o.count > 0 || o.id === ALL || o.id === selection)
              .map((o) => (
              <li key={o.id} className={o.id === ORIGINALS ? "mb-3 border-b border-gray-200 pb-3 dark:border-white/10" : undefined}>
                <button
                  type="button"
                  aria-current={selection === o.id ? "true" : undefined}
                  onClick={() => setSelection(o.id)}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-blue-500/60 ${
                    selection === o.id
                      ? "bg-gray-900 font-medium text-white dark:bg-white/15"
                      : `hover:bg-gray-100 dark:hover:bg-white/5 ${
                          o.count === 0 ? "text-gray-400 dark:text-slate-500" : "text-gray-700 dark:text-slate-300"
                        }`
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.id === ORIGINALS && <IconaMark size={14} className="shrink-0" />}
                  <span className="text-xs tabular-nums opacity-70">{o.count.toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* ── Icon grid ───────────────────────────────────────────────────── */}
        <main ref={scrollRef} className="min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {filtered.length === 0 ? (
            <div className="py-24 text-center text-sm text-gray-500 dark:text-slate-400">
              <p>
                No icons match &ldquo;{query}&rdquo;{selection !== ALL && ` in ${selectedLabel}`}.
              </p>
              {selection !== ALL && matches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelection(ALL)}
                  className="mt-3 cursor-pointer font-medium text-gray-900 underline underline-offset-4 dark:text-white"
                >
                  Show {matches.length.toLocaleString()} in all icons
                </button>
              )}
            </div>
          ) : (
            groups.map((group, i) => (
              <section
                key={group.id}
                aria-label={group.label}
                // The first groups are on screen at load; the rest render as they come near.
                className={`mb-8 ${i > 2 ? "[contain-intrinsic-size:auto_none_auto_400px] [content-visibility:auto]" : ""}`}
              >
                <h2 className="mb-2 flex items-baseline gap-2 px-2 text-sm font-semibold text-gray-900 dark:text-white">
                  {group.label}
                  <span className="text-xs font-normal tabular-nums text-gray-500 dark:text-slate-400">
                    {group.items.length.toLocaleString()}
                  </span>
                </h2>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))" }}
                >
                  {group.items.map((item) => (
                    <IconTile key={item.name} item={item} onOpen={setActive} />
                  ))}
                </div>
              </section>
            ))
          )}
        </main>
      </div>

      <IconDialog name={active} onClose={() => setActive(null)} />
    </div>
  );
}

/* Icon tile ---------------------------------------------------------------- */

function IconTile({ item, onOpen }: { item: Item; onOpen: (name: string) => void }) {
  const Icon = iconMap[item.name];
  if (!Icon) return null;
  return (
    <button
      type="button"
      onClick={() => onOpen(item.name)}
      title={item.original ? `${item.name} (Icona original)` : item.name}
      className="group relative flex cursor-pointer flex-col items-center justify-start gap-3 rounded-xl px-1 py-4 text-gray-700 dark:text-white/80 transition-colors duration-150 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white focus:not-data-focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:focus-visible:ring-white/25"
    >
      {/* The package's default size, so the grid shows what an app gets. */}
      <Icon size={24} />
      <span className="line-clamp-2 w-full text-center text-[11px] leading-4 text-gray-500 dark:text-slate-400">
        {displayName(item.base)}
      </span>
      {item.original && (
        <IconaMark size={12} title="Icona original" className="absolute top-2 right-2" />
      )}
    </button>
  );
}

/* Theme toggle ------------------------------------------------------------- */

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-gray-500 dark:text-slate-400 transition-colors hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white focus:not-data-focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:focus-visible:ring-white/25"
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

/* Icon detail dialog ------------------------------------------------------- */

function IconDialog({ name, onClose }: { name: string | null; onClose: () => void }) {
  const Icon = name ? iconMap[name] : null;
  const meta = name ? splitName(name) : null;
  const svgRef = useRef<SVGSVGElement>(null);
  const [copied, setCopied] = useState<"svg" | "import" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  const getSvgString = (): string | null => {
    if (!svgRef.current) return null;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.removeAttribute("data-icona");
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(clone);
  };

  const handleCopySvg = async () => {
    const svg = getSvgString();
    if (!svg) return;
    await navigator.clipboard.writeText(svg);
    setCopied("svg");
  };

  const handleCopyImport = async () => {
    if (!name) return;
    await navigator.clipboard.writeText(`import { ${name} } from "@emiluzelac/icona";`);
    setCopied("import");
  };

  const handleDownload = () => {
    const svg = getSvgString();
    if (!svg || !name) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={Boolean(name)}
      as="div"
      className="relative z-30 focus:outline-none"
      onClose={onClose}
    >
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/20 dark:bg-black/50" aria-hidden="true" />

      {/* Panel container */}
      <div className="fixed inset-0 z-10 flex items-center justify-center overflow-y-auto p-4">
        <DialogPanel
          transition
          className="w-full max-w-md rounded-xl bg-white dark:bg-slate-800 p-5 text-gray-900 dark:text-slate-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 duration-300 ease-out data-closed:scale-95 data-closed:opacity-0 sm:p-6"
        >
          {Icon && meta && name && (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <DialogTitle
                    as="h3"
                    className="font-mono text-base/7 font-medium text-gray-900 dark:text-white"
                  >
                    {meta.base}
                  </DialogTitle>
                  <p className="text-sm/6 text-gray-500 dark:text-slate-400">
                    {categoryOf.get(meta.base)?.label} &middot; {meta.style}
                  </p>
                  {originals.has(meta.base) && (
                    <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-white/10 dark:text-slate-200">
                      <IconaMark size={12} />
                      Icona original
                    </p>
                  )}
                </div>
                <CloseButton onClick={onClose} />
              </div>

              <div className="mt-4 flex items-center justify-center rounded-xl bg-gray-50 dark:bg-slate-700 py-12 text-gray-900 dark:text-white">
                {createElement(Icon, { ref: svgRef, size: 96 })}
              </div>

              <pre className="mt-4 overflow-x-auto rounded-lg bg-gray-100 dark:bg-slate-700/60 p-3 text-xs/5 text-gray-800 dark:text-slate-200">
                <code>{`import { ${name} } from "@emiluzelac/icona";`}</code>
              </pre>

              <div className="mt-4 flex flex-wrap gap-2">
                <DialogButton onClick={handleCopySvg}>
                  {copied === "svg" ? "Copied!" : "Copy SVG"}
                </DialogButton>
                <DialogButton onClick={handleCopyImport}>
                  {copied === "import" ? "Copied!" : "Copy import"}
                </DialogButton>
                <DialogButton onClick={handleDownload}>Download SVG</DialogButton>
              </div>
            </>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function DialogButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-gray-900 dark:bg-slate-600 px-3 py-1.5 text-sm/6 font-semibold text-white shadow-inner shadow-white/10 dark:shadow-black/20 focus:not-data-focus:outline-none data-focus:outline data-focus:outline-gray-900 dark:data-focus:outline-slate-400 data-hover:bg-gray-700 dark:data-hover:bg-slate-500 data-open:bg-gray-900"
    >
      {children}
    </Button>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      onClick={onClick}
      aria-label="Close"
      className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-gray-400 dark:text-slate-400 focus:not-data-focus:outline-none data-focus:outline data-focus:outline-gray-500 dark:data-focus:outline-slate-400 data-hover:bg-gray-100 dark:data-hover:bg-slate-700 data-hover:text-gray-700 dark:data-hover:text-white"
    >
      <svg
        viewBox="0 0 24 24"
        width={16}
        height={16}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    </Button>
  );
}

