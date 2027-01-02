'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Sparkles, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function TrendSvgChart({ history, refLow, refHigh }) {
  if (!history || history.length === 0) return null;
  const pts = history.length === 1 ? [history[0], history[0]] : history;
  const vals = pts.map((p) => p.value);
  const min = Math.min(...vals, refLow ?? vals[0]) - 0.8;
  const max = Math.max(...vals, refHigh ?? vals[0]) + 0.8;
  const span = max - min || 1;

  const width = 300;
  const height = 104;
  const padX = 18;
  const padY = 18;

  const coords = pts.map((pt, i) => {
    const x = padX + (i / (pts.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (pt.value - min) / span) * (height - padY * 2);
    return { x, y, pt };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <div className="space-y-1.5">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28 overflow-visible">
        {[24, 52, 80].map((yLine) => (
          <line
            key={yLine}
            x1="0"
            y1={yLine}
            x2={width}
            y2={yLine}
            stroke="#E2E4EF"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        ))}
        <path
          d={pathD}
          fill="none"
          stroke="#004AC6"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, i) => {
          const flagged = c.pt.flag_status === 'low' || c.pt.flag_status === 'high';
          return (
            <circle
              key={i}
              cx={c.x}
              cy={c.y}
              r={flagged ? 5 : 4.5}
              fill={flagged ? '#9A6B00' : '#FFFFFF'}
              stroke={flagged ? '#9A6B00' : '#004AC6'}
              strokeWidth="2.5"
            />
          );
        })}
      </svg>
      <div className="flex justify-between text-[11px] font-mono text-[#5C5E68] px-1">
        {history.map((h, i) => (
          <span key={i}>
            {(h.measured_at || '').slice(5)} {h.value}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsView({ patientId, patientName, role = 'doctor' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMetricName, setSelectedMetricName] = useState(null);

  useEffect(() => {
    setData(null);
    setSelectedMetricName(null);
    setError(null);
    if (!patientId) return;

    let active = true;
    const loadAnalytics = async () => {
      setLoading(true);
      try {
        const analyticsRes = await apiRequest(
          `/api/analytics/${encodeURIComponent(patientId)}`,
          { role }
        );
        if (active) {
          if (analyticsRes?.patient_id && analyticsRes.patient_id !== patientId) {
            setError('Received mismatched analytics data.');
            return;
          }
          setData(analyticsRes);
          setSelectedMetricName(analyticsRes.metrics?.[0]?.normalized_name || null);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load analytics from backend.');
          setData(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAnalytics();
    return () => {
      active = false;
    };
  }, [patientId, role]);

  if (!patientId) {
    return (
      <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
        Select a patient to view health analytics.
      </div>
    );
  }

  const activeMetric =
    data?.metrics?.find((m) => m.normalized_name === selectedMetricName) || data?.metrics?.[0];

  return (
    <section className="space-y-4">
      {/* Horizontal Metric Filter Pills */}
      {(data?.metrics || []).length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {data.metrics.map((m) => {
            const active = activeMetric?.normalized_name === m.normalized_name;
            return (
              <button
                key={m.normalized_name}
                type="button"
                onClick={() => setSelectedMetricName(m.normalized_name)}
                className={`px-4 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.28)]'
                    : 'bg-[#EDEDF9] text-[#5C5E68] hover:text-[#191B23]'
                }`}
              >
                {m.display_name || m.normalized_name}
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div className="lg:col-span-8 space-y-4">

      {loading && (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          Loading metrics for {patientName || patientId}...
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">{error}</div>
      )}

      {!loading && !error && !activeMetric && (
        <div className="card-elevated p-6 text-center space-y-2">
          <Activity className="w-8 h-8 text-[#C3C6D7] mx-auto" />
          <p className="text-xs font-semibold text-[#191B23]">
            No normalized lab metrics for {patientName || patientId} ({patientId}) yet
          </p>
          <p className="text-[11px] text-[#5C5E68]">
            Upload or paste a medical report in the Reports tab to see trend charts.
          </p>
          <Link
            href={`/patients/${encodeURIComponent(patientId)}/reports`}
            className="inline-block px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-semibold"
          >
            Upload Report
          </Link>
        </div>
      )}

      {/* Selected Metric Trend Card */}
      {activeMetric && (
        <div className="card-elevated p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 divider-dashed">
            <div>
              <h2 className="text-[16px] font-bold text-[#191B23]">
                {activeMetric.display_name || activeMetric.normalized_name}
              </h2>
              <p className="text-[11px] text-[#5C5E68]">
                {patientName || patientId} · {patientId}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                activeMetric.latest_flag === 'low' || activeMetric.latest_flag === 'high'
                  ? 'bg-[#FEF6D8] text-[#6E4B00]'
                  : 'bg-[#E6F7EE] text-[#0E5A36]'
              }`}
            >
              {activeMetric.latest_flag === 'low'
                ? 'Below Range'
                : activeMetric.latest_flag === 'high'
                ? 'Above Range'
                : 'In Range'}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-[28px] font-extrabold text-[#191B23] font-mono">
              {activeMetric.latest_value}
            </span>
            <span className="text-xs font-semibold text-[#5C5E68]">{activeMetric.unit}</span>
            {activeMetric.delta !== null && activeMetric.delta !== undefined && (
              <span className="text-xs font-semibold text-[#004AC6] ml-auto">
                {activeMetric.delta >= 0 ? '+' : ''}
                {activeMetric.delta} ({activeMetric.trend_direction || 'stable'})
              </span>
            )}
          </div>

          <TrendSvgChart
            history={activeMetric.history || []}
            refLow={activeMetric.ref_low}
            refHigh={activeMetric.ref_high}
          />

          <div className="rounded-2xl bg-[#FEF6D8]/80 px-4 py-3 text-[12px] text-[#6E4B00] leading-snug">
            Attention flag for clinical review — not a diagnosis.
          </div>
        </div>
      )}

        </div>

        {/* Link to dedicated Patient AI Assistant route */}
        <div className="lg:col-span-4">
          <Link
            href={`/patients/${encodeURIComponent(patientId)}/assistant`}
            className="card-elevated p-5 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#191B23] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-[18px] h-[18px]" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#191B23]">Open Patient AI Assistant</p>
                <p className="text-[11px] text-[#5C5E68] truncate">
                  Ask grounded questions about {patientName || patientId} ({patientId})
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#5C5E68] shrink-0" />
          </Link>
        </div>
      </div>
    </section>
  );
}
