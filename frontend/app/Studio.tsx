"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { UNIVERSE_PRESETS, PREVIOUS_UNIVERSE_PRESETS } from "./universe-presets";
import { CUSTOM, initialGroups, activeRules, toggleGroup, deleteRule, saveCustom, upgradeCatalog, type Groups } from "./glossary-groups";
import type { CSSProperties } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Copy,
  Cpu,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  Languages,
  Loader2,
  Lock,
  Menu,
  Pencil,
  Play,
  Pause,
  Square,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { bilingualSrt } from "./bilingual";
import CommunityForm from "../components/CommunityForm";
import FairUse from "../components/FairUse";

import StudioSidebar from "../components/StudioSidebar";
import SiteFooter from "../components/SiteFooter";
import StudioPulse, { type PulsePoint } from "../components/StudioPulse";
import { useRouter } from "next/navigation";
import SubtitleLibrary from "../components/SubtitleLibrary";
import LibrarySearchResults from "../components/LibrarySearchResults";
import LibraryMatchBanner, { type LibraryMatch } from "../components/LibraryMatchBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FrioSelect } from "@/components/ui/frio-dropdown";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const API = (process.env.NEXT_PUBLIC_SUBNEXA_API_URL || (process.env.NODE_ENV === "production" ? "/subnexa-api" : "http://localhost:8000")).replace(/\/$/, "");

const STYLES = [
  { value: "natural", title: "Natural", desc: "Everyday Sinhala that reads smoothly" },
  { value: "casual", title: "Casual", desc: "Spoken Sinhala, as people really talk" },
  { value: "formal", title: "Formal", desc: "Written Sinhala for documentaries and news" },
];

type Activity = { id: number; label: string; detail: string; tone: "info" | "success" | "warn" };
type ExportFormat = "srt" | "ass";
type ReadyDownload = { content: string; originalContent: string; filename: string; format: ExportFormat; creditAdded: boolean; creditRequested: boolean };

type GlossaryMode = "never_translate" | "custom_translation";
type GlossaryRule = {
  source: string;
  target: string;
  mode: GlossaryMode;
  case_sensitive: boolean;
};

type GlossaryPreview = {
  source: string;
  masked: string;
  restored_example: string;
  replacements: { placeholder: string; restored: string }[];
  note: string;
};

const GLOSSARY_PRESETS: Record<string, GlossaryRule[]> = {
  ...UNIVERSE_PRESETS,
  "Anime": [
    { source: "Naruto", target: "නරුටෝ", mode: "custom_translation", case_sensitive: false },
    { source: "senpai", target: "", mode: "never_translate", case_sensitive: false },
    { source: "sensei", target: "", mode: "never_translate", case_sensitive: false },
  ],
  "Sri Lankan Places": [
    { source: "Colombo", target: "කොළඹ", mode: "custom_translation", case_sensitive: false },
    { source: "Kandy", target: "මහනුවර", mode: "custom_translation", case_sensitive: false },
    { source: "Galle", target: "ගාල්ල", mode: "custom_translation", case_sensitive: false },
  ],
};

function validateGlossaryRules(value: unknown): GlossaryRule[] {
  if (!Array.isArray(value) || value.length > 200) throw new Error("Glossary must be a list of at most 200 rules.");
  const seen = new Set<string>();
  return value.map((item, i) => {
    if (!item || typeof item !== "object") throw new Error(`Rule ${i + 1} is invalid.`);
    const record = item as Record<string, unknown>;
    const source = typeof record.source === "string" ? record.source.trim() : "";
    const mode = record.mode;
    const target = typeof record.target === "string" ? record.target.trim() : "";
    const caseSensitive = record.case_sensitive ?? false;
    if (!source || source.length > 100 || source.includes("\n")) throw new Error(`Rule ${i + 1} needs a valid source term.`);
    if (mode !== "never_translate" && mode !== "custom_translation") throw new Error(`Rule ${i + 1} has an invalid mode.`);
    if (mode === "custom_translation" && !target) throw new Error(`Rule ${i + 1} needs a custom Sinhala term.`);
    if (target.length > 120 || target.includes("\n")) throw new Error(`Rule ${i + 1} has an invalid target.`);
    if (typeof caseSensitive !== "boolean") throw new Error(`Rule ${i + 1} has invalid case sensitivity.`);
    if (seen.has(source.toLowerCase())) throw new Error(`Duplicate glossary term: ${source}`);
    seen.add(source.toLowerCase());
    return { source, mode, target: mode === "never_translate" ? "" : target, case_sensitive: caseSensitive };
  });
}

