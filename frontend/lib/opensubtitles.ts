import "server-only";

// OpenSubtitles.com REST API helper. Server only: the API key and password never reach the browser.
const BASE = "https://api.opensubtitles.com/api/v1";
const USER_AGENT = "SubNexa v1.0";
let jwt: { token: string; exp: number } | null = null;

function headers(extra: Record<string, string> = {}) {
  const key = process.env.OPENSUBTITLES_API_KEY;
  if (!key) throw new Error("OPENSUBTITLES_API_KEY is not set.");
  return {
    "Api-Key": key,
    "User-Agent": USER_AGENT,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };
}

async function getToken(): Promise<string> {
  if (jwt && jwt.exp > Date.now()) return jwt.token;
  if (!process.env.OPENSUBTITLES_USERNAME || !process.env.OPENSUBTITLES_PASSWORD) {
    throw new Error("OPENSUBTITLES_USERNAME / OPENSUBTITLES_PASSWORD are not set on the server");
  }
  const reply = await fetch(`${BASE}/login`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      username: process.env.OPENSUBTITLES_USERNAME,
      password: process.env.OPENSUBTITLES_PASSWORD,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!reply.ok) throw new Error(`OpenSubtitles login failed (${reply.status})`);
  const data = (await reply.json()) as { token?: string };
  if (!data.token) throw new Error("OpenSubtitles login returned no token");
  // Tokens last 24 hours; renew a little early. In serverless this cache is best effort.
  jwt = { token: data.token, exp: Date.now() + 20 * 3600 * 1000 };
  return jwt.token;
}

export type EnglishSub = {
  fileId: number;
  release: string;
  downloads: number;
  title: string;
  year: string;
};

export async function searchEnglish(query: string, year?: string): Promise<EnglishSub[]> {
  const params = new URLSearchParams({ languages: "en", query });
  if (year && /^\d{4}$/.test(year)) params.set("year", year);
  const reply = await fetch(`${BASE}/subtitles?${params}`, {
    headers: headers(),
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(15000),
  });
  if (!reply.ok) return [];
  const data = (await reply.json()) as { data?: Array<{ attributes?: any }> };
  return (data.data ?? [])
    .map(row => {
      const a = row.attributes ?? {};
      return {
        fileId: a.files?.[0]?.file_id as number,
        release: String(a.release ?? ""),
        downloads: Number(a.download_count ?? 0),
        title: String(a.feature_details?.title ?? query),
        year: String(a.feature_details?.year ?? ""),
      };
    })
    .filter(x => Number.isInteger(x.fileId))
    .sort((a, b) => b.downloads - a.downloads)
    .slice(0, 8);
}

export async function downloadSrt(fileId: number): Promise<string> {
  const reply = await fetch(`${BASE}/download`, {
    method: "POST",
    headers: headers({ Authorization: `Bearer ${await getToken()}` }),
    body: JSON.stringify({ file_id: fileId }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!reply.ok) throw new Error(`OpenSubtitles download failed (${reply.status})`);
  const { link } = (await reply.json()) as { link?: string };
  if (!link || !/^https:\/\//i.test(link)) throw new Error("No download link returned");
  const file = await fetch(link, {
    headers: { "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!file.ok) throw new Error("Could not fetch the subtitle file");
  const text = (await file.text()).replace(/^\uFEFF/, "");
  // Studio only accepts SRT files under 2 MB.
  if (text.length > 2 * 1024 * 1024 || !text.includes("-->")) throw new Error("Not a usable SRT file");
  return text;
}
