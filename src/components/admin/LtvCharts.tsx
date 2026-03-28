"use client";

import { useEffect, useState, type CSSProperties } from "react";

type TopUsersResponse = {
  users?: Array<{ user_id?: string; ltv?: number }>;
};

type RevenueTimeseriesResponse = {
  data?: Array<{ date?: string; revenue?: number }>;
};

type ConversionBySourceResponse = {
  data?: Record<
    string,
    { signup?: number; purchase?: number; conversion?: number }
  >;
};

function fmt2(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

export function LtvCharts() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<
    Array<{ user_id: string; ltv: number }>
  >([]);
  const [timeline, setTimeline] = useState<
    Array<{ date: string; revenue: number }>
  >([]);
  const [conversion, setConversion] = useState<Record<
    string,
    { signup: number; purchase: number; conversion: number }
  > | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const [topRes, tsRes, convRes] = await Promise.all([
          fetch("/api/ltv-top-users"),
          fetch("/api/revenue-timeseries"),
          fetch("/api/conversion-by-source"),
        ]);

        if (!topRes.ok) {
          throw new Error(`Top users failed (${topRes.status})`);
        }
        if (!tsRes.ok) {
          throw new Error(`Revenue timeseries failed (${tsRes.status})`);
        }
        if (!convRes.ok) {
          throw new Error(`Conversion by source failed (${convRes.status})`);
        }

        const topJson = (await topRes.json()) as TopUsersResponse;
        const tsJson = (await tsRes.json()) as RevenueTimeseriesResponse;
        const convJson = (await convRes.json()) as ConversionBySourceResponse;

        if (cancelled) return;

        const u = Array.isArray(topJson.users) ? topJson.users : [];
        const normalizedUsers = u.map((row) => ({
          user_id:
            row.user_id !== null && row.user_id !== undefined
              ? String(row.user_id)
              : "",
          ltv:
            typeof row.ltv === "number" && Number.isFinite(row.ltv)
              ? row.ltv
              : Number(row.ltv) || 0,
        }));

        const d = Array.isArray(tsJson.data) ? tsJson.data : [];
        const normalizedTimeline = d.map((row) => ({
          date:
            row.date !== null && row.date !== undefined
              ? String(row.date)
              : "",
          revenue:
            typeof row.revenue === "number" && Number.isFinite(row.revenue)
              ? row.revenue
              : Number(row.revenue) || 0,
        }));

        setUsers(normalizedUsers);
        setTimeline(
          normalizedTimeline.sort((a, b) => a.date.localeCompare(b.date)),
        );

        const rawConv = convJson.data;
        if (
          rawConv !== null &&
          typeof rawConv === "object" &&
          !Array.isArray(rawConv)
        ) {
          const normalizedConv: Record<
            string,
            { signup: number; purchase: number; conversion: number }
          > = {};
          for (const [k, v] of Object.entries(rawConv)) {
            const signup =
              typeof v?.signup === "number" && Number.isFinite(v.signup)
                ? v.signup
                : Number(v?.signup) || 0;
            const purchase =
              typeof v?.purchase === "number" && Number.isFinite(v.purchase)
                ? v.purchase
                : Number(v?.purchase) || 0;
            const conv =
              typeof v?.conversion === "number" && Number.isFinite(v.conversion)
                ? v.conversion
                : Number(v?.conversion) || 0;
            normalizedConv[k] = { signup, purchase, conversion: conv };
          }
          setConversion(normalizedConv);
        } else {
          setConversion({});
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Something went wrong");
          setUsers([]);
          setTimeline([]);
          setConversion(null);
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

  return (
    <div>
      <div style={{ ...cardStyle, marginTop: "16px" }}>
        <h2 style={titleStyle}>Revenue timeline</h2>
        {timeline.length === 0 ? (
          <p>No data</p>
        ) : (
          (() => {
            const n = timeline.length;
            const maxRev = Math.max(
              0,
              ...timeline.map((t) => t.revenue),
            );
            const pts = timeline
              .map((t, i) => {
                const x = n <= 1 ? 50 : (i / (n - 1)) * 100;
                const y =
                  maxRev > 0 ? 100 - (t.revenue / maxRev) * 100 : 100;
                return `${x},${y}`;
              })
              .join(" ");
            return (
              <div>
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: 100,
                    maxHeight: 100,
                  }}
                >
                  <svg
                    width="100%"
                    height={100}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      display: "block",
                    }}
                  >
                    <polyline
                      fill="none"
                      stroke="#111827"
                      strokeWidth={0.9}
                      vectorEffect="non-scaling-stroke"
                      points={pts}
                    />
                  </svg>
                  {timeline.map((t, i) => {
                    const leftPct = n <= 1 ? 50 : (i / (n - 1)) * 100;
                    const bottomPct =
                      maxRev > 0 ? (t.revenue / maxRev) * 100 : 0;
                    return (
                      <div
                        key={t.date}
                        title={`${t.date}: ${fmt2(t.revenue)}`}
                        style={{
                          position: "absolute",
                          left: `${leftPct}%`,
                          bottom: `${bottomPct}%`,
                          width: 6,
                          height: 6,
                          marginLeft: -3,
                          marginBottom: -3,
                          borderRadius: "50%",
                          background: "#111827",
                        }}
                      />
                    );
                  })}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: 6,
                    gap: 4,
                    fontSize: 11,
                    color: "#4b5563",
                  }}
                >
                  {timeline.map((row) => (
                    <span
                      key={row.date}
                      style={{
                        flex: n > 1 ? 1 : undefined,
                        textAlign: "center",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.date.slice(5)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()
        )}
      </div>
      <div style={{ ...cardStyle, marginTop: "16px" }}>
        <h2 style={titleStyle}>Conversion by source</h2>
        {!conversion || Object.keys(conversion).length === 0 ? (
          <p>No data</p>
        ) : (
          <div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr 1fr",
                gap: "8px",
                alignItems: "center",
                marginBottom: "8px",
                fontWeight: "600",
                fontSize: "14px",
                color: "#374151",
              }}
            >
              <div>Source</div>
              <div>Signup</div>
              <div>Purchase</div>
              <div>Conversion</div>
            </div>
            {Object.entries(conversion)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([source, row]) => (
                <div
                  key={source}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr 1fr",
                    gap: "8px",
                    alignItems: "center",
                    marginBottom: "6px",
                  }}
                >
                  <div>{source}</div>
                  <div>{row.signup}</div>
                  <div>{row.purchase}</div>
                  <div>{(row.conversion * 100).toFixed(2)}%</div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
