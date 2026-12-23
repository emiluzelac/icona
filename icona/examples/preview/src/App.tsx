import {
  createElement,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  useEffect
} from "react";
import * as Icona from "@emiluzelac/icona";
import {
  CloseLinear,
  iconCategories,
  iconaOriginals,
  iconNames,
  iconStyles,
  MoonLinear,
  SunLinear
} from "@emiluzelac/icona";
import type { IconaIconProps, IconaStyle } from "@emiluzelac/icona";
import { Button, CloseButton } from "@/components/ui/button";
import { Dialog, DialogPanel, DialogTitle } from "@/components/ui/dialog";
import { Field, Label } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tab, TabGroup, TabList } from "@/components/ui/tabs";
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
      <div className="shrink-0 border-b border-border">
        <header className="px-4 pt-4 pb-2 sm:px-6 sm:pt-5 sm:pb-3">
          <div className="flex items-center justify-between">
            {/* Brand */}
            <div className="flex items-center gap-2.5">
              <IconaMark size={26} className="shrink-0" />
              <div className="flex items-baseline gap-2.5">
                <h1 className="text-lg leading-none font-semibold tracking-tight">
                  Icona
                </h1>
                <p className="text-sm leading-none text-muted-foreground">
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
            <Field className="min-w-0 space-y-0 sm:min-w-64 sm:flex-1">
              <Label className="sr-only">Search icons</Label>
              <Input
                autoFocus
                type="search"
                placeholder="Search icons, e.g. heart, gear, email…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>

            {/* Category, on screens without room for the sidebar */}
            <div className="sm:w-60 lg:hidden">
              <Select aria-label="Category" value={selection} onChange={(e) => setSelection(e.target.value)}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label} ({o.count.toLocaleString()})
                  </option>
                ))}
              </Select>
            </div>

            {/* Style tabs */}
            <TabGroup
              selectedIndex={styleIndex >= 0 ? styleIndex : 0}
              onChange={(i) => setStyle(STYLE_ORDER[i])}
              className="-mx-4 sm:mx-0"
            >
              <TabList className="no-scrollbar mx-4 gap-1 overflow-x-auto sm:mx-0">
                {STYLE_ORDER.map((s) => (
                  <Tab key={s} className="shrink-0">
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
          className="hidden w-60 shrink-0 overflow-y-auto border-r border-border px-3 py-4 lg:block"
        >
          <ul className="space-y-0.5">
            {options
              // While searching, only the categories with something in them.
              .filter((o) => !searching || o.count > 0 || o.id === ALL || o.id === selection)
              .map((o) => (
              <li key={o.id} className={o.id === ORIGINALS ? "mb-3 border-b border-border pb-3" : undefined}>
                <Button
                  variant={selection === o.id ? "primary" : "ghost"}
                  size="sm"
                  aria-current={selection === o.id ? "true" : undefined}
                  onClick={() => setSelection(o.id)}
                  className="w-full justify-start py-1.5 text-left font-medium"
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.id === ORIGINALS && <IconaMark size={14} className="shrink-0" />}
                  <span className="text-xs font-normal tabular-nums">{o.count.toLocaleString()}</span>
                </Button>
              </li>
            ))}
          </ul>
        </nav>

        {/* ── Icon grid ───────────────────────────────────────────────────── */}
        <main ref={scrollRef} className="min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {filtered.length === 0 ? (
            <div className="py-24 text-center text-sm text-muted-foreground">
              <p>
                No icons match &ldquo;{query}&rdquo;{selection !== ALL && ` in ${selectedLabel}`}.
              </p>
              {selection !== ALL && matches.length > 0 && (
                <Button variant="outline" size="sm" className="mt-4" onClick={() => setSelection(ALL)}>
                  Show {matches.length.toLocaleString()} in all icons
                </Button>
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
                <h2 className="mb-2 flex items-baseline gap-2 px-2 text-sm font-semibold">
                  {group.label}
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">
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
    <Button
      variant="ghost"
      onClick={() => onOpen(item.name)}
      title={item.original ? `${item.name} (Icona original)` : item.name}
      className="relative flex-col justify-start gap-3 rounded-xl px-1 py-4 font-normal text-foreground"
    >
      {/* The package's default size, so the grid shows what an app gets. */}
      <Icon size={24} />
      <span className="line-clamp-2 w-full text-center text-[11px] leading-4 text-muted-foreground">
        {displayName(item.base)}
      </span>
      {item.original && (
        <IconaMark size={12} title="Icona original" className="absolute top-2 right-2" />
      )}
    </Button>
  );
}

/* Theme toggle ------------------------------------------------------------- */

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onToggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    >
      {theme === "dark" ? <SunLinear size={20} /> : <MoonLinear size={20} />}
    </Button>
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
    <Dialog open={Boolean(name)} onClose={onClose}>
      <DialogPanel className="bg-popover p-6">
        {Icon && meta && name && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DialogTitle>{displayName(meta.base)}</DialogTitle>
                <p className="text-sm/6 text-muted-foreground">
                  {categoryOf.get(meta.base)?.label} &middot; {meta.style}
                </p>
                {originals.has(meta.base) && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                    <IconaMark size={12} />
                    Icona original
                  </p>
                )}
              </div>
              <CloseButton variant="ghost" size="icon" aria-label="Close" className="-mt-1 -mr-2 shrink-0">
                <CloseLinear size={18} />
              </CloseButton>
            </div>

            <div className="flex items-center justify-center rounded-xl bg-muted py-12">
              {createElement(Icon, { ref: svgRef, size: 96 })}
            </div>

            <pre className="rounded-lg bg-muted p-3 text-xs/5 break-words whitespace-pre-wrap">
              <code>{`import { ${name} } from "@emiluzelac/icona";`}</code>
            </pre>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleCopyImport}>
                {copied === "import" ? "Copied!" : "Copy import"}
              </Button>
              <Button size="sm" variant="outline" onClick={handleCopySvg}>
                {copied === "svg" ? "Copied!" : "Copy SVG"}
              </Button>
              <Button size="sm" variant="outline" onClick={handleDownload}>
                Download SVG
              </Button>
            </div>
          </>
        )}
      </DialogPanel>
    </Dialog>
  );
}
