"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/client";

const ADMIN_EMAILS = ["eastside.malta@gmail.com"];

const cardStyle: CSSProperties = {
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  padding: "16px",
  background: "#ffffff",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const labelStyle: CSSProperties = {
  fontSize: "14px",
  fontWeight: "600",
  color: "#6b7280",
  marginBottom: "6px",
  display: "block",
};

type ConfigResponse = {
  meta_pixel_id?: string;
  tiktok_pixel_id?: string;
  google_ads_id?: string;
};

export default function AdminConfigPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [metaPixelId, setMetaPixelId] = useState("");
  const [tiktokPixelId, setTiktokPixelId] = useState("");
  const [googleAdsId, setGoogleAdsId] = useState("");

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email?.trim().toLowerCase() ?? "";
      const admins = ADMIN_EMAILS.map((e) => e.trim().toLowerCase());
      if (!email || !admins.includes(email)) {
        router.replace("/");
        return;
      }
      setAllowed(true);
    })();
  }, [router]);

  useEffect(() => {
    if (!allowed) return;

    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/admin/config");
        const json = (await res.json()) as ConfigResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? `Failed (${res.status})`);
        }
        if (cancelled) return;
        setMetaPixelId(
          typeof json.meta_pixel_id === "string" ? json.meta_pixel_id : "",
        );
        setTiktokPixelId(
          typeof json.tiktok_pixel_id === "string" ? json.tiktok_pixel_id : "",
        );
        setGoogleAdsId(
          typeof json.google_ads_id === "string" ? json.google_ads_id : "",
        );
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Load failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [allowed]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updates = [
        { key: "meta_pixel_id", value: metaPixelId },
        { key: "tiktok_pixel_id", value: tiktokPixelId },
        { key: "google_ads_id", value: googleAdsId },
      ];
      for (const { key, value } of updates) {
        const res = await fetch("/api/admin/config/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, value }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
        };
        if (!res.ok || !json.success) {
          throw new Error(json.error ?? `Save failed (${res.status})`);
        }
      }
      setSuccess("Saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (!allowed) {
    return null;
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-black">
      <div className="mx-auto max-w-lg">
        <h1 className="mb-6 text-xl font-semibold">Pixel &amp; ads config</h1>

        {loading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : (
          <div style={cardStyle}>
            <label style={labelStyle}>Meta Pixel ID</label>
            <input
              type="text"
              value={metaPixelId}
              onChange={(e) => setMetaPixelId(e.target.value)}
              className="mb-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black"
            />

            <label style={labelStyle}>TikTok Pixel ID</label>
            <input
              type="text"
              value={tiktokPixelId}
              onChange={(e) => setTiktokPixelId(e.target.value)}
              className="mb-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black"
            />

            <label style={labelStyle}>Google Ads ID</label>
            <input
              type="text"
              value={googleAdsId}
              onChange={(e) => setGoogleAdsId(e.target.value)}
              className="mb-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black"
            />

            {error ? (
              <p className="mb-3 text-sm text-rose-600" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="mb-3 text-sm text-emerald-700">{success}</p>
            ) : null}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