function downloadGlossary(text: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { current += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(current); current = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(current); current = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else current += c;
  }
  if (quoted) throw new Error("CSV contains an unfinished quoted field.");
  row.push(current);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function StepLink({ href, index, label, state }: {
  href: string;
  index: number;
  label: string;
  state: "todo" | "current" | "done";
}) {
  return (
    <a
      href={href}
      className={cn(
        "group relative flex flex-1 items-center justify-center gap-2 px-2 py-4 text-[11px] font-semibold tracking-[0.01em] transition-colors sm:text-xs",
        state === "current" && "text-ink",
        state === "done" && "text-body hover:text-ink",
        state === "todo" && "text-content-tertiary hover:text-ink/70",
      )}
    >
      <span className={cn(
        "grid size-6 shrink-0 place-items-center rounded-[5px] border text-[10px] font-bold",
        state === "current" && "border-primary bg-primary text-primary-foreground",
        state === "done" && "border-success/40 bg-success/15 text-success",
        state === "todo" && "border-input text-content-tertiary",
      )}>
        {state === "done" ? <Check className="size-3.5" /> : index}
      </span>
      <span className="hidden sm:inline">{label}</span>
      <span className={cn(
        "absolute inset-x-0 bottom-0 h-0.5 bg-primary transition-opacity",
        state === "current" ? "opacity-100" : "opacity-0",
      )} />
    </a>
  );
}

export default function Studio({ initialSession }: { initialSession: { name?: string; email?: string } }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"source" | "translated" | "compare">("source");
  const [library, setLibrary] = useState(false);
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sourceText, setSourceText] = useState("");
  const [cueSearch, setCueSearch] = useState("");
  const [jumpNumber, setJumpNumber] = useState("");
  const [jumpTarget, setJumpTarget] = useState<number | null>(null);
  const [previewNotice, setPreviewNotice] = useState("");
  const [editingCue, setEditingCue] = useState<number | null>(null);
  const editDraft = useRef("");
  const [editError, setEditError] = useState("");
  const [editedIndices, setEditedIndices] = useState<number[]>([]);
  // English (source) editing before translation.
  const [sourceDirty, setSourceDirty] = useState(false);
  const [sourceUndo, setSourceUndo] = useState<string[]>([]);
  const [shiftSeconds, setShiftSeconds] = useState("");
  const [shiftFrom, setShiftFrom] = useState("");
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [backgroundDim, setBackgroundDim] = useState(78);
  const [readyCardVisible, setReadyCardVisible] = useState(true);
  const [startNotice, setStartNotice] = useState(false);
  const [glossarySearch, setGlossarySearch] = useState("");
  const [file, setFile] = useState<File | null>(null);
  // Library check: is a Sinhala subtitle for this film already in the library?
  const [libraryMatch, setLibraryMatch] = useState<LibraryMatch | null>(null);
  const [matchOverride, setMatchOverride] = useState(false);
  useEffect(() => {
    setLibraryMatch(null);
    setMatchOverride(false);
    if (!file) return;
    const controller = new AbortController();
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/library-match/check`, { method: "POST", body, credentials: "include", signal: controller.signal })
      .then(reply => (reply.ok ? reply.json() : null))
      .then(data => { if (!controller.signal.aborted && data?.match) setLibraryMatch(data.match as LibraryMatch); })
      .catch(() => { /* The check is optional; translation works without it. */ });
    return () => controller.abort();
  }, [file]);
  const [style, setStyle] = useState("natural");
  // SubNexa V4.7 MODEL SELECTOR: choose Cloudflare or Gemini per translation.
  const [modelChoice, setModelChoice] = useState<"subnexa_02" | "subnexa_pro" | "subnexa_11">("subnexa_02");
  const [modelAvailability, setModelAvailability] = useState<{ subnexa_02: boolean; subnexa_pro: boolean; subnexa_11: boolean } | null>(null);
  const [modelStatusError, setModelStatusError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/subnexa-models`, { credentials: "include", cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Model availability unavailable");
        return response.json();
      })
      .then(data => {
        if (cancelled) return;
        setModelAvailability({
          subnexa_02: data?.available?.subnexa_02 === true,
          subnexa_pro: data?.available?.subnexa_pro === true,
          subnexa_11: data?.available?.subnexa_11 === true,
        });
        setModelStatusError(false);
      })
      .catch(() => { if (!cancelled) setModelStatusError(true); });
    return () => { cancelled = true; };
  }, []);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("srt");
  const openingCredit = true; // Completed exports always include SubNexa credits.
  const [readyDownload, setReadyDownload] = useState<ReadyDownload | null>(null);
  const hasReadyDownload = readyDownload !== null;
  const [loading, setLoading] = useState(false);
  const [translating, setTranslating] = useState(false);
  // English SRT fetched from the library search: scroll to the model picker once it is loaded, then to the
  // Translate button once a model is chosen. The user still presses Translate themselves.
  const [chooseModel, setChooseModel] = useState<string | null>(null);
  const [awaitingModel, setAwaitingModel] = useState(false);
  // Library opens as its own page, except while a translation is running: leaving this
  // page would drop the live translation view, so the popup is used instead.
  const openLibrary = () => {
    if (translating) setLibrary(true);
    else router.push("/library");
  };
  const [interruption, setInterruption] = useState<"paused" | "stopped" | "failed" | null>(null);
  const [controlPending, setControlPending] = useState<"pause" | "stop" | null>(null);
  const [resumeRequested, setResumeRequested] = useState(false);
  const controlToken = useRef<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(0);
  const [translatedCount, setTranslatedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [quota, setQuota] = useState<{ available: boolean; remaining?: number | null; remaining_percent?: number | null; daily_limit?: number; requests_used?: number; reset_at?: string; projects?: number } | null>(null);
  useEffect(() => {
    if (modelChoice !== "subnexa_pro") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function refreshQuota() {
      try {
        const response = await fetch(`${API}/quota`, { credentials: "include", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Quota unavailable");
        const data = await response.json();
        if (!stopped) setQuota(data);
      } catch {
        if (!stopped) setQuota({ available: false });
      } finally {
        if (!stopped) timer = setTimeout(() => void refreshQuota(), 30000);
      }
    }
    void refreshQuota();
    return () => { stopped = true; controller.abort(); if (timer) clearTimeout(timer); };
  }, [modelChoice]);
  const [cfUsage, setCfUsage] = useState<{ available: boolean; used?: number; requests_used?: number; missing?: number; pending?: number; incomplete?: boolean; reset_at?: string; remaining?: number | null; remaining_percent?: number | null; daily_limit?: number } | null>(null);
  useEffect(() => {
    if (modelChoice !== "subnexa_02") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(`${API}/cloudflare-usage`, { credentials: "include", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Usage unavailable");
        const data = await response.json();
        if (!stopped) setCfUsage(data);
      } catch {
        if (!stopped) setCfUsage({ available: false });
      } finally {
        if (!stopped) timer = setTimeout(() => void refresh(), 30000);
      }
    }
    void refresh();
    return () => { stopped = true; controller.abort(); if (timer) clearTimeout(timer); };
  }, [modelChoice, translating]);
  const [geminiUsage, setGeminiUsage] = useState<{ available: boolean; used?: number; remaining?: number | null; missing?: number; incomplete?: boolean; pending?: number } | null>(null);
  const etaSample = useRef<{ started: number; baseline: number; last: number; updates: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [progressHistory, setProgressHistory] = useState<PulsePoint[]>([]);
  const [glossaryGroups, setGlossaryGroups] = useState<Groups>(() => initialGroups(GLOSSARY_PRESETS));
  const glossaryRules = useMemo(() => activeRules(glossaryGroups), [glossaryGroups]);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [glossaryDraft, setGlossaryDraft] = useState<GlossaryRule>({
    source: "", target: "", mode: "never_translate", case_sensitive: false,
  });
  const [editingRule, setEditingRule] = useState<number | null>(null);
  const [glossaryNotice, setGlossaryNotice] = useState("");
  const [playgroundInput, setPlaygroundInput] = useState("Tony Stark activated the Arc Reactor.");
  const [playgroundResult, setPlaygroundResult] = useState<GlossaryPreview | null>(null);
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [glossaryReady, setGlossaryReady] = useState(false);
  const signedIn = true;
  const accountName = initialSession.name || "";

  const activityEnd = useRef<HTMLDivElement>(null);
  const activityFollow = useRef(true);
  const previewViewport = useRef<HTMLDivElement>(null);
  const readyCardRef = useRef<HTMLDivElement>(null);
  const nextActivityId = useRef(0);

  // Centered popup when translation starts: closes with "Got it" or automatically after 5 seconds.
  useEffect(() => {
    if (!translating) { setStartNotice(false); return; }
    setStartNotice(true);
    const timer = window.setTimeout(() => setStartNotice(false), 5000);
    return () => window.clearTimeout(timer);
  }, [translating]);

  // Rate-limit cooldown: count down every second so the card shows how long is left.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown(value => (value > 1 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // V5.0.3.2: scroll to the existing action only after Stop is confirmed.
  useEffect(() => {
    if (interruption !== "stopped" || translating) return;
    document.getElementById("sn-translate-action")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [interruption, translating]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("subnexa-glossary-groups-v2");
      if (saved) {
        const value = JSON.parse(saved);
        if (!value || !value.groups || !Array.isArray(value.enabled)) throw new Error("Invalid groups");
        let next = initialGroups(GLOSSARY_PRESETS);
        for (const name of Object.keys(next.groups)) {
          if (Object.prototype.hasOwnProperty.call(value.groups, name)) next.groups[name] = validateGlossaryRules(value.groups[name]);
        }
        next.enabled = value.enabled.filter((name: unknown): name is string => typeof name === "string" && Object.prototype.hasOwnProperty.call(next.groups, name));
        next.catalogVersion = typeof value.catalogVersion === "number" ? value.catalogVersion : 0;
        next = upgradeCatalog(next, PREVIOUS_UNIVERSE_PRESETS, UNIVERSE_PRESETS);
        // Existing API accepts 200 active terms. Keep Custom rules enabled first.
        const wanted = [...new Set([CUSTOM, ...next.enabled])].filter(name => next.enabled.includes(name));
        const enabled: string[] = [];
        const disabled: string[] = [];
        for (const name of wanted) {
          if (activeRules({...next, enabled: [...enabled, name]}).length <= 200) enabled.push(name);
          else disabled.push(name);
        }
        next.enabled = enabled;
        validateGlossaryRules(activeRules(next));
        if (disabled.length) setGlossaryNotice(`Expanded presets exceed 200 active terms. Turn on one universe at a time. Disabled: ${disabled.join(", ")}. Saved rules are retained.`);
        setGlossaryGroups(next);
      } else {
        const legacy = localStorage.getItem("subnexa-glossary-v1");
        if (legacy) setGlossaryGroups(initialGroups(GLOSSARY_PRESETS, validateGlossaryRules(JSON.parse(legacy))));
      }
    } catch { /* Invalid storage is not submitted to backend. */ }
    setGlossaryReady(true);
  }, []);

  useEffect(() => {
    if (!glossaryReady) return;
    try { localStorage.setItem("subnexa-glossary-groups-v2", JSON.stringify(glossaryGroups)); }
    catch { setGlossaryNotice("Rules work for this session, but browser storage could not save them."); }
  }, [glossaryGroups, glossaryReady]);

  function applyGlossaryGroups(next: Groups, notice: string) {
    validateGlossaryRules(activeRules(next));
    setGlossaryGroups(next);
    setEditingRule(null);
    setPlaygroundResult(null);
    resetTranslationResult();
    setGlossaryNotice(notice);
  }

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem("subnexa-background-dim"));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored >= 50 && stored <= 95) setBackgroundDim(stored);
    } catch { /* local preferences are optional */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem("subnexa-background-dim", String(backgroundDim)); } catch { /* private mode */ }
  }, [backgroundDim]);

  useEffect(() => {
    const card = readyCardRef.current;
    if (!readyDownload || !card || typeof IntersectionObserver === "undefined") {
      setReadyCardVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setReadyCardVisible(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(card);
    return () => observer.disconnect();
  }, [hasReadyDownload, readyDownload]);

  useEffect(() => {
    if (jumpTarget === null) return;
    const item = previewViewport.current?.querySelector(`[data-cue-index="${jumpTarget}"]`);
    item?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setJumpTarget(null);
  }, [jumpTarget, cueSearch, tab]);

  function saveGlossaryRule() {
    try {
      const next = [...glossaryRules];
      if (editingRule === null) next.push(glossaryDraft);
      else next[editingRule] = glossaryDraft;
      const validated = validateGlossaryRules(next);
      const rule = validated[editingRule === null ? validated.length - 1 : editingRule];
      applyGlossaryGroups(saveCustom(glossaryGroups, rule, editingRule === null ? undefined : glossaryRules[editingRule].source), "Custom rule saved and enabled.");
      setGlossaryDraft({ source: "", target: "", mode: "never_translate", case_sensitive: false });
      setEditingRule(null);
      setPlaygroundResult(null);
      setGlossaryNotice("Glossary rule saved.");
    } catch (err) { setGlossaryNotice(err instanceof Error ? err.message : "Invalid glossary rule."); }
  }

  async function importGlossary(file: File | null) {
    if (!file) return;
    try {
      const content = (await file.text()).replace(/^\uFEFF/, "");
      let imported: unknown;
      if (file.name.toLowerCase().endsWith(".csv")) {
        const rows = readCsv(content);
        const headers = rows.shift()?.map(x => x.trim().toLowerCase()) || [];
        if (!["source", "target", "mode", "case_sensitive"].every(h => headers.includes(h))) {
          throw new Error("CSV headers must be: source,target,mode,case_sensitive");
        }
        imported = rows.map(row => {
          const get = (name: string) => row[headers.indexOf(name)]?.trim() || "";
          return { source: get("source"), target: get("target"), mode: get("mode"),
                   case_sensitive: get("case_sensitive").toLowerCase() === "true" };
        });
      } else imported = JSON.parse(content);
      const importedRules = validateGlossaryRules(imported);
      applyGlossaryGroups({...glossaryGroups, groups: {...glossaryGroups.groups, [CUSTOM]: importedRules}, enabled: [...new Set([...glossaryGroups.enabled, CUSTOM])]}, "Custom rules imported.");
      setPlaygroundResult(null);
      setGlossaryNotice(`Imported ${Array.isArray(imported) ? imported.length : 0} glossary rules.`);
    } catch (err) { setGlossaryNotice(err instanceof Error ? err.message : "Cannot import glossary."); }
  }

  function exportGlossary(format: "json" | "csv") {
    if (format === "json") {
      downloadGlossary(JSON.stringify(glossaryRules, null, 2), "subnexa_glossary.json", "application/json;charset=utf-8");
    } else {
      const header = "source,target,mode,case_sensitive";
      const lines = glossaryRules.map(r => [r.source, r.target, r.mode, String(r.case_sensitive)].map(csvCell).join(","));
      downloadGlossary([header, ...lines].join("\r\n"), "subnexa_glossary.csv", "text/csv;charset=utf-8");
    }
  }

  async function runGlossaryPreview() {
    setPlaygroundLoading(true);
    setGlossaryNotice("");
    try {
      const response = await fetch(`${API}/glossary/preview`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: playgroundInput, glossary: glossaryRules }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Glossary preview failed.");
      setPlaygroundResult(data as GlossaryPreview);
    } catch (err) { setGlossaryNotice(err instanceof Error ? err.message : "Cannot preview glossary."); }
    finally { setPlaygroundLoading(false); }
  }

  function logActivity(label: string, detail = "", tone: Activity["tone"] = "info") {
    setActivity((previous) => [...previous.slice(-59), {
      id: nextActivityId.current++, label, detail, tone,
    }]);
  }

  useEffect(() => {
    const log = activityEnd.current?.parentElement;
    if (log && activityFollow.current) log.scrollTop = log.scrollHeight;
  }, [activity]);

  function notify(text: string, error = false) {
    setMessage(text);
    setIsError(error);
  }

  function downloadTranslatedFile() {
    if (!readyDownload) return;
    const mime = readyDownload.format === "ass"
      ? "text/x-ssa;charset=utf-8"
      : "application/x-subrip;charset=utf-8";
    const url = URL.createObjectURL(new Blob([readyDownload.content], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = readyDownload.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Download started");
  }

  function downloadBilingual() {
    if (!readyDownload) return;
    downloadGlossary(bilingualSrt(translatedCues, sourceCues), readyDownload.filename.replace(/\.(srt|ass)$/i, "_bilingual.srt"), "application/x-subrip;charset=utf-8");
  }

  async function requestTranslationControl(action: "pause" | "stop") {
    const token = controlToken.current;
    if (!token || !translating || controlPending) return;
    if (action === "stop" && !window.confirm("Stop translation? Saved Sinhala subtitles will remain available as a draft.")) return;
    setControlPending(action);
    logActivity(action === "pause" ? "User requested to hold translation" : "User requested to stop translation",
      "Requesting server confirmation; current batch may still be processing.", "warn");
    notify(action === "pause" ? "User requested to hold translation. Waiting for current batch to finish…"
      : "User requested to stop translation. Waiting for current batch to finish…");
    try {
      const reply = await fetch(`${API}/translation/control`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      if (!reply.ok) throw new Error(`Translation control request not accepted (HTTP ${reply.status}).`);
      notify(action === "stop" ? "Stopping after the current batch is saved…" : "Pausing after the current batch is saved…");
    } catch (err) {
      setControlPending(null);
      notify(err instanceof Error ? err.message : "Could not contact backend.", true);
    }
  }

  function pickFile(f: File | null) {
    if (loading) return;
    if (f && (editedIndices.length || sourceDirty) && !window.confirm("Your manual subtitle edits have not been downloaded. Replace this file anyway?")) return;
    if (f && f.size > 2 * 1024 * 1024) {
      notify("File is too large. Choose an SRT file under 2 MB.", true);
      return;
    }
    if (f && !f.name.toLowerCase().endsWith(".srt")) {
      notify("Only .srt files are supported.", true);
      return;
    }
    setFile(f);
    setInterruption(null);
    setControlPending(null);
    setResumeRequested(false);
    controlToken.current = null;
    setReadyDownload(null);
    setSourceText("");
    setSourceDirty(false);
    setSourceUndo([]);
    setShiftSeconds("");
    setShiftFrom("");
    setCueSearch("");
    setJumpNumber("");
    setEditingCue(null);
    setEditedIndices([]);
    setPreviewNotice("");
    setTab("source");
    setMessage("");
    setPreview("");
    setProgress(0);
    setTranslatedCount(0);
    setProgressHistory([]);
    setTotalCount(0);
    setResuming(false);
    activityFollow.current = true;
    setActivity([]);
  }

  async function handleUpload() {
    if (!file) {
      notify("Select an SRT file first.", true);
      return;
    }

    setLoading(true);
    notify("");
    setPreview("");

    try {
      const formData = new FormData();
      formData.append("file", currentSourceFile() ?? file);

      const response = await fetch(`${API}/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Upload failed."
        );
      }

      notify("Subtitle file loaded.");
      setSourceText((await (currentSourceFile() ?? file).text()));
      setPreview(data.preview || "");
      setTab("source");
      setTotalCount(typeof data.total_subtitles === "number" ? data.total_subtitles : 0);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Cannot connect to backend.",
        true
      );
    } finally {
      setLoading(false);
    }
  }

  function requestResumeTranslation() {
    if (!file || loading || translating || resumeRequested) return;
    setResumeRequested(true);
    logActivity("User requested to resume translation", "Checking session and reconnecting to saved progress…");
    notify("User requested to resume translation. Connecting to saved progress…");
    void handleTranslate(true).finally(() => setResumeRequested(false));
  }

  async function handleTranslate(isResume = false) {
    if (!isResume && libraryMatch?.confidence === "exact" && !matchOverride) {
      notify("A Sinhala subtitle for this film is already in the library. Download it above, or choose Translate anyway.", true);
      return;
    }
    if (editedIndices.length && !window.confirm("Your manual subtitle edits have not been downloaded. Start a new translation anyway?")) return;
    if (!file) {
      notify("Select an SRT file first.", true);
      return;
    }

    // Preflight: do not reset edits/progress or send paid AI requests for an unlinked account.
    // The server is the authority; this is only a friendly early UX check.
    try {
      const statusReply = await fetch(`${API}/subnexa-auth/session`, {
        credentials: "include", cache: "no-store",
      });
      if (!statusReply.ok) throw new Error("Session endpoint unavailable");
      const account = await statusReply.json();
      if (account.signed_in !== true) {
        notify("Sign in with Google in the account panel before translating.", true);
        return;
      }
      if (modelChoice === "subnexa_02" && account.connected !== true) {
        notify("AI provider not connected. Open the Google account panel to check your connection. No translation request was sent.", true);
        return;
      }
      // Re-check server availability immediately before a paid AI translation.
      // The backend repeats this check and never silently swaps selected providers.
      const modelsReply = await fetch(`${API}/subnexa-models`, {
        credentials: "include", cache: "no-store",
      });
      if (!modelsReply.ok) throw new Error("Model availability endpoint unavailable");
      const models = await modelsReply.json();
      if (models?.available?.[modelChoice] !== true) {
        notify(modelChoice === "subnexa_11" ? "SubNexa 1.1 is unavailable right now. No translation request was sent." : modelChoice === "subnexa_pro"
          ? "SubNexa Pro is unavailable right now. No translation request was sent."
          : "SubNexa 0.2 is unavailable right now. No translation request was sent.", true);
        return;
      }
    } catch {
      notify("Cannot check AI connection. Verify the SubNexa backend is running, then try again. No translation request was sent.", true);
      return;
    }

    if (!isResume) setReadyDownload(null);
    setInterruption(null);
    setControlPending(null);
    controlToken.current = null;
    setEditingCue(null);
    setEditedIndices([]);
    setCueSearch("");
    setPreviewNotice("");
    setTab("source");
    setLoading(true);
    etaSample.current = null;
    setEtaSeconds(null);
    setTranslating(true);
    setCooldown(0);
    setGeminiUsage(null);
    if (!isResume) setProgress(0);
    setResuming(false);
    if (!isResume) setTranslatedCount(0);
    if (!isResume) setTotalCount(0);
    activityFollow.current = true;
    setActivity([]);
    logActivity(isResume ? "Reconnecting to saved translation" : "Starting translation", "Connecting to SubNexa AI...");
    notify(isResume ? "User requested to resume translation. Connecting to saved progress…" : "Starting translation...");

    let streamStarted = false;
    try {
      setSourceText((await (currentSourceFile() ?? file).text()));
      const formData = new FormData();
      formData.append("file", currentSourceFile() ?? file);
      formData.append("style", style);
      formData.append("model_choice", modelChoice);
      formData.append("glossary", JSON.stringify(glossaryRules));
      formData.append("output_format", exportFormat);
      formData.append("opening_credit", String(openingCredit));

      let completed = false;
      for (let reconnect = 0; reconnect < 4; reconnect++) {
      let transportFailure = true;
      try {
      const response = await fetch(`${API}/translate-srt-stream`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!response.ok) {
        transportFailure = false;
        const data = await response.json().catch(() => null);
        const detail = typeof data?.detail === "string" ? data.detail : "";
        if (response.status === 401) throw new Error("Google session expired. Please sign in again.");
        if (response.status === 403) throw new Error("AI connection unavailable for this account. Check provider status in the account panel.");
        if (response.status === 429) throw new Error("AI provider is rate-limiting requests. Previously saved progress can be resumed when capacity returns.");
        if (response.status >= 500) throw new Error("SubNexa server or AI provider is temporarily unavailable. Retry later with the same file to resume saved progress.");
        throw new Error(detail || `Translation failed (HTTP ${response.status}).`);
      }

      if (!response.body) {
        throw new Error("Streaming is not supported.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      function processEvent(line: string) {
        if (!line.startsWith("data: ")) return;

        const data = JSON.parse(line.slice(6));

        if (data.type === "resume_status" || data.type === "progress") streamStarted = true;

        if (data.type === "activity") {
          const count = typeof data.count === "number" ? data.count : 0;
          const range = data.start && data.end ? `#${data.start}–#${data.end}` : "";
          switch (data.stage) {
            case "library_saving":
              logActivity("Saving to subtitle library", "Publishing the complete translation with your display name.");
              break;
            case "library_saved":
              logActivity("Saved to subtitle library", "Your translation is available in the library.", "success");
              break;
            case "library_failed":
              logActivity("Library auto-save unavailable", "Your translated file is still available to download.", "warn");
              break;
            case "quota":
              if (data.count && typeof data.count === "object") setQuota(data.count);
              break;
            case "rate_wait":
            case "batch_cooldown":
              setCooldown(count);
              break;
            case "gemini_usage":
              if (data.count && typeof data.count === "object") setGeminiUsage(data.count);
              break;
            case "glossary":
              logActivity("Glossary protection enabled", `${count} rules loaded`, "success");
              break;
            case "ready":
              logActivity("Job initialized", `${data.total ?? 0} subtitles detected`);
              break;
            case "translation":
              logActivity("Translating", `${count} subtitles ${range}`);
              break;
            case "review":
              logActivity("AI quality review", `Checking ${count} Sinhala lines`);
              break;
            case "repair_deferred":
              logActivity("Repair postponed", `${count} subtitle(s) will be retried after the remaining work`, "warn");
              break;
            case "repair":
              logActivity("Repairing subtitles", `${count} line(s) need correction`, "warn");
              break;
            case "review_complete":
              logActivity("Review completed", `${count} lines checked`, "success");
              break;
            case "provider_fallback":
              logActivity("Backup model activated", "Continuing from saved subtitle progress.", "warn");
              break;
            case "review_fallback":
              logActivity("Review unavailable", "Validated draft used", "warn");
              break;
            case "credit_added":
              logActivity("Credits added", "SubNexa AI ending credit included; opening and middle credits added where space is available", "success");
              break;
            case "credit_skipped":
              logActivity("Credits unavailable", "No credits were reported by the server");
              break;
            case "batch_complete":
              setCooldown(0);
              logActivity("Batch completed", `${count} subtitles ${range}`, "success");
              break;
            case "saved":
              logActivity("Progress saved", "Safe to resume if interrupted", "success");
              break;
            case "retry":
              logActivity("AI temporarily busy", `Retrying in ${data.seconds ?? "a few"} seconds`, "warn");
              break;
            case "split":
              logActivity("Adjusting batch size", "Retesting a smaller batch", "warn");
              break;
            case "paused":
              logActivity("Translation paused", "Completed work was saved", "warn");
              break;
            case "failed":
              logActivity("AI translation interrupted", "Saved subtitles can be downloaded as a draft", "warn");
              break;
            case "done":
              logActivity("All subtitles complete", `${count} entries processed`, "success");
              break;
          }
        }

        if (data.type === "resume_status") {
          if (typeof data.control_token === "string") controlToken.current = data.control_token;
          setResumeRequested(false);
          setResuming(data.resumed === true);
          if (data.resumed === true) {
            logActivity("Resuming saved translation", `${data.completed}/${data.total} already finished`, "success");
            notify(
              `Resuming from ${data.completed} of ${data.total} subtitles...`
            );
          }
        }

        if (data.type === "progress") {
          // The first progress event includes cached/unchanged lines: do not
          // count them as newly translated work, especially after resuming.
          const now = performance.now();
          const count = Number(data.completed);
          const total = Number(data.total);
          if (Number.isFinite(count) && Number.isFinite(total) && count >= 0 && total >= count) {
            let sample = etaSample.current;
            if (!sample || count < sample.last) {
              sample = { started: now, baseline: count, last: count, updates: 0 };
              etaSample.current = sample;
              setEtaSeconds(null);
            } else if (count > sample.last) {
              sample.last = count;
              sample.updates += 1;
              const elapsed = (now - sample.started) / 1000;
              const processed = count - sample.baseline;
              if (sample.updates >= 2 && elapsed > 0 && processed > 0) {
                setEtaSeconds(Math.max(0, elapsed / processed * (total - count)));
              }
            }
          }
          setTranslatedCount(data.completed);
          setTotalCount(data.total);
          setProgressHistory((previous) => {
            const remaining = Math.max(0, Number(data.total) - Number(data.completed));
            const point = { label: `${data.completed}/${data.total}`, done: Number(data.completed), remaining };
            const last = previous[previous.length - 1];
            if (last && last.done === point.done && last.remaining === point.remaining) return previous;
            return [...previous, point].slice(-30);
          });
          setProgress(
            data.total > 0
              ? Math.min(99, Math.floor((data.completed / data.total) * 100))
              : 0
          );
          // Keep the resume message visible when loading saved work.
          if (data.completed === 0) {
            notify("Translating your subtitles...");
          }
        }

        if (data.type === "interrupted") {
          completed = true;
          const action = data.action === "stop" ? "stopped" : data.action === "failed" ? "failed" : "paused";
          setInterruption(action);
          setControlPending(null);
          const draft = typeof data.content === "string" ? data.content : "";
          if (draft && typeof data.filename === "string") {
            setReadyDownload({ content: draft, originalContent: draft,
              filename: data.filename, format: "srt", creditAdded: false, creditRequested: false });
            setTab("translated");
          }
          const label = action === "stopped" ? "Stopped by user" : action === "paused" ? "Paused by user" : "AI translation interrupted (not stopped by user)";
          logActivity(label, `${data.draft_count ?? 0} translated subtitles preserved`, action === "failed" ? "warn" : "success");
          notify(`${typeof data.reason === "string" ? data.reason : label}. ${data.draft_count ?? 0} translated subtitles saved. ${draft ? "Draft SRT ready to download." : "No translated subtitles yet."}`, action === "failed" && !draft);
        }

        if (data.type === "complete") {
          const content = data.content ?? data.srt;
          if (typeof content !== "string") {
            throw new Error("The server did not return a subtitle file.");
          }
          const finalFormat: ExportFormat = data.format === "ass" ? "ass" : "srt";
          const originalName = (file?.name ?? "subtitles.srt").replace(/\.srt$/i, "").trim() || "subtitles";
          const filename = `${originalName}_generated_by_subnexa_ai.${finalFormat}`;
          completed = true;
          setInterruption(null);
          setTab("translated");
          setProgress(100);
          setReadyDownload({ content, originalContent: content, filename, format: finalFormat,
                             creditAdded: data.opening_credit_added === true,
                             creditRequested: openingCredit });
          if (data.library?.saved === true) {
            window.dispatchEvent(new Event("subnexa-library-updated"));
            notify("Your file is ready and saved to the subtitle library.");
          } else if (data.library?.saved === false) {
            notify("Your file is ready. Library auto-save failed; download is still available.");
          } else {
            notify("Your file is ready! Click Download to save it.");
          }
        }

        if (data.type === "error") {
          transportFailure = false;
          throw new Error(data.message || "Translation failed.");
        }
      }

      try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) processEvent(line.trim());
      }

      buffer += decoder.decode();
      if (buffer.trim()) processEvent(buffer.trim());

      if (!completed) {
        throw new Error("Translation stopped before completion.");
      }
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
      break;
      } catch (error) {
        if (!transportFailure || completed || reconnect === 3) throw error;
        logActivity("Reconnecting", "Recovering the running translation and saved progress…", "warn");
        await new Promise(resolve => setTimeout(resolve, 2000 * (reconnect + 1)));
      }
      }
    } catch (error) {
      const rawReason = error instanceof Error ? error.message : "Cannot connect to backend.";
      const reason = rawReason === "Failed to fetch" || rawReason.includes("NetworkError")
        ? "Cannot reach translation server. Check backend URL, browser network and CORS settings."
        : rawReason;
      if (streamStarted) {
        setInterruption("failed");
        const message = "Translation connection interrupted. Resume with the same file and settings to recover server-saved progress.";
        logActivity("Translation interrupted", reason, "warn");
        notify(message, true);
      } else {
        logActivity("Translation error", reason, "warn");
        notify(reason, true);
      }
    } finally {
      controlToken.current = null;
      setControlPending(null);
      setLoading(false);
      setTranslating(false);
    }
  }

  const showProgress = translating || progress > 0;
  const done = !translating && progress === 100 && !isError && readyDownload !== null && interruption === null;

  const statusTitle = translating
    ? controlPending === "pause" ? "Pause requested — finishing current batch"
      : controlPending === "stop" ? "Stop requested — finishing current batch"
      : resumeRequested || resuming ? "Resuming translation" : "Translating"
    : done ? "Translation complete"
    : interruption === "stopped" ? "Stopped by user"
    : interruption === "paused" ? "Paused by user"
    : interruption === "failed" ? "AI translation interrupted"
    : isError ? "Translation interrupted" : "Ready to translate";

  const sourceCues = useMemo(() => parseStudioCues(sourceText || preview, "srt"), [sourceText, preview]);
  const estimatedCfRequests = sourceCues.length > 0 ? Math.ceil(Math.ceil(sourceCues.length / 15) * 1.1) : null;
  const estimatedFileRequests = sourceCues.length > 0 ? Math.ceil(Math.ceil(sourceCues.length / 30) * 2 * 1.1) : null;
  const translatedCues = useMemo(() => parseStudioCues(readyDownload?.content || "", readyDownload?.format || "srt"), [readyDownload]);
  const cues = tab === "source" ? sourceCues : translatedCues;
  // Edit English only when the FULL file is loaded (not the 500-char preview) and no job/result depends on it.
  const canEditSource = tab === "source" && !!file && !!sourceText && !translating && !readyDownload && !interruption;
  const sourceMatches = useMemo(() => {
    const exact = new Map<string, StudioCue>();
    for (const source of sourceCues) {
      const key = `${timeKey(source.start)}:${timeKey(source.end)}`;
      if (!exact.has(key)) exact.set(key, source);
    }
    const matches = new Map<StudioCue, StudioCue | undefined>();
    for (const cue of cues) {
      const start = timeKey(cue.start);
      const end = timeKey(cue.end);
      matches.set(cue, start === null || end === null ? undefined
        : exact.get(`${start}:${end}`) ?? findSourceMatch(cue, sourceCues));
    }
    return matches;
  }, [cues, sourceCues]);
  const matchedSource = (cue: StudioCue) => sourceMatches.get(cue);
  const visibleIndices = useMemo(() => {
    const query = cueSearch.trim().toLocaleLowerCase();
    return cues.flatMap((cue, index) => {
      if (!query) return [index];
      const match = sourceMatches.get(cue);
      const combined = `${cue.number} ${cue.time} ${cue.text} ${match?.text ?? ""}`.toLocaleLowerCase();
      return combined.includes(query) ? [index] : [];
    });
  }, [cues, sourceMatches, cueSearch]);
  const sceneCue = cues[sceneIndex] || cues[0];
  const sceneSource = sceneCue ? matchedSource(sceneCue) : undefined;
  const sceneIsCredit = tab !== "source" && readyDownload?.creditAdded && sceneCue && !sceneSource;
  const visibleGlossary = glossaryRules.map((rule, index) => ({ rule, index })).filter(x =>
    (x.rule.source + " " + x.rule.target).toLocaleLowerCase().includes(glossarySearch.toLocaleLowerCase()));
  const editing = editingRule !== null;

  function jumpToCue() {
    const target = Number(jumpNumber.trim());
    if (!Number.isInteger(target) || target <= 0) {
      setPreviewNotice("Enter a valid subtitle number.");
      return;
    }
    const index = cues.findIndex(cue => Number(cue.number) === target);
    const resolved = index !== -1 ? index : target <= cues.length ? target - 1 : -1;
    if (resolved < 0) { setPreviewNotice(`Subtitle #${target} is not available in this view.`); return; }
    setCueSearch("");
    setJumpTarget(resolved);
    setSceneIndex(resolved);
    setPreviewNotice(`Jumped to subtitle #${target}.`);
  }

  function currentSourceFile(): File | null {
    if (!file) return null;
    return sourceDirty && sourceText ? new File([sourceText], file.name, { type: "application/x-subrip" }) : file;
  }

  function commitSource(edited: string, notice: string) {
    setSourceUndo(previous => [...previous.slice(-19), sourceText]);
    setSourceDirty(true);
    setSourceText(edited);
    setTotalCount(parseStudioCues(edited, "srt").length);
    setEditingCue(null);
    setEditError("");
    setPreviewNotice(notice);
  }

  function startEditingSource(index: number) {
    const cue = sourceCues[index];
    if (!canEditSource || !cue) return;
    setEditingCue(index);
    editDraft.current = cue.text;
    setEditError("");
  }

  function saveEditedSourceCue(index: number) {
    try {
      const edited = replaceStudioCue(sourceText, "srt", index, editDraft.current);
      if (edited === sourceText) { setEditingCue(null); return; }
      commitSource(edited, `English subtitle #${sourceCues[index]?.number ?? index + 1} saved.`);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Could not save this subtitle.");
    }
  }

  function deleteSourceCue(index: number) {
    const cue = sourceCues[index];
    if (!canEditSource || !cue) return;
    if (sourceCues.length <= 1) { setPreviewNotice("The last subtitle cannot be deleted."); return; }
    if (!window.confirm(`Delete subtitle #${cue.number}? Remaining lines are renumbered. You can undo this.`)) return;
    try {
      commitSource(deleteStudioCue(sourceText, index), `Subtitle #${cue.number} deleted. Lines were renumbered.`);
    } catch (error) {
      setPreviewNotice(error instanceof Error ? error.message : "Could not delete this subtitle.");
    }
  }

  function applyShift() {
    if (!canEditSource) return;
    const seconds = Number(shiftSeconds.trim());
    if (!shiftSeconds.trim() || !Number.isFinite(seconds) || seconds === 0 || Math.abs(seconds) > 3600) {
      setPreviewNotice("Enter a non-zero shift in seconds (for example 2.5 or -1.2).");
      return;
    }
    let fromIndex = 0;
    if (shiftFrom.trim()) {
      const wanted = Number(shiftFrom.trim());
      fromIndex = sourceCues.findIndex(cue => Number(cue.number) === wanted);
      if (fromIndex < 0) { setPreviewNotice(`Subtitle #${shiftFrom.trim()} was not found.`); return; }
    }
    try {
      const edited = shiftStudioTimes(sourceText, Math.round(seconds * 1000), fromIndex);
      const sign = seconds > 0 ? "+" : "";
      commitSource(edited, `Timing shifted ${sign}${seconds}s for ${fromIndex ? `subtitle #${sourceCues[fromIndex].number} onward` : "all subtitles"}.`);
    } catch (error) {
      setPreviewNotice(error instanceof Error ? error.message : "Could not shift timing.");
    }
  }

  function undoSourceEdit() {
    if (!sourceUndo.length) return;
    const previous = sourceUndo[sourceUndo.length - 1];
    setSourceUndo(sourceUndo.slice(0, -1));
    setSourceDirty(sourceUndo.length > 1);
    setSourceText(previous);
    setTotalCount(parseStudioCues(previous, "srt").length);
    setEditingCue(null);
    setEditError("");
    setPreviewNotice("Last English edit undone.");
  }

  function downloadEditedEnglish() {
    if (!file || !sourceText) return;
    const name = file.name.replace(/\.srt$/i, "") + "_edited.srt";
    const url = URL.createObjectURL(new Blob([sourceText], { type: "application/x-subrip;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Download started");
  }

  function startEditing(index: number) {
    if (!readyDownload || translating) return;
    const cue = translatedCues[index];
    if (!cue || (readyDownload.creditAdded && !matchedSource(cue))) return;
    setEditingCue(index);
    editDraft.current = cue.text;
    setEditError("");
  }

  function saveEditedCue(index: number) {
    if (!readyDownload) return;
    try {
      const edited = replaceStudioCue(readyDownload.content, readyDownload.format, index, editDraft.current);
      setReadyDownload({ ...readyDownload, content: edited });
      setEditedIndices(previous => previous.includes(index) ? previous : [...previous, index]);
      setEditingCue(null);
      setEditError("");
      setPreviewNotice(`Subtitle #${translatedCues[index]?.number ?? index + 1} saved. Download to keep your edits.`);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Could not save this subtitle.");
    }
  }

  function restoreAiOutput() {
    if (!readyDownload) return;
    setReadyDownload({ ...readyDownload, content: readyDownload.originalContent });
    setEditingCue(null);
    setEditedIndices([]);
    setPreviewNotice("All manual edits discarded; restored the AI output.");
  }

  function resetTranslationResult() {
    if (translating) return;
    setReadyDownload(null);
    setInterruption(null);
    setEditedIndices([]);
    setEditingCue(null);
    setProgress(0);
    setTranslatedCount(0);
    setProgressHistory([]);
    setResuming(false);
    setTab("source");
  }

  function renderCues() {
    if (!cues.length || !visibleIndices.length) {
      return (
        <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-[5px] border border-dashed border-border/60 bg-ink/[0.03] p-6 text-center">
          <span className="grid size-12 place-items-center rounded-full border border-border text-muted-foreground">
            <FileText className="size-5" />
          </span>
          <h3 className="mt-3 text-sm font-medium">
            {cueSearch ? "No matching subtitles" : tab === "source" ? "Every line. The same moment." : "Your Sinhala version belongs here"}
          </h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            {cueSearch ? "Try a different search or clear the filter." : tab === "source" ? "Choose Preview source or translate the selected English SRT." : "Translate a file to compare and edit Sinhala subtitles."}
          </p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-border/50">
        {visibleIndices.map(i => {
          const cue = cues[i];
          const english = tab === "source" ? cue : matchedSource(cue);
          const isCredit = tab !== "source" && readyDownload?.creditAdded && !english;
          const canEdit = tab !== "source" && !!readyDownload && !isCredit && !translating;
          const isEditing = editingCue === i;
          return (
            <div key={`${tab}-${i}`} data-cue-index={i} className={cn("py-3 first:pt-1 last:pb-1", isEditing && "rounded-[5px] bg-primary/5 px-3")}>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums text-muted-foreground">
                <span className="text-foreground/70">#{cue.number}</span>
                <time>{cue.time}</time>
                {editedIndices.includes(i) && (
                  <Badge className="h-4 rounded-md bg-primary/15 px-1.5 text-[9px] font-medium text-primary ring-1 ring-primary/30">Edited</Badge>
                )}
                {isCredit && <Badge variant="outline" className="h-4 rounded-md border-border/80 px-1.5 text-[9px]">Credit</Badge>}
              </div>
              {tab === "compare" ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-[5px] border border-border/60 bg-ink/[0.04] p-2.5">
                    <span className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground">ENGLISH</span>
                    <p lang="en" className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed">
                      {english?.text || (isCredit ? "SubNexa AI credit" : "Original line unavailable")}
                    </p>
                  </div>
                  <div className="rounded-[5px] border border-primary/20 bg-primary/5 p-2.5">
                    <span className="text-[9px] font-medium tracking-[0.14em] text-primary/80">සිංහල</span>
                    <p lang="si" className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{cue.text}</p>
                  </div>
                </div>
              ) : (
                <p lang={tab === "source" ? "en" : "si"} className={cn("mt-1.5 whitespace-pre-wrap break-words leading-relaxed", tab === "source" ? "text-xs" : "text-sm")}>
                  {cue.text}
                </p>
              )}
              {isEditing && (
                <div className="mt-2 space-y-2 rounded-[5px] border border-primary/40 bg-primary/5 p-3">
                  <Label htmlFor={`sn-edit-${i}`} className="text-[11px]">Edit {tab === "source" ? "English" : "Sinhala"} subtitle #{cue.number}</Label>
                  <Textarea id={`sn-edit-${i}`} lang={tab === "source" ? "en" : "si"} rows={3} maxLength={600} defaultValue={editDraft.current} onChange={e => { editDraft.current = e.target.value; }} className="min-h-20 text-sm" />
                  {editError && <p role="alert" className="text-[11px] text-destructive">{editError}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" className="h-7 text-[11px]" onClick={() => (tab === "source" ? saveEditedSourceCue(i) : saveEditedCue(i))}>Save line</Button>
                    <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => { setEditingCue(null); setEditError(""); }}>Cancel</Button>
                    <span className="text-[10px] leading-relaxed text-muted-foreground">Only dialogue text changes. Timings and ASS styling stay intact.</span>
                  </div>
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1">
                <Button variant="ghost" size="xs" className="h-6 gap-1 px-2 text-[10px] text-muted-foreground" onClick={() => { setSceneIndex(i); setCinemaOpen(true); }}>
                  <Play className="size-3" />Cinema preview
                </Button>
                {canEdit && !isEditing && (
                  <Button variant="ghost" size="xs" className="h-6 gap-1 px-2 text-[10px] text-muted-foreground" onClick={() => startEditing(i)}>
                    <Pencil className="size-3" />Edit Sinhala
                  </Button>
                )}
                {canEditSource && !isEditing && (
                  <>
                    <Button variant="ghost" size="xs" className="h-6 gap-1 px-2 text-[10px] text-muted-foreground" onClick={() => startEditingSource(i)}>
                      <Pencil className="size-3" />Edit English
                    </Button>
                    <Button variant="ghost" size="xs" className="h-6 gap-1 px-2 text-[10px] text-destructive" onClick={() => deleteSourceCue(i)}>
                      <Trash2 className="size-3" />Delete line
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // English subtitle picked in the library search ("Generate Sinhala subtitle"): fetch it and load it as the working file.
  async function loadPendingEnglish() {
    let pending: { fileId?: number; title?: string; year?: string; ts?: number } | null = null;
    try {
      const raw = localStorage.getItem("sn_pending_en");
      if (!raw) return;
      localStorage.removeItem("sn_pending_en");
      pending = JSON.parse(raw);
    } catch { return; }
    if (!pending || !Number.isInteger(pending.fileId) || Date.now() - (pending.ts ?? 0) > 30 * 60 * 1000) return;
    try {
      const reply = await fetch("/api/opensubtitles/download", {
        method: "POST", credentials: "include", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: pending.fileId }),
      });
      if (!reply.ok) throw new Error((await reply.text()).slice(0, 160) || `download failed (${reply.status})`);
      const text = await reply.text();
      const name = `${pending.title || "subtitle"}${pending.year ? " " + pending.year : ""}.srt`.replace(/[\\/:*?"<>|]/g, " ");
      pickFile(new File([text], name, { type: "application/x-subrip" }));
      setLibrary(false);
      setChooseModel(name);
      notify("English subtitle loaded. Choose an AI model, then press Translate to Sinhala.");
    } catch (error) {
      const reason = error instanceof Error && error.message ? ` (${error.message})` : "";
      notify(`Could not get the English subtitle${reason}. Please try again from the library.`, true);
    }
  }

  useEffect(() => {
    void loadPendingEnglish();
    const onPending = () => void loadPendingEnglish();
    window.addEventListener("sn-pending-en", onPending);
    return () => window.removeEventListener("sn-pending-en", onPending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load the full English text so it can be edited (library files skip "Preview source").
  useEffect(() => {
    if (!file || sourceText) return;
    let cancelled = false;
    file.text().then(text => { if (!cancelled) setSourceText(text); }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  // File is loaded: take the user to the AI model choice.
  useEffect(() => {
    if (chooseModel && file?.name === chooseModel) {
      setChooseModel(null);
      setAwaitingModel(true);
      window.setTimeout(() => document.getElementById("sn-style")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
    }
  }, [chooseModel, file]);

  // Model chosen: take the user straight to the Translate to Sinhala button.
  function modelPicked() {
    if (!awaitingModel) return;
    setAwaitingModel(false);
    window.setTimeout(() => document.getElementById("sn-translate-action")?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
  }

  useEffect(() => {
    if (translating) setAwaitingModel(false);
  }, [translating]);

  const firstName = (accountName || "creator").split(/\s+/)[0];
  const studioStats = [
    { label: "Subtitle cues", value: totalCount ? String(totalCount) : "—", hint: sourceCues.length ? "English SRT loaded" : "Waiting for a file", icon: Captions },
    { label: "Translated", value: `${progress}%`, hint: showProgress ? `${translatedCount} of ${totalCount || "—"} lines` : "Not started", icon: Languages },
    { label: "Model", value: modelChoice === "subnexa_11" ? "1.1" : modelChoice === "subnexa_pro" ? "Pro" : "0.2", hint: "SubNexa AI routing", icon: Cpu },
    { label: "Status", value: done ? "Complete" : translating ? "Active" : "Standby", hint: statusTitle, icon: CheckCircle2 },
  ];

  return (
    <div className="dark framer-landing studio-dashboard inc-fade-in relative isolate min-h-screen bg-background text-ink" style={{ "--studio-dim": backgroundDim / 100 } as CSSProperties}>
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[760px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(232,232,238,0.12),transparent_70%)]" />
      <SubtitleLibrary open={library} onOpenChange={setLibrary} api={API} />

      {signedIn && (
        <StudioSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          firstName={firstName}
          name={accountName}
          email={initialSession.email}
          counts={{ cues: totalCount, glossary: glossaryRules.length }}
          onOpenLibrary={() => { setSidebarOpen(false); openLibrary(); }}
        />
      )}

      {signedIn && (
      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
          <div className="flex h-[64px] w-full items-center gap-3 px-4 sm:px-6">
            <Button type="button" variant="outline" size="icon" className="lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
              <Menu className="size-4" />
            </Button>
            <div className="hidden min-w-0 sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-content-tertiary">Studio</p>
              <p className="truncate text-sm font-semibold text-ink">Welcome back, {firstName}</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="relative hidden items-center gap-2 rounded-md border border-border bg-white/[0.03] px-3 md:flex">
                <Search className="size-3.5 text-content-tertiary" />
                <Input
                  value={cueSearch}
                  onChange={event => { setCueSearch(event.target.value); setEditingCue(null); }}
                  placeholder="Search subtitles"
                  aria-label="Search subtitles"
                  className="h-8 w-40 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
                />
                <LibrarySearchResults query={cueSearch} api={API} onBrowse={openLibrary} />
              </div>
              <Button type="button" variant="outline" size="sm" className="h-9 rounded-md" onClick={openLibrary} aria-label="Open subtitle library">
                <BookOpen className="size-4" /><span className="hidden sm:inline">Library</span>
              </Button>
              <Button variant="ghost" size="icon" className="text-body hover:text-ink" aria-label="Guide" onClick={() => window.open("/guide", "_blank", "noopener,noreferrer")}>
                <CircleHelp />
              </Button>
            </div>
          </div>
        </header>

        <main id="sn-workspace" className="relative mx-auto w-full max-w-[1200px] flex-1 scroll-mt-6 px-4 pb-28 pt-8 sm:px-6 lg:px-8">
        <FairUse api={API} />
        <div id="sn-overview" className="mb-8 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Overview</p>
              <h2 className="font-display mt-2 text-[clamp(2rem,4vw,3.2rem)] font-bold leading-[1.05]">Welcome back, {firstName}</h2>
            </div>
            <span className="text-[11px] text-content-tertiary">{statusTitle}</span>
          </div>
          <div className="mt-5 grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-[5px] border border-border bg-[var(--next-gray-200)] sm:grid-cols-4 sm:divide-y-0">
            {studioStats.map(stat => (
              <div key={stat.label} className="px-6 py-7">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-3xl font-semibold tracking-tight tabular-nums text-ink">{stat.value}</p>
                    <p className="mt-1 text-[13px] text-content-tertiary">{stat.label}</p>
                  </div>
                  <stat.icon aria-hidden className="size-4 text-content-tertiary" />
                </div>
                <p className="mt-2 truncate text-[11px] text-content-tertiary">{stat.hint}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Card className="border-border">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle className="text-sm">Translation activity</CardTitle>
                  <CardDescription className="mt-1 text-xs">Cues completed during the current run.</CardDescription>
                </div>
                <Badge variant="outline" className="border-border/80 font-mono text-[10px] text-muted-foreground">{translatedCount}/{totalCount || "—"}</Badge>
              </CardHeader>
              <CardContent>
                <StudioPulse data={progressHistory} total={totalCount} translated={translatedCount} />
              </CardContent>
            </Card>
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="text-sm">Recent activity</CardTitle>
                <CardDescription className="text-xs">The latest studio events.</CardDescription>
              </CardHeader>
              <CardContent>
                {activity.length ? (
                  <ul className="space-y-3">
                    {activity.slice(-5).reverse().map(item => (
                      <li key={item.id} className="flex items-start gap-2.5">
                        <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", item.tone === "success" ? "bg-success" : item.tone === "warn" ? "bg-warning" : "bg-primary")} />
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-ink">{item.label}</p>
                          {item.detail && <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{item.detail}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center">
                    <Sparkles className="size-5 text-content-tertiary" />
                    <p className="text-xs text-muted-foreground">Translation events will appear here once a run starts.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm">Active project</CardTitle>
                <Film className="size-4 text-content-tertiary" />
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-medium text-ink">{file?.name || "No file selected"}</span>
                  <span className="shrink-0 font-mono text-[10px] text-content-tertiary">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" />
                <p className="text-[11px] text-muted-foreground">{file ? `${totalCount || "—"} cues · ${translating ? "translating now" : done ? "ready to download" : "ready to start"}` : "Upload an SRT to start a project."}</p>
              </CardContent>
            </Card>
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm">Pipeline</CardTitle>
                <Cpu className="size-4 text-content-tertiary" />
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-content-tertiary">Model</p>
                  <p className="mt-1 font-medium text-ink">{modelChoice === "subnexa_11" ? "1.1" : modelChoice === "subnexa_pro" ? "Pro" : "0.2"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-content-tertiary">Voice</p>
                  <p className="mt-1 font-medium capitalize text-ink">{style}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-content-tertiary">Glossary</p>
                  <p className="mt-1 font-medium text-ink">{glossaryRules.length} rules</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
        <div id="sn-platform" className="flex scroll-mt-24 flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="h-6 w-1 rounded-full bg-primary" />
              <h2 className="font-display text-[clamp(2rem,4vw,3.2rem)] font-bold leading-[1.05]">Workspace</h2>
              <Badge className="h-5 bg-primary px-2 text-[9px] font-bold tracking-[0.14em]">{modelChoice === "subnexa_11" ? "1.1" : modelChoice === "subnexa_pro" ? "PRO" : "0.2"}</Badge>
            </div>
            <p className="max-w-xl text-[15px] leading-relaxed text-body">
              Upload, translate and review your next episode. Nothing downloads until you say so.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className="size-9 rounded-[5px]" aria-label="Billboard brightness settings">
                  <Settings2 className="size-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-xs text-muted-foreground">Billboard darkness</Label>
                  <span className="font-mono text-foreground">{backgroundDim}%</span>
                </div>
                <Slider value={[backgroundDim]} min={50} max={95} step={5} onValueChange={([value]) => setBackgroundDim(value)} aria-label="Billboard darkness" />
                <p className="text-[11px] leading-relaxed text-muted-foreground">Adjust how strongly the billboard artwork shows behind the stage.</p>
              </PopoverContent>
            </Popover>
            <div className="flex items-center gap-2 rounded-[5px] border border-border bg-ink/[0.04] px-3.5 py-2 text-xs">
              <Languages className="size-3.5 text-primary" />
              <span className="text-muted-foreground">English</span>
              <ChevronRight className="size-3.5 text-content-tertiary" />
              <span lang="si" className="text-sm text-foreground">සිංහල</span>
            </div>
          </div>
        </div>

        <nav className="sticky top-[64px] z-30 mt-6 flex overflow-hidden rounded-[5px] border border-border bg-[var(--next-gray-200)]" aria-label="Progress">
          <StepLink href="#sn-setup" index={1} label="Upload" state={file ? "done" : "current"} />
          <StepLink href="#sn-style" index={2} label="Style & glossary" state={!file ? "todo" : translating || readyDownload ? "done" : "current"} />
          <StepLink href="#sn-studio" index={3} label="Translate & review" state={readyDownload ? "done" : translating ? "current" : "todo"} />
        </nav>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[420px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Card id="sn-setup" className="scroll-mt-36 border-border">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm">Source subtitle</CardTitle>
                    <CardDescription className="mt-1 text-xs">English SRT, UTF-8, up to 2 MB.</CardDescription>
                  </div>
                  <Badge variant="outline" className="border-border/80 font-mono text-[10px] text-muted-foreground">.srt</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fileInput.current?.click()}
                  onDragOver={e => { e.preventDefault(); if (!loading) setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={e => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files?.[0] || null); }}
                  className={cn(
                    "group flex w-full flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-border bg-ink/[0.04] px-4 py-7 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60",
                    dragging && "border-primary bg-primary/10",
                  )}
                >
                  <span className="grid size-10 place-items-center rounded-full border border-border/80 bg-card text-primary transition-transform group-hover:-translate-y-0.5">
                    <Upload className="size-4" />
                  </span>
                  <strong className="max-w-full break-words text-sm font-medium">{file ? file.name : "Drop your subtitle here"}</strong>
                  <span className="text-xs text-muted-foreground">{file ? `${(file.size / 1024).toFixed(1)} KB · Choose another file` : "or browse files"}</span>
                  <span className="text-[11px] text-muted-foreground/70">English SRT · UTF-8</span>
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".srt"
                  className="sr-only"
                  aria-label="Choose subtitle file"
                  disabled={loading}
                  onChange={e => { pickFile(e.target.files?.[0] || null); e.target.value = ""; }}
                />
                <Button variant="outline" className="h-9 w-full justify-between" onClick={handleUpload} disabled={loading || !file}>
                  {loading && !translating
                    ? <><Loader2 className="size-4 animate-spin" />Loading source…</>
                    : <><FileText className="size-4" />Preview source</>}
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Button>
              </CardContent>
            </Card>

            <Card id="sn-style" className="scroll-mt-36 border-border">
              <CardHeader>
                <CardTitle className="text-sm">Translation settings</CardTitle>
                <CardDescription className="mt-1 text-xs">Choose how the Sinhala dialogue should read.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* SubNexa V4.7: user-controlled AI model selection; preserve existing Shadcn theme. */}
                <div className="space-y-2.5">
                  <Label className="text-xs text-muted-foreground">Choose your AI model</Label>
                  <RadioGroup value={modelChoice}
                    onValueChange={value => { setModelChoice(value as "subnexa_02" | "subnexa_pro" | "subnexa_11"); resetTranslationResult(); modelPicked(); }}
                    disabled={loading} className="grid gap-2 sm:grid-cols-3">
                    {([
                      { id: "subnexa_02" as const, title: "SubNexa 0.2", provider: "", tier: "Normal Translation", usage: "Low Credit Usage" },
                      { id: "subnexa_pro" as const, title: "SubNexa Pro", provider: "", tier: "Premium Translation", usage: "High Credit Usage" },
                      { id: "subnexa_11" as const, title: "SubNexa 1.1", provider: "", tier: "Standard Translation", usage: "No Credit Usage" },
                    ]).map(option => {
                      const active = modelChoice === option.id;
                      const unavailable = option.id === "subnexa_11" ? modelAvailability?.subnexa_11 !== true : modelAvailability?.[option.id] === false;
                      return (
                        <Label key={option.id} htmlFor={`ai-model-${option.id}`} onClick={() => { if (!unavailable) modelPicked(); }}
                          className={cn("flex min-h-36 cursor-pointer flex-col gap-2.5 rounded-[5px] border border-border bg-ink/[0.04] p-4 transition-colors hover:border-primary/40",
                            active && "border-primary/60 bg-primary/10",
                            unavailable && "cursor-not-allowed opacity-55")}>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold">{option.title}</span>
                            <RadioGroupItem value={option.id} id={`ai-model-${option.id}`} disabled={unavailable} />
                          </div>
                          <span className="text-xs font-medium">{option.tier}</span>
                          <span className="text-[11px] text-muted-foreground">{option.usage}</span>
                          {unavailable && <span className="text-[11px] text-warning">{option.id === "subnexa_11" ? "Coming soon" : "Currently unavailable"}</span>}
                        </Label>
                      );
                    })}
                  </RadioGroup>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Credit labels describe relative expected usage, not a verified cost or credit balance.
                    {modelStatusError ? " Availability is confirmed when you translate." :
                      modelAvailability === null ? " Checking availability…" : ""}
                  </p>
                </div>
                <Separator />
                <div className="space-y-2.5">
                  <Label className="text-xs text-muted-foreground">Translation style</Label>
                  <RadioGroup
                    value={style}
                    onValueChange={value => { setStyle(value); resetTranslationResult(); }}
                    disabled={loading}
                    className="gap-2"
                  >
                    {STYLES.map(option => (
                      <Label
                        key={option.value}
                        htmlFor={`style-${option.value}`}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-[5px] border border-border bg-ink/[0.04] p-4 transition-colors hover:border-border",
                          style === option.value && "border-primary/60 bg-primary/10",
                        )}
                      >
                        <RadioGroupItem value={option.value} id={`style-${option.value}`} className="mt-0.5" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{option.title}</span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{option.desc}</span>
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-xs text-muted-foreground">Output format</Label>
                  <RadioGroup
                    value={exportFormat}
                    onValueChange={value => { setExportFormat(value as ExportFormat); resetTranslationResult(); }}
                    disabled={loading}
                    className="grid grid-cols-2 gap-3"
                  >
                    {(["srt", "ass"] as ExportFormat[]).map(format => (
                      <Label
                        key={format}
                        htmlFor={`format-${format}`}
                        className={cn(
                          "flex cursor-pointer items-center justify-center rounded-[5px] border border-border bg-ink/[0.04] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:border-border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                          exportFormat === format && "border-primary/60 bg-primary/10 text-foreground",
                        )}
                      >
                        <RadioGroupItem value={format} id={`format-${format}`} className="sr-only" />
                        .{format}
                      </Label>
                    ))}
                  </RadioGroup>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    ASS can display red/white credits on compatible players. SRT uses plain text.
                  </p>
                  <div className="flex items-start gap-3 rounded-[4px] border border-border bg-ink/[0.04] p-4">
                    <div className="min-w-0">
                      <p className="text-xs font-medium">SubNexa AI credits</p>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                        Automatically included at the opening and middle when a free 5-second gap exists, and after the final dialogue. Dialogue times stay unchanged.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {libraryMatch && !matchOverride ? (
                    <LibraryMatchBanner match={libraryMatch} api={API} onContinue={() => setMatchOverride(true)} />
                  ) : null}
                  <Button
                    id="sn-translate-action"
                    size="lg"
                    className="h-11 w-full justify-between rounded-[5px] text-sm font-semibold shadow-lg shadow-primary/20"
                    onClick={() => interruption === "stopped" ? requestResumeTranslation() : void handleTranslate()}
                    disabled={loading || !file || resumeRequested}
                  >
                    <span className="flex items-center gap-2">
                      {translating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                      {translating ? "Translating…" : interruption === "stopped" ? (resumeRequested ? "Continue requested…" : "Continue Translate") : "Translate to Sinhala"}
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                  <p className="text-center text-[11px] text-muted-foreground">
                    {!file ? "Choose a file to begin." : `${glossaryRules.length} glossary rule(s) active · Timings protected`}
                  </p>
                  <p className="text-center text-[11px] text-muted-foreground">Completed translations are automatically added to the public subtitle library with your signed-in display name.</p>
                  {message && (
                    <Alert
                      variant={isError ? "destructive" : "default"}
                      className={cn("mt-1", !isError && "border-success/30 bg-success/10 text-foreground")}
                    >
                      {isError ? <AlertCircle className="size-4" /> : <CheckCircle2 className="size-4 text-success" />}
                      <AlertDescription className={cn("text-xs", !isError && "text-foreground/80")} role={isError ? "alert" : "status"}>
                        {message}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            <Card className="border-border">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className={cn(
                      "size-2 rounded-full",
                      translating ? "animate-pulse bg-primary" : done ? "bg-success" : isError ? "bg-warning" : "bg-muted-foreground/50",
                    )} />
                    <CardTitle className="text-sm">{statusTitle}</CardTitle>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "border-border/80 text-[10px] font-medium",
                      translating && "border-primary/40 text-primary",
                      done && "border-success/40 text-success",
                      isError && "border-warning/40 text-warning",
                    )}
                  >
                    {translating ? (controlPending === "pause" ? "Pause requested" : controlPending === "stop" ? "Stop requested" : resumeRequested ? "Resume requested" : "In progress") : done ? "Complete" : interruption === "paused" ? "Paused by user" : interruption === "stopped" ? "Stopped by user" : interruption === "failed" ? "AI error" : isError ? "Error" : "Standby"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <p className="text-xs text-muted-foreground">
                    {showProgress ? `${translatedCount} of ${totalCount || "—"} subtitles` : "Progress appears when translation begins."}
                  </p>
                  <span className="font-mono text-2xl leading-none text-foreground">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" aria-label="Translation progress" />
                {translating && !interruption && cooldown > 0 && (
                  <div className="text-xs text-amber-400 space-y-0.5" role="status">
                    <p>AI is busy. Waiting {cooldown}s, then translation continues automatically.</p>
                    <p>AI කාර්යබහුලයි. තත්පර {cooldown}කින් පරිවර්තනය ස්වයංක්‍රීයව දිගටම යයි.</p>
                  </div>
                )}
                {modelChoice === "subnexa_02" && (
                  <div className="text-xs text-muted-foreground space-y-1" aria-label="Cloudflare Workers AI usage">
                    <p className="font-medium">Cloudflare Workers AI · Today&apos;s site usage</p>
                    <p>Tracked tokens today: {cfUsage?.available ? (cfUsage.used ?? 0).toLocaleString() : "Unavailable — check usage setup"}</p>
                    <p>Estimated daily requests remaining: {cfUsage?.available && cfUsage.remaining != null ? `${cfUsage.remaining.toLocaleString()} / ${(cfUsage.daily_limit ?? 0).toLocaleString()}` : "Unavailable — daily limit not configured"}</p>
                    <Progress value={cfUsage?.available ? cfUsage.remaining_percent ?? 0 : 0} className="h-1.5" aria-label="Estimated daily requests remaining" />
                    <p>Tracked request attempts today: {cfUsage?.available ? (cfUsage.requests_used ?? 0).toLocaleString() : "Unavailable"}</p>
                    {estimatedCfRequests !== null && <p>This file: roughly {estimatedCfRequests} requests including a 10% retry allowance. {cfUsage?.available && cfUsage.remaining != null ? `About ${Math.floor(cfUsage.remaining / estimatedCfRequests)} files of this size remaining.` : ""} Actual usage may be higher.</p>}
                    {cfUsage?.available && cfUsage.reset_at && <p>Daily reset: {new Date(cfUsage.reset_at).toLocaleString("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })} (Sri Lanka)</p>}
                    <p>Saved in Supabase · All site users and Cloudflare pool accounts combined. Tracking starts after this update; refreshes every 30 seconds.</p>
                    <p>Remaining is an estimate from the daily limit set on the server and this site&apos;s tracked attempts; it is not a live Cloudflare balance.</p>
                    {cfUsage?.incomplete && <p role="status">Totals may be incomplete. {cfUsage.missing ?? 0} attempts have no token usage. {cfUsage.pending ?? 0} records pending sync.</p>}
                  </div>
                )}
                {modelChoice === "subnexa_pro" && (
                  <div className="text-xs text-muted-foreground space-y-1">
                    <p>Tracked tokens today: {geminiUsage?.available ? (geminiUsage.used ?? 0).toLocaleString() : "Unavailable"}</p>
                    <p>Estimated daily requests remaining: {quota?.available && quota.remaining != null ? `${quota.remaining.toLocaleString()} / ${(quota.daily_limit ?? 0).toLocaleString()}` : "Unavailable — check quota setup"}</p>
                    <Progress value={quota?.available ? quota.remaining_percent ?? 0 : 0} className="h-1.5" aria-label="Estimated daily requests remaining" />
                    <p>Tracked request attempts today: {quota?.available ? (quota.requests_used ?? 0).toLocaleString() : "Unavailable"}</p>
                    {quota?.available && quota.reset_at && <p>Daily reset: {new Date(quota.reset_at).toLocaleString("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })} (Sri Lanka)</p>}
                    {estimatedFileRequests !== null && <p>This file: roughly {estimatedFileRequests} requests including review and a 10% repair allowance. {quota?.available && quota.remaining != null ? `About ${Math.floor(quota.remaining / estimatedFileRequests)} files of this size remaining.` : ""} Actual usage may be higher.</p>}
                    <p>Estimate from this site&apos;s tracked attempts since setup; earlier and external usage may reduce availability.</p>
                    <p>Saved in Supabase · Site-tracked usage only; not Google&apos;s live quota. {geminiUsage?.missing ? "Some response usage is missing." : ""} {geminiUsage?.pending ? "Usage sync pending." : ""}</p>
                  </div>
                )}
                {translating && !interruption && !isError && (
                  <p className="mt-2 text-xs text-muted-foreground" role="status">
                    {controlPending
                      ? "Processing your request…"
                      : totalCount > 0 && translatedCount >= totalCount
                        ? "Preparing your subtitle file…"
                        : etaSeconds === null
                          ? "Estimating time remaining…"
                          : `Estimated time remaining: ${etaSeconds < 60
                            ? "less than a minute"
                            : `about ${Math.ceil(etaSeconds / 60)} min`}`}
                  </p>
                )}
                {translating && (
                  <div className="flex flex-wrap gap-2" aria-label="Translation controls">
                    <Button type="button" variant="outline" size="sm" disabled={!controlToken.current || controlPending !== null}
                      onClick={() => void requestTranslationControl("pause") }>
                      <Pause className="size-3.5" />Pause
                    </Button>
                    <Button type="button" variant="destructive" size="sm" disabled={!controlToken.current || controlPending !== null}
                      onClick={() => void requestTranslationControl("stop") }>
                      <Square className="size-3.5" />Stop
                    </Button>
                    {controlPending && <span role="status" className="text-xs text-muted-foreground">{controlPending === "pause" ? "User requested to hold translation — waiting for current batch…" : "User requested to stop translation — waiting for current batch…"}</span>}
                  </div>
                )}
                {!translating && (interruption === "paused" || interruption === "failed") && (
                  <Button type="button" size="sm" onClick={requestResumeTranslation} disabled={!file || resumeRequested}>
                    <Play className="size-3.5" />{resumeRequested ? "Resume requested — connecting…" : "Resume translation"}
                  </Button>
                )}
                {resumeRequested && !translating && (
                  <p role="status" className="text-xs text-muted-foreground">User requested to resume translation — checking session and waiting for server response…</p>
                )}
                {!translating && interruption && readyDownload && (
                  <p className="text-xs text-muted-foreground">Draft ready: {readyDownload.filename}. Translation progress remains saved.</p>
                )}
                <div className="space-y-2 border-t border-border/60 pt-4">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    <span>Live activity</span>
                    <span className="normal-case tracking-normal">{activity.length ? `${activity.length} events` : "Waiting for your file"}</span>
                  </div>
                  <style jsx global>{`
                    .subnexa-activity-scroll, .subnexa-editor-scroll {
                      overflow-y: scroll !important;
                      scrollbar-width: auto !important;
                      scrollbar-color: #787470 #f1ebe2 !important;
                      scrollbar-gutter: stable;
                    }
                    .subnexa-activity-scroll::-webkit-scrollbar , .subnexa-editor-scroll::-webkit-scrollbar {
                      display: block !important;
                      width: 10px !important;
                    }
                    .subnexa-activity-scroll::-webkit-scrollbar-track , .subnexa-editor-scroll::-webkit-scrollbar-track { background: #f1ebe2 !important; border-radius: 6px; }
                    .subnexa-activity-scroll::-webkit-scrollbar-thumb , .subnexa-editor-scroll::-webkit-scrollbar-thumb { background: #b9b4af !important; border: 2px solid #f1ebe2; border-radius: 6px; }
                    .subnexa-activity-scroll::-webkit-scrollbar-thumb:hover , .subnexa-editor-scroll::-webkit-scrollbar-thumb:hover { background: #787470 !important; }
                  `}</style>
                  <div className="subnexa-activity-scroll max-h-44 space-y-3 pr-3" style={{ maxHeight: 176 }}
                    tabIndex={0} aria-label="Live activity history" role="log" aria-live="polite" aria-relevant="additions"
                    onScroll={event => {
                      const log = event.currentTarget;
                      activityFollow.current = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
                    }}>
                    {activity.length ? activity.map(item => (
                      <div className="flex gap-2.5" key={item.id}>
                        <span className={cn(
                          "mt-1.5 size-1.5 shrink-0 rounded-full",
                          item.tone === "success" && "bg-success",
                          item.tone === "warn" && "bg-warning",
                          item.tone === "info" && "bg-muted-foreground/60",
                        )} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground/90">{item.label}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{item.detail}</p>
                        </div>
                      </div>
                    )) : (
                      <p className="rounded-[5px] border border-dashed border-border/60 bg-ink/[0.03] p-3 text-xs text-muted-foreground">
                        Translation and review stages appear here as they happen.
                      </p>
                    )}
                    <div ref={activityEnd} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <CommunityForm kind="report" title={file?.name || ""} />
              {readyDownload && <Button variant="outline" onClick={downloadBilingual}>Download Sinhala + English SRT</Button>}
            </div>
            <Card id="sn-studio" className="scroll-mt-36 border-border">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-sm">Subtitle studio</CardTitle>
                      <Badge variant="outline" className="border-border/80 text-[9px] tracking-[0.12em] text-muted-foreground">COMPARE · EDIT</Badge>
                    </div>
                    <CardDescription className="mt-1 max-w-[42ch] truncate font-mono text-[11px]" title={file?.name || ""}>
                      {file?.name || "No file selected"}
                    </CardDescription>
                  </div>
                  {readyDownload && (
                    <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={downloadTranslatedFile}>
                      <Download className="size-3.5" />Download .{readyDownload.format.toUpperCase()}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Tabs
                  value={tab}
                  onValueChange={value => { setTab(value as "source" | "translated" | "compare"); setEditingCue(null); setSceneIndex(0); }}
                >
                  <TabsList className="h-9 w-full justify-start gap-1 bg-background/50 p-1 sm:w-auto">
                    <TabsTrigger value="source" className="h-7 flex-1 px-2 text-[11px] sm:flex-none sm:px-3 sm:text-xs">
                      <span className="sm:hidden">English</span>
                      <span className="hidden sm:inline">English source</span>
                    </TabsTrigger>
                    <TabsTrigger value="translated" className="h-7 flex-1 px-2 text-[11px] sm:flex-none sm:px-3 sm:text-xs">
                      <span className="sm:hidden">Sinhala</span>
                      <span className="hidden sm:inline">Sinhala output</span>
                    </TabsTrigger>
                    <TabsTrigger value="compare" className="h-7 flex-1 px-2 text-[11px] sm:flex-none sm:px-3 sm:text-xs">
                      <span className="sm:hidden">Compare</span>
                      <span className="hidden sm:inline">Side by side</span>
                    </TabsTrigger>
                  </TabsList>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        type="search"
                        aria-label="Search subtitles"
                        placeholder="Search English or Sinhala dialogue…"
                        value={cueSearch}
                        onChange={e => { setCueSearch(e.target.value); setEditingCue(null); }}
                        className="h-9 pl-8 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label htmlFor="sn-jump-number" className="whitespace-nowrap text-[11px] text-muted-foreground">Go to #</Label>
                      <Input
                        id="sn-jump-number"
                        type="number"
                        min={1}
                        step={1}
                        placeholder="100"
                        value={jumpNumber}
                        onChange={e => setJumpNumber(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") jumpToCue(); }}
                        className="h-9 w-20 text-xs"
                      />
                      <Button variant="outline" size="sm" className="h-9" onClick={jumpToCue}>Go</Button>
                    </div>
                  </div>

                  {previewNotice && <p role="status" className="text-[11px] text-muted-foreground">{previewNotice}</p>}

                  {(["source", "translated", "compare"] as const).map(mode => (
                    <TabsContent key={mode} value={mode} className="mt-2">
                      <div
                        ref={mode === tab ? previewViewport : null}
                        tabIndex={0} aria-label={`${mode} subtitle editor`}
                        className={cn("subnexa-editor-scroll h-[400px] rounded-[5px] border border-border/60 bg-ink/[0.03] p-3", mode === "compare" && "h-[460px]")}
                      >
                        {renderCues()}
                      </div>
                    </TabsContent>
                  ))}
                </Tabs>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>{visibleIndices.length} of {cues.length} subtitles {cueSearch ? "matched" : "shown"}</span>
                  <span className="font-mono">UTF-8 · {tab === "source" ? "SRT" : (readyDownload?.format || "SRT").toUpperCase()}</span>
                </div>

                {canEditSource && (
                  <div className="space-y-2 rounded-[5px] border border-border/60 bg-ink/[0.03] p-3">
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="sn-shift-seconds" className="text-[11px] text-muted-foreground">Shift timing (seconds)</Label>
                        <Input id="sn-shift-seconds" type="number" step="0.1" inputMode="decimal" placeholder="e.g. 2.5 or -1.2" value={shiftSeconds} onChange={e => setShiftSeconds(e.target.value)} className="h-8 w-36 text-xs" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="sn-shift-from" className="text-[11px] text-muted-foreground">From # (optional)</Label>
                        <Input id="sn-shift-from" type="number" min={1} inputMode="numeric" placeholder="all" value={shiftFrom} onChange={e => setShiftFrom(e.target.value)} className="h-8 w-24 text-xs" />
                      </div>
                      <Button size="sm" className="h-8 text-[11px]" onClick={applyShift}>Apply shift</Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-[11px]" onClick={undoSourceEdit} disabled={!sourceUndo.length}>
                        <RotateCcw className="size-3" />Undo
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-[11px]" onClick={downloadEditedEnglish} disabled={!sourceDirty}>
                        <Download className="size-3" />Download edited English
                      </Button>
                    </div>
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      Edit or delete English lines below before translating. The edited file is what gets translated. Changing the English starts a fresh translation, so earlier saved progress is not reused.
                    </p>
                  </div>
                )}

                {readyDownload && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                    <span>{editedIndices.length} manual edit(s)</span>
                    {editedIndices.length > 0 && (
                      <Button variant="outline" size="xs" className="h-6 gap-1 text-[10px]" onClick={restoreAiOutput}>
                        <RotateCcw className="size-3" />Restore original AI output
                      </Button>
                    )}
                  </div>
                )}

                <Collapsible open={cinemaOpen} onOpenChange={setCinemaOpen} className="rounded-[5px] border border-border/60 bg-ink/[0.03]">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left">
                      <span className="flex items-center gap-2 text-xs font-medium"><Film className="size-3.5 text-primary" />Cinematic subtitle preview</span>
                      <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        Simulated screen · no video
                        <ChevronDown className={cn("size-3.5 transition-transform", cinemaOpen && "rotate-180")} />
                      </span>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="space-y-2 px-3 pb-3">
                      <div className="cinema-screen flex aspect-video min-h-[170px] flex-col items-center justify-end rounded-[5px] px-6 pb-5 text-center">
                        {sceneIsCredit && readyDownload?.format === "ass"
                          ? <div className="flex flex-wrap items-center justify-center gap-2 text-base font-semibold text-white sm:text-xl"><span>Sinhala Sub</span><strong className="text-primary">Generated by SubNexa AI</strong></div>
                          : <p lang={tab === "source" ? "en" : "si"} className="max-w-xl whitespace-pre-wrap text-sm font-semibold leading-relaxed text-white sm:text-lg">{sceneCue?.text || "Choose a subtitle line using Cinema preview."}</p>}
                      </div>
                      <p className="text-[10px] leading-relaxed text-muted-foreground">Visual approximation only. Actual subtitle colors depend on the video player.</p>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </CardContent>
            </Card>

            {readyDownload && !translating && !isError && (
              <div ref={readyCardRef}>
                <Card className="border-success/30 bg-linear-to-br from-success/10 via-card to-card backdrop-blur-sm">
                  <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success/15 text-success ring-1 ring-success/30">
                        <CheckCircle2 className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <CardTitle className="text-sm">{interruption ? "Your draft is ready" : "Your file is ready"}</CardTitle>
                        <p className="mt-1 text-xs text-muted-foreground">{interruption ? "Partial Sinhala SRT. Nothing downloads until you click." : "Translation finished. Nothing downloads until you click."}</p>
                        <p className="mt-2 truncate font-mono text-[11px] text-foreground/80">{readyDownload.filename}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {editedIndices.length > 0 ? `${editedIndices.length} manually edited line(s) included · ` : ""}
                          {readyDownload.creditRequested
                            ? readyDownload.creditAdded ? "SubNexa AI credits included" : "Credits unavailable"
                            : "Partial draft"} · {readyDownload.format.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <Button size="lg" className="h-10 shrink-0 gap-2 self-start sm:self-auto" onClick={downloadTranslatedFile}>
                      <ArrowDownToLine className="size-4" />{interruption ? "Download draft SRT" : "Download subtitles"}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>

        <span id="sn-features" className="block scroll-mt-24" aria-hidden />
        <Card id="sn-glossary" className="mt-5 scroll-mt-24 border-border">
          <Collapsible open={glossaryOpen} onOpenChange={setGlossaryOpen}>
            <CollapsibleTrigger asChild>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-6 py-5 text-left">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[5px] border border-border bg-ink/[0.04] text-primary">
                    <Lock className="size-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Glossary protection</span>
                      <Badge variant="outline" className="h-4 border-border/80 px-1.5 text-[9px] text-muted-foreground">{glossaryRules.length}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">Keep character names, fictional items and places intact.</p>
                  </div>
                </div>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", glossaryOpen && "rotate-180")} />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="space-y-6 border-t border-border/60 px-6 py-6">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Control how character names, fictional items and places survive the AI translation.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <Label className="text-xs text-muted-foreground">Rule groups — click to turn on/off (200 active terms max)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {[...Object.keys(GLOSSARY_PRESETS), CUSTOM].map(name => (
                      <Button key={name} variant={glossaryGroups.enabled.includes(name) ? "default" : "outline"}
                        size="sm" className="h-7 gap-1 text-[11px]" aria-pressed={glossaryGroups.enabled.includes(name)}
                        disabled={loading || !glossaryReady || !glossaryGroups.groups[name]?.length}
                        onClick={() => {
                          try {
                            const enabled = !glossaryGroups.enabled.includes(name);
                            applyGlossaryGroups(toggleGroup(glossaryGroups, name), `${name} ${enabled ? "enabled" : "disabled"}.`);
                          } catch (err) { setGlossaryNotice(err instanceof Error ? err.message : "Cannot toggle rules."); }
                        }}>
                        {glossaryGroups.enabled.includes(name) ? "✓" : "+"} {name} ({glossaryGroups.groups[name]?.length ?? 0})
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="glossary-source" className="text-[11px]">English term</Label>
                    <Input
                      id="glossary-source"
                      value={glossaryDraft.source}
                      disabled={loading}
                      maxLength={100}
                      placeholder="Tony Stark"
                      onChange={e => setGlossaryDraft({ ...glossaryDraft, source: e.target.value })}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Rule</Label>
                    <FrioSelect
                      value={glossaryDraft.mode}
                      disabled={loading}
                      onChange={value => setGlossaryDraft({ ...glossaryDraft, mode: value as GlossaryMode })}
                      ariaLabel="Glossary rule"
                      className="w-full"
                      triggerClassName="h-9 w-full justify-between"
                      options={[
                        { value: "never_translate", label: "Never translate" },
                        { value: "custom_translation", label: "Custom Sinhala translation" },
                      ]}
                    />
                  </div>
                  {glossaryDraft.mode === "custom_translation" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="glossary-target" className="text-[11px]">Sinhala replacement</Label>
                      <Input
                        id="glossary-target"
                        lang="si"
                        value={glossaryDraft.target}
                        disabled={loading}
                        maxLength={120}
                        placeholder="ටෝනි ස්ටාර්ක්"
                        onChange={e => setGlossaryDraft({ ...glossaryDraft, target: e.target.value })}
                        className="h-9"
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <Checkbox
                      id="glossary-case"
                      disabled={loading}
                      checked={glossaryDraft.case_sensitive}
                      onCheckedChange={value => setGlossaryDraft({ ...glossaryDraft, case_sensitive: value === true })}
                    />
                    <Label htmlFor="glossary-case" className="text-[11px] font-normal text-muted-foreground">Case-sensitive match</Label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" className="h-8" disabled={loading} onClick={() => { saveGlossaryRule(); resetTranslationResult(); }}>
                    {editing ? "Save changes" : "Add glossary rule"}
                  </Button>
                  {editing && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() => { setEditingRule(null); setGlossaryDraft({ source: "", target: "", mode: "never_translate", case_sensitive: false }); }}
                    >
                      Cancel edit
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => exportGlossary("json")}>
                    <FileJson className="size-3.5" />JSON
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => exportGlossary("csv")}>
                    <FileSpreadsheet className="size-3.5" />CSV
                  </Button>
                  <Label htmlFor="glossary-import" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 cursor-pointer gap-1")}>
                    <Upload className="size-3.5" />Import
                  </Label>
                  <input
                    id="glossary-import"
                    type="file"
                    disabled={loading}
                    accept=".json,.csv"
                    className="sr-only"
                    onChange={e => { void importGlossary(e.target.files?.[0] || null).then(() => resetTranslationResult()); e.target.value = ""; }}
                  />
                </div>

                {glossaryNotice && (
                  <p role="status" className="rounded-[5px] border border-success/25 bg-success/10 px-3 py-2 text-[11px] text-success">{glossaryNotice}</p>
                )}

                <div className="flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-xs font-medium">Active terms <span className="text-muted-foreground">({glossaryRules.length})</span></h3>
                  <div className="relative sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Search glossary"
                      type="search"
                      placeholder="Search names or replacements"
                      value={glossarySearch}
                      onChange={e => setGlossarySearch(e.target.value)}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>

                <div className="cue-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {visibleGlossary.length ? visibleGlossary.map(({ rule: r, index: i }) => (
                    <div key={`${r.source}:${i}`} className="flex items-center justify-between gap-3 rounded-[5px] border border-border/50 bg-ink/[0.04] px-3 py-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <strong className="font-medium">{r.source}</strong>
                        <ArrowRight className="size-3 text-muted-foreground" />
                        <span lang="si" className="text-muted-foreground">{r.mode === "never_translate" ? "Keep original" : r.target}</span>
                        {r.case_sensitive && <Badge variant="outline" className="h-4 border-border px-1.5 text-[9px] font-normal text-muted-foreground">Case sensitive</Badge>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button variant="ghost" size="xs" className="h-6 px-2 text-[10px]" disabled={loading} onClick={() => { setEditingRule(i); setGlossaryDraft({ ...r }); }}>Edit</Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="h-6 px-2 text-destructive hover:text-destructive"
                          disabled={loading}
                          aria-label={`Remove ${r.source}`}
                          onClick={() => { applyGlossaryGroups(deleteRule(glossaryGroups, r.source), `Deleted ${r.source}.`); }}
                        >
                          <Trash2 className="size-3" /><span className="text-[10px]">Delete</span>
                        </Button>
                      </div>
                    </div>
                  )) : (
                    <p className="rounded-[5px] border border-dashed border-border/60 bg-ink/[0.03] p-3 text-xs text-muted-foreground">
                      {glossaryRules.length ? "No matching terms." : "No active rules. Enable a group above or add a custom rule."}
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <div>
                    <h3 className="text-xs font-medium">Glossary playground</h3>
                    <p className="mt-1 text-[11px] text-muted-foreground">Preview protected tokens and restored names without using translation credits.</p>
                  </div>
                  <Textarea
                    rows={3}
                    value={playgroundInput}
                    maxLength={10000}
                    aria-label="Glossary playground text"
                    onChange={e => setPlaygroundInput(e.target.value)}
                    className="text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="h-8 gap-1" disabled={playgroundLoading} onClick={() => void runGlossaryPreview()}>
                      {playgroundLoading ? <><Loader2 className="size-3.5 animate-spin" />Checking…</> : <><Play className="size-3.5" />Preview protection</>}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      onClick={() => {
                        const snippet = `import json\nfrom glossary_engine import parse_glossary, mask_batch, restore_line\n\nrules = parse_glossary(json.loads(${JSON.stringify(JSON.stringify(glossaryRules))}))\nenglish = ["Tony Stark activated the Arc Reactor."]\nmasked, token_maps = mask_batch(english, rules)\n# Send masked text through the existing translation and review pipeline.\n# result = [translated_text]\n# final = [restore_line(text, mapping) for text, mapping in zip(result, token_maps)]`;
                        void navigator.clipboard.writeText(snippet).then(() => { setGlossaryNotice("Python integration example copied."); toast.success("Python snippet copied"); }).catch(() => setGlossaryNotice("Clipboard unavailable."));
                      }}
                    >
                      <Copy className="size-3.5" />Python snippet
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      onClick={() => {
                        const snippet = `const glossary = ${JSON.stringify(glossaryRules, null, 2)};\nconst form = new FormData();\nform.append("file", selectedSrtFile);\nform.append("style", "natural");\nform.append("glossary", JSON.stringify(glossary));\nform.append("output_format", "srt");\nform.append("opening_credit", "true");\nconst response = await fetch("${API}/translate-srt-stream", { method: "POST", body: form });`;
                        void navigator.clipboard.writeText(snippet).then(() => { setGlossaryNotice("JavaScript API example copied."); toast.success("JavaScript snippet copied"); }).catch(() => setGlossaryNotice("Clipboard unavailable."));
                      }}
                    >
                      <Copy className="size-3.5" />JS snippet
                    </Button>
                  </div>
                  {playgroundResult && (
                    <div className="space-y-2 rounded-[5px] border border-border/60 bg-ink/[0.04] p-3">
                      <p className="text-[11px] text-muted-foreground">Masked before Gemini</p>
                      <code className="block break-words font-mono text-[11px] text-foreground/90">{playgroundResult.masked}</code>
                      <p className="text-[11px] text-muted-foreground">Restored demonstration (not AI translated)</p>
                      <code className="block break-words font-mono text-[11px] text-foreground/90">{playgroundResult.restored_example}</code>
                      {playgroundResult.replacements.map((replacement, index) => (
                        <small key={index} className="block break-words text-[10px] text-muted-foreground">{replacement.placeholder} → {replacement.restored}</small>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </Card>

      </main>
        <SiteFooter />
      </div>
      )}

      {startNotice && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="sn-start-notice-title">
          <div className="w-full max-w-sm rounded-[8px] border border-[var(--next-gray-400)] bg-[var(--next-gray-200)] p-5 text-center shadow-2xl">
            <Pause className="mx-auto mb-3 size-5 text-muted-foreground" />
            <p id="sn-start-notice-title" className="text-sm font-medium">Translation started · පරිවර්තනය ආරම්භ විය</p>
            <p className="mt-3 text-xs leading-relaxed">If translation auto paused, Please click Resume Translation.</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">පරිවර්තනය ස්වයංක්‍රීයව නතර වුණොත්, කරුණාකර Resume Translation ඔබන්න.</p>
            <Button size="sm" className="mt-4 h-8 text-xs" onClick={() => setStartNotice(false)}>Got it</Button>
          </div>
        </div>
      )}

      {signedIn && readyDownload && !readyCardVisible && !translating && !isError && (
        <div className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-3 rounded-[5px] border border-success/30 bg-[var(--next-gray-200)] p-3 shadow-2xl sm:bottom-5 sm:left-auto sm:right-5 sm:w-[min(460px,calc(100vw-2.5rem))]">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-success" />
            <div className="min-w-0">
              <p className="text-xs font-medium">Your file is ready</p>
              <p className="truncate text-[10px] text-muted-foreground">
                {editedIndices.length ? `${editedIndices.length} edited · ` : ""}{readyDownload.filename}
              </p>
            </div>
          </div>
          <Button size="sm" className="h-8 shrink-0 gap-1 text-xs" onClick={downloadTranslatedFile}>
            <Download className="size-3.5" />Download
          </Button>
        </div>
      )}
    </div>
  );
}



// SubNexa V4.0 subtitle helpers included here to avoid missing-module errors.
/** Pure subtitle preview/editing utilities. No AI calls and no timestamp rewriting. */
type StudioFormat = "srt" | "ass";
type StudioCue = {
  number: string;
  start: string;
  end: string;
  time: string;
  text: string;
};

const SRT_BREAK = /\r?\n[\t ]*\r?\n/;

function parseSrtStudio(text: string): StudioCue[] {
  if (!text.trim()) return [];
  return text.replace(/^\uFEFF/, "").split(SRT_BREAK).flatMap(block => {
    const lines = block.split(/\r?\n/);
    const idx = lines.findIndex(line => line.includes("-->"));
    if (idx < 0 || idx >= lines.length - 1) return [];
    const times = lines[idx].split(/\s*-->\s*/);
    if (times.length !== 2) return [];
    const number = idx ? lines[0].trim() : String(1);
    return [{ number, start: times[0], end: times[1], time: `${times[0]} → ${times[1]}`, text: lines.slice(idx + 1).join("\n").trimEnd() }];
  });
}

function splitAssFields(value: string, fields: number): string[] {
  const output: string[] = [];
  let rest = value;
  for (let i = 0; i < fields - 1; i++) {
    const cut = rest.indexOf(",");
    if (cut < 0) return [];
    output.push(rest.slice(0, cut));
    rest = rest.slice(cut + 1);
  }
  output.push(rest);
  return output;
}

function parseAssStudio(text: string): StudioCue[] {
  const cues: StudioCue[] = [];
  let inEvents = false;
  let fields = ["Layer", "Start", "End", "Style", "Name", "MarginL", "MarginR", "MarginV", "Effect", "Text"];
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) inEvents = /^\s*\[Events\]/i.test(line);
    if (!inEvents) continue;
    if (/^Format:\s*/i.test(line)) fields = line.replace(/^Format:\s*/i, "").split(",").map(x => x.trim());
    if (!/^Dialogue:\s*/i.test(line)) continue;
    const parts = splitAssFields(line.replace(/^Dialogue:\s*/i, ""), fields.length);
    if (parts.length !== fields.length) continue;
    const start = parts[fields.indexOf("Start")]?.trim() ?? "";
    const end = parts[fields.indexOf("End")]?.trim() ?? "";
    const raw = parts[fields.indexOf("Text")] ?? "";
    if (!start || !end) continue;
    cues.push({ number: String(cues.length + 1), start, end, time: `${start} → ${end}`,
      text: raw.replace(/\{[^}]*\}/g, "").replace(/\\[Nn]/g, "\n").replace(/\\h/g, " ") });
  }
  return cues;
}

function parseStudioCues(text: string, format: StudioFormat): StudioCue[] {
  return format === "ass" ? parseAssStudio(text) : parseSrtStudio(text);
}

/** A formatted timestamp key for matching source cues to translated cues. */
function timeKey(time: string): number | null {
  const match = time.trim().match(/^(\d+):(\d\d):(\d\d)[.,](\d{1,3})$/);
  if (!match) return null;
  const [, h, m, s, frac] = match;
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(frac.padEnd(3, "0"));
}

function findSourceMatch(cue: StudioCue, sources: StudioCue[]): StudioCue | undefined {
  const start = timeKey(cue.start);
  const end = timeKey(cue.end);
  if (start === null || end === null) return undefined;
  return sources.find(src => {
    const srcStart = timeKey(src.start);
    const srcEnd = timeKey(src.end);
    return srcStart !== null && srcEnd !== null && Math.abs(srcStart - start) <= 10 && Math.abs(srcEnd - end) <= 10;
  });
}

function replaceStudioCue(content: string, format: StudioFormat, cueIndex: number, replacement: string): string {
  if (!Number.isInteger(cueIndex) || cueIndex < 0) throw new Error("Invalid subtitle number.");
  const edited = replacement.replace(/\r\n?/g, "\n").trim();
  if (!edited || edited.length > 600 || /\n\s*\n|-->/.test(edited)) {
    throw new Error("Enter subtitle text (up to 600 characters) without blank lines or timestamps.");
  }
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  if (format === "srt") {
    const separator = /\r?\n[\t ]*\r?\n/;
    const blocks = content.split(separator);
    let ordinal = 0;
    let found = false;
    const output = blocks.map(block => {
      const lines = block.split(/\r?\n/);
      const t = lines.findIndex(line => line.includes("-->"));
      if (t < 0 || t === lines.length - 1) return block;
      if (ordinal++ !== cueIndex) return block;
      found = true;
      return [...lines.slice(0, t + 1), ...edited.split("\n")].join(newline);
    });
    if (!found) throw new Error("Subtitle line was not found.");
    return output.join(newline + newline);
  }
  let inEvents = false;
  let ordinal = 0;
  let found = false;
  let fields = ["Layer", "Start", "End", "Style", "Name", "MarginL", "MarginR", "MarginV", "Effect", "Text"];
  const output = content.split(/\r?\n/).map(line => {
    if (/^\s*\[/.test(line)) inEvents = /^\s*\[Events\]/i.test(line);
    if (!inEvents) return line;
    if (/^Format:\s*/i.test(line)) {
      fields = line.replace(/^Format:\s*/i, "").split(",").map(x => x.trim());
      return line;
    }
    if (!/^Dialogue:\s*/i.test(line)) return line;
    const prefix = line.match(/^Dialogue:\s*/i)?.[0] ?? "Dialogue: ";
    const parts = splitAssFields(line.slice(prefix.length), fields.length);
    if (parts.length !== fields.length) return line;
    if (ordinal++ !== cueIndex) return line;
    const textIndex = fields.indexOf("Text");
    if (textIndex < 0) throw new Error("ASS text field was not found.");
    found = true;
    // Edited dialogue is plain text; preserve existing styles and every other event line.
    parts[textIndex] = edited.replace(/[{}]/g, "").replace(/\\[Nnh]/g, " ").replace(/\n/g, "\\N");
    return prefix + parts.join(",");
  });
  if (!found) throw new Error("Subtitle line was not found.");
  return output.join(newline);
}

/** Delete one SRT cue (by ordinal) and renumber the rest. Timestamps of other cues are untouched. */
function deleteStudioCue(content: string, cueIndex: number): string {
  if (!Number.isInteger(cueIndex) || cueIndex < 0) throw new Error("Invalid subtitle number.");
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const blocks = content.replace(/^\uFEFF/, "").split(/\r?\n[\t ]*\r?\n/);
  let ordinal = 0;
  let number = 0;
  let found = false;
  const kept: string[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const t = lines.findIndex(line => line.includes("-->"));
    if (t < 0 || t === lines.length - 1) { if (block.trim()) kept.push(block); continue; }
    if (ordinal++ === cueIndex) { found = true; continue; }
    number++;
    kept.push([String(number), ...lines.slice(t)].join(newline));
  }
  if (!found) throw new Error("Subtitle line was not found.");
  return kept.join(newline + newline).replace(/\s+$/, "") + newline;
}

/** Shift SRT cue timings by offsetMs, starting at cue ordinal fromIndex. Text is untouched. */
function shiftStudioTimes(content: string, offsetMs: number, fromIndex = 0): string {
  if (!Number.isInteger(offsetMs) || offsetMs === 0) throw new Error("Enter a non-zero shift in seconds, for example 2.5 or -1.2.");
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const stamp = /(\d+):(\d\d):(\d\d)([.,])(\d{1,3})/g;
  const shiftLine = (line: string) => line.replace(stamp, (_m, h, m, sec, sep, frac) => {
    const ms = ((Number(h) * 60 + Number(m)) * 60 + Number(sec)) * 1000 + Number(String(frac).padEnd(3, "0")) + offsetMs;
    if (ms < 0) throw new Error("This shift would move a subtitle before 00:00:00. Use a smaller negative value or start from a later subtitle.");
    const total = Math.floor(ms / 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}${sep}${String(ms % 1000).padStart(3, "0")}`;
  });
  let ordinal = 0;
  const blocks = content.replace(/^\uFEFF/, "").split(/\r?\n[\t ]*\r?\n/).map(block => {
    const lines = block.split(/\r?\n/);
    const t = lines.findIndex(line => line.includes("-->"));
    if (t < 0 || t === lines.length - 1) return block;
    if (ordinal++ < fromIndex) return block;
    lines[t] = shiftLine(lines[t]);
    return lines.join(newline);
  });
  return blocks.join(newline + newline);
}
