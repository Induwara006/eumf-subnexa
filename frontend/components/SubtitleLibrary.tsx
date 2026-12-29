"use client";
import CommunitySubtitleUpload from "./CommunitySubtitleUpload";
import EnglishFallback from "./EnglishFallback";
import { ensureAdminProof, adminProofHeaders, clearAdminProof, clearAdminSession, markAdminSession } from "@/lib/admin-proof";
import Link from "next/link";
import { filmPath } from "@/lib/library-slug";
import { episodeNumber as episodeNo, episodePath } from "@/lib/library-episode";
import CommunityForm from "./CommunityForm";

import { useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Lock, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FrioSelect } from "@/components/ui/frio-dropdown";
import { LibraryRows, type LibraryRow } from "./LibraryRows";

type PosterMatch = { id: number; type: string; title: string; year: string; poster_url: string };

type LibraryItem = {
  id: string | number;
  title: string;
  year: string;
  genre?: string | null;
  language: string;
  format: "srt" | "ass";
  downloads: number;
  poster_url: string | null;
  download_url: string;
  translated_by?: string | null;
  kind?: "movie" | "season";
  season_key?: string | null;
  season_slug?: string | null;
  series_title?: string | null;
  season_number?: number | null;
  episode_number?: number | null;
  episode_count?: number;
  file_count?: number;
};

