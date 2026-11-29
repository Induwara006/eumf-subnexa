import { downloadSrt } from "@/lib/opensubtitles";

// Same backend address page.tsx uses; in production it goes through the /subnexa-api rewrite.
function backendBase(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SUBNEXA_API_URL;
  if (configured) return configured.replace(/\/$/, "");
  return process.env.NODE_ENV === "production"
    ? new URL("/subnexa-api", request.url).toString().replace(/\/$/, "")
    : "http://localhost:8000";
}

// Download needs a signed-in user, so anonymous visitors cannot use up the OpenSubtitles quota.
export async function POST(request: Request) {
  const session = await fetch(`${backendBase(request)}/subnexa-auth/session`, {
    headers: { cookie: request.headers.get("cookie") ?? "" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);
  if (session?.signed_in !== true) return new Response("Sign in required.", { status: 401 });

  const body = await request.json().catch(() => ({}));
  const fileId = body?.fileId;
  if (!Number.isInteger(fileId) || fileId <= 0) return new Response("Bad request.", { status: 400 });

  try {
    const srt = await downloadSrt(fileId);
    return new Response(srt, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Could not get the subtitle.", { status: 502 });
  }
}
