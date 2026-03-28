"use client";

import { useEffect, useState, type CSSProperties } from "react";

type LtvAverageResponse = { averageLtv?: number };
type LtvBySourceResponse = { ltvBySource?: Record<string, number> };

export function LtvDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [averageLtv, setAverageLtv] = useState<number | null>(null);
  const [ltvBySource, setLtvBySource] = useState<Record<string, number> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const [avgRes, srcRes] = await Promise.all([
          fetch("/api/ltv-average"),
          fetch("/api/ltv-by-source"),
        ]);

        if (!avgRes.ok) {
          throw new Error(`LTV average failed (${avgRes.status})`);
        }
        if (!srcRes.ok) {
          throw new Error(`LTV by source failed (${srcRes.status})`);
        }

        const avgJson = (await avgRes.json()) as LtvAverageResponse;
        const srcJson = (await srcRes.json()) as LtvBySourceResponse;

        if (cancelled) return;

        const avg =
          typeof avgJson.averageLtv === "number" &&
          Number.isFinite(avgJson.averageLtv)
            ? avgJson.averageLtv
            : 0;
        const bySrc =
          srcJson.ltvBySource !== null &&
          typeof srcJson.ltvBySource === "object" &&
          !Array.isArray(srcJson.ltvBySource)
            ? srcJson.ltvBySource
            : {};

        setAverageLtv(avg);
        setLtvBySource(bySrc);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Something went wrong");
          setAverageLtv(null);
          setLtvBySource(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <p>Loading…</p>;
  }

  if (error) {
    return <p role="alert">Error: {error}</p>;
  }

  const entries =
    ltvBySource !== null
      ? Object.entries(ltvBySource).sort(([a], [b]) => a.localeCompare(b))
      : [];

  const cardStyle: CSSProperties = {
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "16px",
    background: "#ffffff",
    boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
  };

  const titleStyle: CSSProperties = {
    fontSize: "14px",
    fontWeight: "600",
    color: "#6b7280",
    marginBottom: "6px",
  };

  const valueLg: CSSProperties = {
    fontSize: "28px",
    fontWeight: "600",
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "16px",
      }}
    >
      <div style={cardStyle}>
        <h2 style={titleStyle}>Average LTV</h2>
        <p style={valueLg}>
          {averageLtv !== null ? averageLtv.toFixed(2) : "—"}
        </p>
      </div>
      <div style={cardStyle}>
        <h2 style={titleStyle}>LTV by source</h2>
        {entries.length === 0 ? (
          <p>No data</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {entries.map(([source, value]) => (
              <li key={source} style={{ marginBottom: "8px" }}>
                <span>{source}: </span>
                <span style={valueLg}>
                  {Number.isFinite(value) ? value.toFixed(2) : "0"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