function Poster({ item, api }: { item: LibraryItem; api: string }) {
  const [failed, setFailed] = useState(false);
  if (!item.poster_url || failed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-sand to-sand-strong p-3 text-center">
        <Film className="size-8 text-ink/40" />
        <span className="text-xs font-semibold text-ink/70">{item.title}</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${api}${item.poster_url}`}
      alt={`${item.title} poster`}
      loading="lazy"
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
    />
  );
}

/** Search bar + poster grid + owner tools. Used by the popup and by the /library page. */
// SUBNEXA_LIBRARY_RESTORE_V1: coming back from a film or series page restores the library as it was.
type LibrarySnapshot = {
  key: string; at: number; items: LibraryItem[]; total: number; catalogAll: boolean; tmdbGenres: Record<string, string[]>;
  query: string; filterYear: string; filterLanguage: string; filterGenre: string; filterType: "" | "movie" | "series";
  sortBy: string; offset: number; showAll: boolean; genreView: string; scrollY: number;
};
const SNAPSHOT_KEY = "subnexa-library-v1";
const SNAPSHOT_TTL = 10 * 60 * 1000;
let memorySnapshot: LibrarySnapshot | null = null;
function readSnapshot(): LibrarySnapshot | null {
  try {
    const snap = memorySnapshot ?? (JSON.parse(sessionStorage.getItem(SNAPSHOT_KEY) || "null") as LibrarySnapshot | null);
    return snap && Date.now() - snap.at < SNAPSHOT_TTL ? snap : null;
  } catch { return null; }
}
function writeSnapshot(snap: LibrarySnapshot) {
  memorySnapshot = snap;
  try { sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap)); } catch { /* storage full or blocked: memory copy still works */ }
}

export function LibraryBrowser({ api: translationApi, autoFocus = false, seasonKey, variant = "page" }: { api: string; autoFocus?: boolean; seasonKey?: string; variant?: "page" | "popup" }) {
  const focusSearch = autoFocus || (variant === "page" && !seasonKey);
  // Keep the existing caller prop compatible; library requests use Vercel.
  void translationApi;
  const api = "/api";
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [seasonInfo, setSeasonInfo] = useState<{series_title: string; season_number: number; year: string; episode_count: number} | null>(null);
  const [seasonNumber, setSeasonNumber] = useState("");
  const [episodeNumber, setEpisodeNumber] = useState("");
  const [query, setQuery] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const [filterGenre, setFilterGenre] = useState("");
  const [filterLanguage, setFilterLanguage] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [filterType, setFilterType] = useState<"" | "movie" | "series">("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [knownGenres, setKnownGenres] = useState<string[]>([]);
  const [genreView, setGenreView] = useState("");
  const [catalogAll, setCatalogAll] = useState(false);
  const [tmdbGenres, setTmdbGenres] = useState<Record<string, string[]>>({});
  const [knownLanguages, setKnownLanguages] = useState<string[]>([]);
  // Library page layout: search first, request box only after "Request your subtitle".
  // The popup inside the studio and the season pages keep their old layout.
  const pageMode = variant === "page" && !seasonKey;
  const [showRequest, setShowRequest] = useState(false);
  const requestRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Old links to /library#community-request still open the request box.
    if (pageMode && window.location.hash === "#community-request") setShowRequest(true);
  }, [pageMode]);

  // The search box sits below the page heading. After a full page load the browser scrolls to it because
  // of autoFocus, but when /library is opened from another page Next.js resets the scroll to the top
  // afterwards, so the search box ends up off screen. Bring it into view in that case.
  const searchSectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pageMode || window.location.hash) return;
    const timer = window.setTimeout(() => {
      const box = searchSectionRef.current?.getBoundingClientRect();
      if (!box) return;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      if (box.top < 0 || box.bottom > viewport) {
        searchSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [pageMode]);
  const openRequest = () => {
    setShowRequest(true);
    window.setTimeout(() => requestRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  useEffect(() => {
    const refresh = () => setReloadTick(tick => tick + 1);
    window.addEventListener("subnexa-library-updated", refresh);
    return () => window.removeEventListener("subnexa-library-updated", refresh);
  }, []);

  // Restricted area (upload / delete). The password is kept only in memory and is
  // checked by the server before any upload tools are shown.
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [ownerKey, setOwnerKey] = useState("");
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [genre, setGenre] = useState("");
  const [subFile, setSubFile] = useState<File | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterLink, setPosterLink] = useState("");
  const [posterPreview, setPosterPreview] = useState("");
  const [posterError, setPosterError] = useState("");
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterMatches, setPosterMatches] = useState<PosterMatch[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [selectedTitle, setSelectedTitle] = useState("");
  const posterRequest = useRef<AbortController | null>(null);
  const posterInput = useRef<HTMLInputElement>(null);
  const subInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!posterFile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPosterPreview(""); return;
    }
    const url = URL.createObjectURL(posterFile);
    setPosterPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [posterFile]);
  useEffect(() => () => posterRequest.current?.abort(), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPosterMatches([]); setSearchMessage(""); setSearchBusy(false);
    if (!unlocked || !ownerOpen || title.trim().length < 2 || title === selectedTitle) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchBusy(true);
      try {
        const response = await fetch(`/api/library/posters/search?q=${encodeURIComponent(title.trim())}`, {
          headers: { ...adminProofHeaders(ownerKey) }, signal: controller.signal, cache: "no-store"
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Poster search failed.");
        if (!controller.signal.aborted) {
          setPosterMatches(data.results || []);
          if (!data.results?.length) setSearchMessage("No poster matches. Try another title or add an image below.");
        }
      } catch (error) {
        if (!controller.signal.aborted) setSearchMessage(error instanceof Error ? error.message : "Poster search failed.");
      } finally { if (!controller.signal.aborted) setSearchBusy(false); }
    }, 600);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [title, ownerKey, unlocked, ownerOpen, selectedTitle]);

  function choosePoster(file: File | null) {
    if (!file) return;
    posterRequest.current?.abort(); setPosterBusy(false);
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setPosterError("Choose a JPG, PNG or WebP image."); return; }
    if (file.size > 2 * 1024 * 1024) { setPosterError("Poster is larger than 2 MB."); return; }
    setPosterFile(file); setPosterError("");
  }
  async function importPoster(url: string, match?: PosterMatch) {
    posterRequest.current?.abort();
    const controller = new AbortController(); posterRequest.current = controller;
    setPosterBusy(true); setPosterError("");
    try {
      const response = await fetch("/api/library/poster/import", { method: "POST",
        headers: { "Content-Type": "application/json", ...adminProofHeaders(ownerKey) },
        body: JSON.stringify({ url }), signal: controller.signal });
      if (!response.ok) { const data = await response.json(); throw new Error(data.detail || "Image import failed."); }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
      setPosterFile(new File([blob], `poster.${ext}`, { type: blob.type }));
      setPosterLink("");
      if (posterInput.current) posterInput.current.value = "";
      if (match) { setSelectedTitle(match.title); setTitle(match.title.slice(0,120)); setYear(match.year); setPosterMatches([]); }
    } catch (error) {
      if (!controller.signal.aborted) setPosterError(error instanceof Error ? error.message : "Could not import image.");
    } finally { if (!controller.signal.aborted) setPosterBusy(false); }
  }
  function clearPoster() {
    posterRequest.current?.abort(); setPosterBusy(false); setPosterFile(null); setPosterLink(""); setPosterError("");
    if (posterInput.current) posterInput.current.value = "";
  }
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // When a search finishes and the results sit below the visible area (search box + phone keyboard
  // fill the screen), bring the results into view.
  const resultsRef = useRef<HTMLDivElement>(null);
  const wasLoading = useRef(false);
  const paramKey = JSON.stringify([query.trim(), filterYear, filterLanguage, filterGenre, filterType, sortBy, offset]);
  const skipKey = useRef("");
  useEffect(() => {
    if (!pageMode || seasonKey) return;
    const snap = readSnapshot();
    if (!snap) return;
    skipKey.current = snap.key;
    setQuery(snap.query); setFilterYear(snap.filterYear); setFilterLanguage(snap.filterLanguage); setFilterGenre(snap.filterGenre);
    setFilterType(snap.filterType); setSortBy(snap.sortBy); setOffset(snap.offset); setShowAll(snap.showAll); setGenreView(snap.genreView);
    setItems(snap.items); setTotal(snap.total); setCatalogAll(snap.catalogAll); setTmdbGenres(snap.tmdbGenres); setLoading(false);
    // Next scrolls a new page to the top after it mounts, so put the scroll position back a few times.
    if (snap.scrollY > 0) [0, 120, 350, 700].forEach(ms => window.setTimeout(() => window.scrollTo(0, snap.scrollY), ms));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!pageMode || seasonKey || loading || !items.length) return;
    writeSnapshot({ key: paramKey, at: Date.now(), items, total, catalogAll, tmdbGenres, query, filterYear, filterLanguage, filterGenre, filterType, sortBy, offset, showAll, genreView, scrollY: memorySnapshot?.scrollY ?? 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, total, catalogAll, tmdbGenres, loading, showAll, genreView, paramKey]);
  useEffect(() => {
    if (!pageMode || seasonKey) return;
    // Next scrolls the next page to the top while this one is still mounted, so the position is
    // taken the moment a link is clicked and later scroll events are ignored for a moment.
    let leaving = false;
    let leavingTimer = 0;
    const onScroll = () => { if (memorySnapshot && !leaving) memorySnapshot.scrollY = window.scrollY; };
    const persist = () => { if (memorySnapshot) writeSnapshot(memorySnapshot); };
    const onLinkClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("a[href]") || !memorySnapshot) return;
      memorySnapshot.scrollY = window.scrollY;
      persist();
      leaving = true;
      window.clearTimeout(leavingTimer);
      leavingTimer = window.setTimeout(() => { leaving = false; }, 2000);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("scroll", onScroll); window.removeEventListener("pagehide", persist);
      document.removeEventListener("click", onLinkClick, true); window.clearTimeout(leavingTimer); persist();
    };
  }, [pageMode, seasonKey]);
  useEffect(() => {
    if (wasLoading.current && !loading && query.trim()) {
      const top = resultsRef.current?.getBoundingClientRect().top ?? 0;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      if (top > viewport * 0.6) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    wasLoading.current = loading;
  }, [loading, query]);

  useEffect(() => {
    if (skipKey.current && skipKey.current === paramKey) { skipKey.current = ""; return; } // just restored: already have this page
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const pageUrl = (off: number) => `${api}/library/${seasonKey ? `seasons/${seasonKey}` : "browse"}?q=${encodeURIComponent(query.trim())}&offset=${off}&year=${encodeURIComponent(filterYear)}&genre=${encodeURIComponent(filterGenre)}&language=${encodeURIComponent(filterLanguage)}&sort=${sortBy}`;
        const response = await fetch(pageUrl(offset), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Could not load the subtitle library.");
        const data = (await response.json()) as { items: LibraryItem[]; total: number; series_title: string; season_number: number; year: string; episode_count: number };
        // The library page loads the whole catalogue (up to 600 titles) so genre rows cover every film;
        // the type filter needs it too because the server cannot tell movies from series.
        const loadAll = !seasonKey && pageMode && !query.trim() && !filterYear && !filterGenre && !filterLanguage && sortBy === "newest" && offset === 0;
        if (!seasonKey && (filterType || loadAll)) {
          let all = data.items;
          for (let off = 60; all.length < data.total && off < 600; off += 60) {
            const next = await fetch(pageUrl(off), { signal: controller.signal, cache: "no-store" });
            if (!next.ok) throw new Error("Could not load the subtitle library.");
            all = all.concat(((await next.json()) as { items: LibraryItem[] }).items);
          }
          const kept = filterType ? all.filter(i => (filterType === "series") === (i.kind === "season")) : all;
          setCatalogAll(!filterType);
          setItems(kept);
          setTotal(kept.length);
          return;
        }
        setCatalogAll(false);
        setItems(data.items);
        setTotal(data.total);
        if (seasonKey) setSeasonInfo(data);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError((err as Error).message || "Could not load the subtitle library.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, api, reloadTick, offset, seasonKey, filterYear, filterLanguage, filterGenre, filterType, sortBy, pageMode]);

  function lockArea() {
    clearAdminSession();
    void fetch("/api/library/admin/logout", {method:"POST",cache:"no-store"}).catch(()=>{});
    posterRequest.current?.abort(); setPosterBusy(false);
    setUnlocked(false);
    setOwnerKey("");
    setNotice(null);
  }

  async function unlock() {
    if (!ownerKey || unlocking) return;
    setUnlocking(true);
    try { await ensureAdminProof(); } catch (err) { setUnlockError(err instanceof Error ? err.message : "Admin login verification failed"); setUnlocking(false); return; }
    setUnlockError("");
    try {
      const response = await fetch(`${api}/library/admin/check`, {
        method: "POST",
        headers: { ...adminProofHeaders(ownerKey) },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Could not verify the password.");
      clearAdminProof(); markAdminSession();
      setUnlocked(true);
      setNotice(null);
    } catch (err) {
      setUnlockError((err as Error).message || "Could not verify the password.");
    } finally {
      setUnlocking(false);
    }
  }

  async function uploadItem() {
    if (posterBusy || uploading) return;
    if (!unlocked || !title.trim() || !subFile) {
      setNotice({ ok: false, text: "A title and a subtitle file are required." });
      return;
    }
    const form = new FormData();
    form.append("title", title.trim());
    form.append("year", year.trim());
    form.append("genre", genre.trim());
    form.append("season_number", seasonNumber.trim());
    form.append("episode_number", episodeNumber.trim());
    form.append("subtitle", subFile);
    if (posterFile) form.append("poster_image", posterFile);
    setUploading(true);
    setNotice(null);
    try {
      const response = await fetch(`${api}/library/items`, {
        method: "POST",
        headers: { ...adminProofHeaders(ownerKey) },
        body: form,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 403) lockArea();
        throw new Error(data.detail || "Upload failed.");
      }
      setNotice({ ok: true, text: `Added ${data.title}.` });
      setTitle("");
      setYear("");
      setGenre("");
      setSeasonNumber(""); setEpisodeNumber("");
      setSubFile(null);
      clearPoster();
      setSelectedTitle("");
      if (subInput.current) subInput.current.value = "";
      setReloadTick(n => n + 1);
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message || "Upload failed." });
    } finally {
      setUploading(false);
    }
  }

  async function deleteItem(item: LibraryItem) {
    if (!unlocked) {
      setNotice({ ok: false, text: "Unlock the restricted area first." });
      return;
    }
    if (!window.confirm(`Delete "${item.title}" from the library?`)) return;
    try {
      const response = await fetch(`${api}/library/items/${item.id}`, {
        method: "DELETE",
        headers: { ...adminProofHeaders(ownerKey) },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 403) lockArea();
        throw new Error(data.detail || "Delete failed.");
      }
      setNotice({ ok: true, text: `Deleted ${item.title}.` });
      setReloadTick(n => n + 1);
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message || "Delete failed." });
    }
  }

  // SubNexa poster editor v1
  const [editingPoster, setEditingPoster] = useState<LibraryItem | null>(null);
  const [savingPoster, setSavingPoster] = useState(false);
  const [posterEditError, setPosterEditError] = useState("");
  const editorInput = useRef<HTMLInputElement>(null);
  async function saveExistingPoster(item: LibraryItem, file: File) {
    if (!unlocked || savingPoster) return;
    setSavingPoster(true); setPosterEditError("");
    try {
      const form = new FormData(); form.append("poster_image", file);
      const response = await fetch(`/api/library/items/${item.id}/poster`, {
        method: "PATCH", headers: { "X-Library-Admin-Key": ownerKey }, body: form
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Poster update failed.");
      setEditingPoster(null);
      setNotice({ ok: true, text: `Poster updated for ${item.title}.` });
      setReloadTick(n => n + 1);
      window.dispatchEvent(new Event("subnexa-library-updated"));
    } catch (err) {
      setPosterEditError(err instanceof Error ? err.message : "Poster update failed.");
    } finally { setSavingPoster(false); }
  }
  // SubNexa unified poster picker v3: discover/import an image, then use the existing authorized PATCH.
  const [seasonPosterEditing, setSeasonPosterEditing] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerResults, setPickerResults] = useState<PosterMatch[]>([]);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [pickerError, setPickerError] = useState("");
  async function searchPicker() {
    if (pickerQuery.trim().length < 2) { setPickerError("Enter at least two characters."); return; }
    setPickerBusy(true); setPickerError(""); setPickerResults([]);
    try {
      const response = await fetch(`/api/library/posters/search?q=${encodeURIComponent(pickerQuery.trim())}`,
        {headers:adminProofHeaders(ownerKey),cache:"no-store"});
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "TMDB search failed.");
      setPickerResults(Array.isArray(data.results) ? data.results : []);
      if (!data.results?.length) setPickerError("No matching poster found. Try another title or upload a file.");
    } catch (e) { setPickerError(e instanceof Error ? e.message : "TMDB search failed."); }
    finally { setPickerBusy(false); }
  }
  async function applyPickerUrl(url: string) {
    if (pickerBusy || savingPoster || seasonPosterBusy || !unlocked) return;
    setPickerBusy(true); setPickerError("");
    try {
      const imported = await fetch("/api/library/poster/import", {method:"POST",
        headers:{"Content-Type":"application/json",...adminProofHeaders(ownerKey)},body:JSON.stringify({url})});
      const detail = imported.ok ? null : await imported.json().catch(()=>({}));
      if (!imported.ok) throw new Error(detail?.detail || "Unable to import image.");
      const blob = await imported.blob();
      const mime = blob.type.split(";")[0];
      if (!["image/jpeg","image/png","image/webp"].includes(mime)) throw new Error("Image format not supported.");
      const ext = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
      const file = new File([blob],`poster.${ext}`,{type:mime});
      if (file.size > 2*1024*1024) throw new Error("Poster exceeds 2 MB.");
      if (seasonPosterEditing) { await updateSeasonPosters(file); setSeasonPosterEditing(false); }
      else if (editingPoster) { await saveExistingPoster(editingPoster,file); }
    } catch (e) { setPickerError(e instanceof Error ? e.message : "Poster import failed."); }
    finally { setPickerBusy(false); }
  }
  function openPosterPicker(item: LibraryItem | null) {
    setEditingPoster(item); setSeasonPosterEditing(!item); setPickerError(""); setPickerResults([]);
    setPickerQuery(item?.title || seasonInfo?.series_title || ""); setPosterEditError("");
  }

  // SubNexa season poster editor v2 — use the existing verified-admin poster endpoint.
  const [seasonPosterBusy, setSeasonPosterBusy] = useState(false);
  const [seasonPosterStatus, setSeasonPosterStatus] = useState("");
  async function updateSeasonPosters(file: File) {
    if (!seasonKey || !unlocked || seasonPosterBusy) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 2 * 1024 * 1024) {
      setSeasonPosterStatus("Choose a JPG, PNG or WebP file (max 2 MB)."); return;
    }
    setSeasonPosterBusy(true);
    setSeasonPosterStatus("Loading season episodes…");
    let completed = 0;
    try {
      // Season API is read-only and paginated; do not assume first page contains all episodes.
      const all: LibraryItem[] = [];
      for (let offset = 0; offset < 1200; offset += 60) {
        const response = await fetch(`/api/library/seasons/${encodeURIComponent(seasonKey)}?offset=${offset}`, {cache:"no-store"});
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || "Could not load season episodes.");
        const page = (data.items || []) as LibraryItem[];
        if (!Array.isArray(page) || page.some(item => typeof item.id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.id))) throw new Error("Unexpected season data.");
        all.push(...page);
        if (all.length >= Number(data.total || 0)) break;
        if (!page.length) throw new Error("Season pagination returned no data.");
      }
      if (!all.length || all.length > 1200) throw new Error("No episodes found or season exceeds safe update limit.");
      if (!window.confirm(`Apply the same poster to all ${all.length} subtitle entries in this season? Existing individual episode posters will be replaced.`)) {
        setSeasonPosterStatus("Cancelled. No posters changed."); return;
      }
      for (const item of all) {
        setSeasonPosterStatus(`Updating posters: ${completed}/${all.length}`);
        const form = new FormData(); form.append("poster_image", file);
        const response = await fetch(`/api/library/items/${item.id}/poster`, {method:"PATCH",headers:adminProofHeaders(ownerKey),body:form});
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || `Could not update ${item.title}.`);
        completed++;
      }
      setSeasonPosterStatus(`Updated all ${completed} posters. Season and episode images are refreshed.`);
      setReloadTick(v => v + 1);
      window.dispatchEvent(new Event("subnexa-library-updated"));
    } catch (error) {
      setSeasonPosterStatus(`Updated ${completed} poster(s). ${error instanceof Error ? error.message : "Poster update failed."} Existing updates were saved; retry may be needed.`);
      setReloadTick(v => v + 1);
    } finally { setSeasonPosterBusy(false); }
  }

  const renderCard = (item: LibraryItem) => (
            <div key={item.id} className="group flex flex-col overflow-hidden rounded-[5px] border border-border bg-[var(--next-gray-200)]">
              <div className="relative aspect-[2/3] overflow-hidden bg-[var(--next-gray-300)]">
                <Poster item={item} api={api} />
                {seasonKey && seasonInfo?.series_title && episodeNo(item) !== null && (
                  <Link href={episodePath(seasonInfo.series_title, Number(seasonInfo.season_number ?? 1), episodeNo(item)!)} className="absolute inset-0" aria-label={`${item.title} Sinhala subtitles`} />
                )}
                <Badge className="absolute left-2 top-2 h-5 bg-black/80 px-2 text-[10px] font-semibold uppercase text-white">{item.kind === "season" ? `Season ${item.season_number}` : seasonKey ? `Episode ${item.episode_number}` : item.format}</Badge>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink" title={item.title}>{item.kind === "season" ? item.series_title : item.title}</p>
                  <p className="text-[11px] text-ink/55">
                    {[item.year, item.language].filter(Boolean).join(" · ")}
                    {item.downloads > 0 ? ` · ${item.downloads} downloads` : ""}
                  </p>
                  {item.kind === "season" && <p className="text-[11px] text-ink/70">{item.episode_count} episodes · {item.file_count} files</p>}
                  {item.kind !== "season" && item.translated_by && <p className="truncate text-[11px] text-ink/70" title={`Translated by ${item.translated_by}`}>Translated by {item.translated_by}</p>}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" className="h-8 w-full gap-1.5 text-xs">
                    {item.kind === "season" ? <Link href={`/library/tv-series/${item.season_slug || item.season_key}`}>View episodes</Link> :
                    seasonKey && seasonInfo?.series_title && episodeNo(item) !== null ? <Link href={episodePath(seasonInfo.series_title, Number(seasonInfo.season_number ?? 1), episodeNo(item)!)}>
                      <Download className="size-3.5" />Download {item.format.toUpperCase()}
                    </Link> : seasonKey ? <a href={`${api}${item.download_url}`} download>
                      <Download className="size-3.5" />Download {item.format.toUpperCase()}
                    </a> : <Link href={filmPath(item)}>
                      <Download className="size-3.5" />Download
                    </Link>}
                  </Button>
                  {ownerOpen && unlocked && item.kind !== "season" && (
                    <Button type="button" size="sm" variant="outline" className="h-8 min-w-0 flex-1 px-2 text-[11px]"
                      disabled={savingPoster} onClick={() => openPosterPicker(item)}>
                      {item.poster_url ? "Change poster" : "Add poster"}
                    </Button>
                  )}
                  {ownerOpen && unlocked && item.kind !== "season" ? (
                    <Button size="icon" variant="outline" className="size-8 shrink-0" onClick={() => deleteItem(item)} aria-label={`Delete ${item.title}`}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
  );
  const genresOf = (item: LibraryItem) => {
    const stored = (item.genre || "").split(/[,/|]/).map(g => g.trim()).filter(Boolean);
    return stored.length ? stored : tmdbGenres[String(item.id)] || [];
  };
  const shownItems = genreView ? items.filter(i => genresOf(i).includes(genreView)) : items;
  const unfiltered = !seasonKey && !query.trim() && !filterYear && !filterGenre && !filterLanguage && !filterType && sortBy === "newest" && offset === 0;
  const rowsMode = pageMode && unfiltered && !showAll && !genreView;
  const activeFilters = [filterYear, filterGenre, genreView, filterLanguage, filterType, sortBy !== "newest" ? sortBy : ""].filter(Boolean).length;
  useEffect(() => {
    // Titles with no stored genre: ask the server (TMDB) once per title, in the background.
    if (!pageMode || seasonKey) return;
    const missing = items.filter(i => !(i.genre || "").trim() && !(String(i.id) in tmdbGenres)).slice(0, 60);
    if (!missing.length) return;
    const controller = new AbortController();
    fetch("/api/library-genres", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ items: missing.map(i => ({ id: i.id, kind: i.kind === "season" ? "tv" : "movie", title: (i.kind === "season" && i.series_title) || i.title, year: i.year })) }),
    })
      .then(r => (r.ok ? r.json() : { genres: {} }))
      .then((d: { genres?: Record<string, string[]> }) => setTmdbGenres(prev => {
        const next = { ...prev };
        missing.forEach(i => { next[String(i.id)] = d.genres?.[String(i.id)] || []; }); // [] = looked up, nothing found
        return next;
      }))
      .catch(() => undefined);
    return () => controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, pageMode, seasonKey, tmdbGenres]);
  useEffect(() => {
    // Genre and language choices come from the unfiltered catalogue.
    if (!unfiltered) return;
    const count = new Map<string, number>();
    items.forEach(i => genresOf(i).forEach(g => count.set(g, (count.get(g) || 0) + 1)));
    setKnownGenres([...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g));
    setKnownLanguages([...new Set(items.map(i => i.language).filter(Boolean))].sort());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, unfiltered, tmdbGenres]);
  const clearAll = () => { setQuery(""); setFilterYear(""); setFilterGenre(""); setFilterLanguage(""); setFilterType(""); setGenreView(""); setSortBy("newest"); setShowAll(false); setOffset(0); };
  const rows: LibraryRow<LibraryItem>[] = (() => {
    if (!rowsMode) return [];
    const movies = items.filter(i => i.kind !== "season");
    const series = items.filter(i => i.kind === "season");
    const out: LibraryRow<LibraryItem>[] = [{ id: "latest", title: "Latest", items: items.slice(0, 15), onViewAll: () => setShowAll(true) }];
    const byGenre = new Map<string, LibraryItem[]>();
    items.forEach(i => genresOf(i).forEach(g => byGenre.set(g, [...(byGenre.get(g) || []), i])));
    [...byGenre.entries()].filter(([, list]) => list.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 10)
      .forEach(([g, list]) => out.push({ id: `genre-${g}`, title: g, items: list.slice(0, 15), onViewAll: () => setGenreView(g) }));
    // Everything without a matching genre is still reachable here.
    if (movies.length && series.length) {
      out.push({ id: "movies", title: "Movies", items: movies.slice(0, 15), onViewAll: () => setFilterType("movie") });
      out.push({ id: "series", title: "TV series", items: series.slice(0, 15), onViewAll: () => setFilterType("series") });
    }
    return out;
  })();
  return (
    <div className="space-y-4">
      {!seasonKey && !pageMode && <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/50" />
        <Input
          value={query}
          onChange={event => { setQuery(event.target.value); setOffset(0); }}
          maxLength={80}
          placeholder="Search movies and series…"
          aria-label="Search subtitle library"
          className="h-11 pl-9"
          autoFocus={focusSearch}
              onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
        />
      </div>}
      {!pageMode && !seasonKey && (
        <div id="community-request" className="scroll-mt-24">
          <CommunityForm kind="request" />
        </div>
      )}
      {!seasonKey && !pageMode && <CommunitySubtitleUpload />}
      {seasonKey && seasonInfo && <div className="rounded-[5px] border border-border bg-[var(--next-gray-200)] p-5">
        <p className="text-xs uppercase tracking-widest text-primary">TV Series {seasonInfo.year && `· ${seasonInfo.year}`}</p>
        <h1 className="mt-2 text-2xl font-bold">{seasonInfo.series_title} · Season {seasonInfo.season_number}</h1>
        <p className="mt-2 text-sm text-ink/60">{seasonInfo.episode_count} episodes · {total} subtitle files. Choose an episode below.</p>
      </div>}
      {seasonKey && <div className={ownerOpen && unlocked ? "rounded-[5px] border border-border bg-[var(--next-gray-200)] p-3 text-sm" : "hidden"}>
        {ownerOpen && unlocked ? <div className="flex flex-wrap items-center gap-3">
          <span className="text-ink/80">Season poster: apply one image to every episode, or edit individual posters below.</span>
          <Button type="button" size="sm" disabled={seasonPosterBusy} onClick={() => openPosterPicker(null)}>
            {seasonPosterBusy ? "Updating…" : "Set season poster"}
          </Button>
        </div> : <span className="text-ink/60">To change season or episode posters, open <strong>Restricted area</strong> below the episode list and unlock with your verified admin login.</span>}
        {seasonPosterStatus && <p role="status" className="mt-2 text-xs text-ink/75">{seasonPosterStatus}</p>}
      </div>}
      {pageMode && (
        <section ref={searchSectionRef} className="rounded-[5px] border border-border bg-[var(--next-gray-200)] p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Subtitle library</p>
          <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Search your subtitle</h2>
          <p className="mt-1 text-sm text-ink/60">Type a movie or series name. Ready-made Sinhala subtitles download instantly, no sign-in needed.</p>
          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink/50" />
            <Input
              value={query}
              onChange={event => { setQuery(event.target.value); setOffset(0); }}
              maxLength={80}
              placeholder="Search movies and series…"
              aria-label="Search subtitle library"
              className="h-14 pl-12 text-base"
              autoFocus={focusSearch}
              onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
            />
          </div>
        </section>
      )}

      {pageMode && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}>
              <SlidersHorizontal className="size-4" />Filters{activeFilters ? ` · ${activeFilters}` : ""}
            </Button>
            {!rowsMode && <Button type="button" variant="ghost" size="sm" onClick={clearAll}>Clear</Button>}
          </div>
          {filtersOpen && (
            <div className="grid gap-4 rounded-[5px] border border-border bg-[var(--next-gray-200)] p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5"><Label className="text-xs">Type</Label>
                <FrioSelect ariaLabel="Filter by type" value={filterType || "all"} onChange={v => { setFilterType(v === "movie" || v === "series" ? v : ""); setOffset(0); }}
                  options={[{ value: "all", label: "Movies & TV series" }, { value: "movie", label: "Movies" }, { value: "series", label: "TV series" }]} /></div>
              <div className="space-y-1.5"><Label className="text-xs">Genre</Label>
                <FrioSelect ariaLabel="Filter by genre" value={genreView || "all"} onChange={v => { setGenreView(v === "all" ? "" : v); setOffset(0); }}
                  options={[{ value: "all", label: "All genres" }, ...knownGenres.map(g => ({ value: g, label: g }))]} /></div>
              <div className="space-y-1.5"><Label htmlFor="lib-filter-year" className="text-xs">Year</Label>
                <Input id="lib-filter-year" placeholder="e.g. 2026" maxLength={4} value={filterYear} onChange={e => { setFilterYear(e.target.value.replace(/\D/g, "")); setOffset(0); }} /></div>
              <div className="space-y-1.5"><Label className="text-xs">Language</Label>
                <FrioSelect ariaLabel="Filter by language" value={filterLanguage || "all"} onChange={v => { setFilterLanguage(v === "all" ? "" : v); setOffset(0); }}
                  options={[{ value: "all", label: "All languages" }, ...knownLanguages.map(l => ({ value: l, label: l }))]} /></div>
              <div className="space-y-1.5"><Label className="text-xs">Sort</Label>
                <FrioSelect ariaLabel="Sort library" value={sortBy} onChange={v => { setSortBy(v); setOffset(0); }}
                  options={[{ value: "newest", label: "Newest" }, { value: "oldest", label: "Oldest" }, { value: "title", label: "Title A–Z" }, { value: "year", label: "Year" }]} /></div>
            </div>
          )}
        </div>
      )}
      {!seasonKey && !pageMode && <div className="flex flex-wrap gap-2" aria-label="Filters for entire library">
        <Input aria-label="Filter by year" placeholder="Year" className="w-24" maxLength={4} value={filterYear} onChange={e=>{ setFilterYear(e.target.value.replace(/\D/g,"")); setOffset(0); }}/>
        <Input aria-label="Filter by genre" placeholder="Genre" className="w-32" value={filterGenre} onChange={e=>{ setFilterGenre(e.target.value); setOffset(0); }} maxLength={60}/>
        <Input aria-label="Filter by language" placeholder="Language" className="w-32" value={filterLanguage} onChange={e=>{ setFilterLanguage(e.target.value); setOffset(0); }} maxLength={30}/>
        <FrioSelect ariaLabel="Sort entire library" value={sortBy} onChange={value => { setSortBy(value); setOffset(0); }} options={[{ value: "newest", label: "Newest (default)" }, { value: "oldest", label: "Oldest" }, { value: "title", label: "Title A–Z" }, { value: "year", label: "Year descending" }]} />
        {(filterYear||filterGenre||filterLanguage) && <button className="text-xs underline" onClick={()=>{setFilterYear("");setFilterGenre("");setFilterLanguage("");}}>Clear filters</button>}
        <span className="w-full text-xs text-ink/50">Filters and sorting apply to the full library catalogue.</span>
      </div>}
      <div ref={resultsRef} className="scroll-mt-20">
      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      ) : loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink/60">
          <Loader2 className="size-4 animate-spin" />Loading…
        </div>
      ) : shownItems.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-ink/60">
          <Film className="size-8 text-ink/30" />
          {query.trim() ? `No subtitles found for "${query.trim()}".` : "No subtitles have been added yet."}
          {query.trim().length >= 2 && <EnglishFallback query={query} api={translationApi} />}
          {pageMode && (
            <>
              <p className="mt-2 text-ink/70">Can&apos;t find it? Choose what you want to do.</p>
              <div className="mt-2 grid w-full max-w-xl gap-3 text-left sm:grid-cols-2">
                <button type="button" onClick={openRequest} aria-expanded={showRequest}
                  className="rounded-[5px] border border-border bg-[var(--next-gray-200)] p-4 transition-colors hover:border-primary/50">
                  <span className="block text-sm font-semibold text-ink">Request your subtitle</span>
                  <span className="mt-1 block text-xs text-ink/60">Ask for a Sinhala subtitle that is not in the library yet.</span>
                </button>
                <Link href="/"
                  className="rounded-[5px] border border-border bg-[var(--next-gray-200)] p-4 transition-colors hover:border-primary/50">
                  <span className="block text-sm font-semibold text-ink">Translate your subtitle</span>
                  <span className="mt-1 block text-xs text-ink/60">Upload your English SRT and translate it in the Studio.</span>
                </Link>
              </div>
            </>
          )}
        </div>
      ) : rowsMode ? (
        <LibraryRows rows={rows} renderCard={renderCard} />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {shownItems.map(renderCard)}
        </div>
      )}
      </div>

      {pageMode && !error && !loading && shownItems.length > 0 && (
        <p className="text-center text-sm text-ink/60">
          Can&apos;t find your subtitle?{" "}
          <button type="button" onClick={openRequest} className="underline hover:text-ink">Request your subtitle</button>
          {" "}or{" "}
          <Link href="/" className="underline hover:text-ink">translate your subtitle</Link>.
        </p>
      )}
      {pageMode && showRequest && (
        <div id="community-request" ref={requestRef} className="scroll-mt-24 space-y-2">
          <div className="flex justify-end">
            <button type="button" onClick={() => setShowRequest(false)} className="text-xs text-ink/60 underline hover:text-ink">Close</button>
          </div>
          <CommunityForm kind="request" />
        </div>
      )}
      {pageMode && <CommunitySubtitleUpload />}

      {(editingPoster || seasonPosterEditing) && ownerOpen && unlocked && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="presentation">
        <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[5px] border border-input bg-surface-primary p-5 shadow-2xl" role="dialog" aria-modal="true" aria-label="Edit library poster">
          <h2 className="mb-2 text-base font-semibold text-ink">{seasonPosterEditing ? `Set season poster: ${seasonInfo?.series_title || seasonKey}` : `${editingPoster?.poster_url ? "Change" : "Add"} poster: ${editingPoster?.title}`}</h2>
          <p className="mb-3 text-xs text-ink/65">Search TMDB, import an image URL, or upload a JPG/PNG/WebP (max 2 MB).</p>
          {seasonPosterEditing && <p className="mb-3 text-xs text-warning">This replaces posters on every subtitle entry in this season, after confirmation.</p>}
          <div className="mb-3 flex gap-2">
            <Input aria-label="Search TMDB posters" value={pickerQuery} onChange={e => setPickerQuery(e.target.value)} placeholder="Movie or TV series title" onKeyDown={e => {if(e.key === "Enter") {e.preventDefault();void searchPicker();}}}/>
            <Button type="button" disabled={pickerBusy || savingPoster || seasonPosterBusy} onClick={() => void searchPicker()}>{pickerBusy ? "Searching…" : "TMDB Search"}</Button>
          </div>
          {!!pickerResults.length && <div className="mb-4 grid max-h-60 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
            {pickerResults.map(match => <button type="button" key={`${match.type}-${match.id}`} className="rounded border border-input p-1 text-left hover:border-alarmalade disabled:opacity-50" disabled={pickerBusy || savingPoster || seasonPosterBusy} onClick={() => void applyPickerUrl(match.poster_url)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={match.poster_url} alt={match.title} className="aspect-[2/3] w-full rounded object-cover"/>
              <span className="block truncate text-[10px] text-ink">{match.title} {match.year}</span>
            </button>)}
          </div>}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Input ref={editorInput} type="file" accept="image/jpeg,image/png,image/webp" className="max-w-xs" disabled={pickerBusy || savingPoster || seasonPosterBusy}
              onChange={e => {const file=e.target.files?.[0];if(file){if(seasonPosterEditing){void updateSeasonPosters(file).then(()=>setSeasonPosterEditing(false));} else if(editingPoster){void saveExistingPoster(editingPoster,file);}}e.target.value="";}}/>
            <Button variant="outline" type="button" size="sm" disabled={pickerBusy || savingPoster || seasonPosterBusy} onClick={() => {const url=window.prompt("Direct image URL (JPG/PNG/WebP):");if(url?.trim()) void applyPickerUrl(url.trim());}}>Use image URL</Button>
            <Button variant="ghost" type="button" size="sm" disabled={pickerBusy || savingPoster || seasonPosterBusy} onClick={() => {setEditingPoster(null);setSeasonPosterEditing(false);}}>Close</Button>
          </div>
          {(pickerBusy || savingPoster || seasonPosterBusy) && <p className="text-xs text-ink/75" role="status">Working on poster…</p>}
          {(pickerError || posterEditError) && <p className="mt-2 text-xs text-destructive" role="alert">{pickerError || posterEditError}</p>}
        </div>
      </div>}

      {total > 60 && !rowsMode && !filterType && !genreView && !catalogAll && <nav aria-label="Library pages" className="flex items-center justify-between gap-3">
        <Button variant="outline" disabled={loading || offset === 0} onClick={() => setOffset(Math.max(0,offset-60))}>Previous</Button>
        <span className="text-xs text-ink/60">Page {Math.floor(offset/60)+1} of {Math.ceil(total/60)}</span>
        <Button variant="outline" disabled={loading || offset+60 >= total} onClick={() => setOffset(offset+60)}>Next</Button>
      </nav>}
      <details className="text-[10px] text-ink/45">
        <summary className="cursor-pointer">Poster credits</summary>
        <p className="mt-1">This product uses the <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="underline">TMDB</a> API but is not endorsed or certified by TMDB.</p>
      </details>
      <div className={seasonKey ? "hidden" : "border-t border-border pt-3"}>
        <button
          type="button"
          onClick={() => setOwnerOpen(value => !value)}
          aria-expanded={ownerOpen}
          className="flex items-center gap-1.5 text-xs text-ink/45 transition-colors hover:text-ink/80"
        >
          <Lock className="size-3" />Restricted area
        </button>

        {ownerOpen && !unlocked ? (
          <div className="mt-3 max-w-sm space-y-2 rounded-[5px] border border-border bg-[var(--next-gray-200)] p-3">
            <Label htmlFor="lib-owner-key" className="text-xs">Enter the password to continue</Label>
            <div className="flex gap-2">
              <Input
                id="lib-owner-key"
                type="password"
                autoComplete="off"
                value={ownerKey}
                onChange={e => { setOwnerKey(e.target.value); setUnlockError(""); }}
                onKeyDown={e => { if (e.key === "Enter") void unlock(); }}
                placeholder="Password"
                autoFocus
              />
              <Button onClick={unlock} disabled={unlocking || !ownerKey} className="shrink-0 gap-2">
                {unlocking ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}Unlock
              </Button>
            </div>
            {unlockError ? <p className="text-xs text-destructive">{unlockError}</p> : null}
          </div>
        ) : null}

        {ownerOpen && unlocked ? (
          <div className="mt-3 grid gap-3 rounded-[5px] border border-border bg-[var(--next-gray-200)] p-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lib-title" className="text-xs">Title</Label>
              <Input id="lib-title" value={title} disabled={uploading || posterBusy} onChange={e => { setTitle(e.target.value); setSelectedTitle(""); }} maxLength={120} placeholder="Movie or series name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lib-genre" className="text-xs">Genre (optional)</Label>
              <Input id="lib-genre" value={genre} onChange={e=>setGenre(e.target.value)} maxLength={60} placeholder="Drama" />
              <Label htmlFor="lib-year" className="text-xs">Year (optional)</Label>
              <Input id="lib-year" value={year} onChange={e => setYear(e.target.value)} maxLength={4} inputMode="numeric" placeholder="2024" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lib-season" className="text-xs">TV season (optional)</Label>
              <Input id="lib-season" value={seasonNumber} onChange={e => setSeasonNumber(e.target.value)} inputMode="numeric" maxLength={2} placeholder="1" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lib-episode" className="text-xs">TV episode (optional)</Label>
              <Input id="lib-episode" value={episodeNumber} onChange={e => setEpisodeNumber(e.target.value)} inputMode="numeric" maxLength={3} placeholder="4" />
            </div>
            <p className="text-xs text-ink/55 sm:col-span-2">For TV, enter both numbers or use a filename containing S01E04. Leave both empty for films.</p>
            <div className="space-y-1.5">
              <Label htmlFor="lib-sub" className="text-xs">Subtitle file (.srt or .ass)</Label>
              <Input ref={subInput} disabled={uploading} id="lib-sub" type="file" accept=".srt,.ass" onChange={e => setSubFile(e.target.files?.[0] ?? null)} />
            </div>
            <div className="space-y-3 sm:col-span-2">
              {searchBusy && <p role="status" className="text-xs text-ink/60">Searching movie and TV posters…</p>}
              {searchMessage && <p role="status" className="text-xs text-ink/60">{searchMessage}</p>}
              {posterMatches.length > 0 && <div>
                <p className="mb-2 text-xs text-ink/65">Choose the correct movie or series to fill its poster and year.</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {posterMatches.map(match => <button type="button" key={`${match.type}-${match.id}`} disabled={posterBusy || uploading}
                    onClick={() => void importPoster(match.poster_url, match)} className="flex gap-2 rounded-md border border-border p-2 text-left hover:border-primary disabled:opacity-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={match.poster_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-16 w-11 rounded object-cover" />
                    <span className="min-w-0 text-xs"><span className="block font-semibold">{match.title}</span><span className="text-ink/50">{match.year} · {match.type === "tv" ? "TV" : "Movie"}</span></span>
                  </button>)}
                </div>
              </div>}
              <div tabIndex={0} aria-label="Poster: drop an image or focus here and paste with Ctrl+V"
                onDragOver={e => { e.preventDefault(); }}
                onDrop={e => { e.preventDefault(); if (uploading) return; const file = e.dataTransfer.files[0];
                  if (file) choosePoster(file); else { const url = e.dataTransfer.getData("text/uri-list").split("\n").find(x => x && !x.startsWith("#")) || e.dataTransfer.getData("text/plain"); if (url) void importPoster(url); } }}
                onPaste={e => { if (uploading) return; const file = Array.from(e.clipboardData.items).find(x => x.type.startsWith("image/"))?.getAsFile();
                  if (file) { e.preventDefault(); choosePoster(file); } }}
                className="rounded-[5px] border border-dashed border-input p-4 focus:border-primary focus:outline-none">
                <Label htmlFor="lib-poster" className="text-xs">Poster (JPG, PNG or WebP, max 2 MB)</Label>
                <p className="my-2 text-xs text-ink/55">Drop an image here, click this area and press Ctrl+V, or choose a file.</p>
                <Input ref={posterInput} disabled={uploading} id="lib-poster" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => choosePoster(e.target.files?.[0] ?? null)} />
                <div className="mt-3 flex gap-2">
                  <Input aria-label="Direct image link" disabled={uploading || posterBusy} value={posterLink} onChange={e => setPosterLink(e.target.value)} placeholder="https://… direct image link" />
                  <Button type="button" variant="outline" disabled={!posterLink.trim() || posterBusy || uploading} onClick={() => void importPoster(posterLink.trim())}>Use link</Button>
                </div>
                {posterBusy && <p role="status" className="mt-2 text-xs text-ink/60">Loading poster…</p>}
                {posterError && <p role="alert" className="mt-2 text-xs text-destructive">{posterError}</p>}
                {posterPreview && <div className="mt-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={posterPreview} alt="Selected poster preview" className="h-36 w-24 rounded object-cover" />
                  <div><p className="mb-2 text-xs text-ink/60">Poster ready to upload</p><Button type="button" variant="outline" size="sm" disabled={uploading} onClick={clearPoster}>Remove poster</Button></div>
                </div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button onClick={uploadItem} disabled={uploading || posterBusy} className="gap-2">
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Add to library
              </Button>
              {notice ? <span className={notice.ok ? "text-xs text-success" : "text-xs text-destructive"}>{notice.text}</span> : null}
              <Button variant="ghost" size="sm" onClick={lockArea} disabled={uploading} className="ml-auto gap-1.5 text-xs text-ink/60 hover:text-ink">
                <Lock className="size-3.5" />Lock
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Same API base that page.tsx uses (e.g. "/subnexa-api" or "http://localhost:8000"). */
  api: string;
};

/** The popup used inside the signed-in studio. */
export default function SubtitleLibrary({ open, onOpenChange, api }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Download className="size-5 text-primary" />Subtitle library
          </DialogTitle>
          <DialogDescription>Ready-made Sinhala subtitles. Search by movie or series name and download.</DialogDescription>
        </DialogHeader>
        <LibraryBrowser api={api} autoFocus variant="popup" />
      </DialogContent>
    </Dialog>
  );
}
