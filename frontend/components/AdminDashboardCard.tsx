"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

const API = (
  process.env.NEXT_PUBLIC_SUBNEXA_API_URL ||
  (process.env.NODE_ENV === "production" ? "/subnexa-api" : "http://localhost:8000")
).replace(/\/$/, "");

/**
 * Shown on the profile page for administrators only: a clear way to reach the admin
 * dashboard. The backend reports is_admin on /fair-use; this only decides whether to show
 * the card, the admin pages themselves are still protected on the server.
 */
export default function AdminDashboardCard() {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/fair-use`, { credentials: "include", cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setIsAdmin(data?.is_admin === true))
      .catch(() => { /* not an admin, or the check failed: show nothing */ });
    return () => controller.abort();
  }, []);

  if (!isAdmin) return null;

  return (
    <section className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-primary/30 bg-primary/10 p-5">
      <ShieldCheck className="size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">Administrator</p>
        <p className="mt-0.5 text-sm text-body">You manage SubNexa: users, subtitle requests and the library.</p>
      </div>
      <Button asChild>
        <Link href="/admin">Open admin dashboard</Link>
      </Button>
    </section>
  );
}
