'use client';

import { useEffect, useState } from 'react';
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
          <line key={yLine} x1="0" y1={yLine} x2={width} y2={yLine} stroke="#E2E4EF" strokeDasharray="4 4" strokeWidth="1" />
        ))}
        <path d={pathD} fill="none" stroke="#004AC6" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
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
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [analyticsRes, historyRes] = await Promise.all([
          apiRequest(`/api/analytics/${patientId}`, { role }),
          apiRequest(`/api/assistant/${patientId}/history`, { role }),
        ]);
        if (active) {
          setData(analyticsRes);
          setSelectedMetricName(analyticsRes.metrics?.[0]?.normalized_name || null);
          setMessages(historyRes.messages || []);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load live analytics from backend.');
          setData(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [patientId, role]);

  const activeMetric =
    data?.metrics?.find((m) => m.normalized_name === selectedMetricName) || data?.metrics?.[0];

  const handleAsk = async (e) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || !patientId) return;
    setAsking(true);
    setQuestion('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', content: q, references: [] }]);
    try {
      const res = await apiRequest(`/api/assistant/${patientId}/ask`, {
        method: 'POST',
        role,
        body: { question: q },
      });
      setMessages((prev) => [
        ...prev,
        { id: res.id, role: 'assistant', content: res.answer, references: res.references || [] },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'assistant', content: err.message, references: [] },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* Horizontal Metric Filter Pills (matches health_analytics_ai_mobile) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(data?.metrics || []).map((m) => {
          const active = activeMetric?.normalized_name === m.normalized_name;
          return (
            <button
              key={m.normalized_name}
              onClick={() => setSelectedMetricName(m.normalized_name)}
              className={`px-4 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all ${
                active
                  ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.28)]'
                  : 'bg-[#EDEDF9] text-[#5C5E68] hover:text-[#191B23]'
              }`}
            >
              {m.normalized_name}
            </button>
          );
        })}
      </div>

      {/* Main Trend Card */}
      {loading && (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          Loading live health metrics...
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">{error}</div>
      )}

      {!loading && !error && !activeMetric && (
        <div className="card-elevated p-6 text-center space-y-1">
          <span className="material-symbols-outlined text-3xl text-[#C3C6D7]">monitoring</span>
          <p className="text-xs font-semibold text-[#191B23]">No metrics recorded yet</p>
          <p className="text-[11px] text-[#5C5E68]">
            Upload or paste a medical report for {patientId} to see live trend charts.
          </p>
        </div>
      )}

      {activeMetric && (
        <div className="card-elevated p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-bold text-[#191B23]">{activeMetric.normalized_name} Trend</h3>
              <p className="text-[11px] font-mono text-[#5C5E68]">
                Normalized · Ref {activeMetric.reference_low ?? '–'}–{activeMetric.reference_high ?? '–'} {activeMetric.unit}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                activeMetric.flag_status === 'low' || activeMetric.flag_status === 'high'
                  ? 'bg-[#FEF6D8] text-[#6E4B00]'
                  : 'bg-[#E6F7EE] text-[#0E5A36]'
              }`}
            >
              {activeMetric.flag_status === 'normal' ? 'Normal' : 'Review Flag'}
            </span>
          </div>

          <div className="flex items-baseline gap-2.5">
            <span className="text-[28px] font-extrabold text-[#191B23] tracking-tight font-mono">
              {activeMetric.latest_value} {activeMetric.unit}
            </span>
            {activeMetric.delta !== null && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF6D8] text-[#6E4B00] text-[11px] font-bold">
                {activeMetric.delta > 0 ? '+' : ''}
                {activeMetric.delta} vs prior
              </span>
            )}
          </div>

          <TrendSvgChart
            history={activeMetric.history}
            refLow={activeMetric.reference_low}
            refHigh={activeMetric.reference_high}
          />

          <div className="rounded-2xl bg-[#FEF6D8]/80 px-4 py-3 text-[12px] text-[#6E4B00] leading-snug">
            Attention flag for clinical review — not a diagnosis.
          </div>
        </div>
      )}

      {/* Embedded Patient AI Assistant Card (matches health_analytics_ai_mobile) */}
      <div className="card-elevated p-5 space-y-3.5">
        <div className="flex items-center gap-3 pb-3 divider-dashed">
          <div className="w-10 h-10 rounded-full bg-[#191B23] text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[19px]">auto_awesome</span>
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-[#191B23]">Patient AI Assistant</h3>
            <p className="text-[11px] text-[#5C5E68]">Grounded in {patientId} records only</p>
          </div>
        </div>

        {/* Chat Messages */}
        <div className="space-y-3 max-h-60 overflow-y-auto">
          {messages.length === 0 ? (
            <>
              <div className="bg-[#191B23] text-white text-[12px] rounded-2xl rounded-br-sm px-4 py-3 ml-10 leading-snug">
                What was {patientName?.split(' ')[0] || 'this patient'}&apos;s previous hemoglobin level?
              </div>
              <div className="bg-[#F3F3FE] text-[#191B23] text-[12px] rounded-2xl rounded-bl-sm px-4 py-3 mr-4 leading-relaxed space-y-2">
                <p>
                  Ask any question about approved consultations, lab trends, or medications for{' '}
                  <strong>{patientId}</strong>.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-white text-[#004AC6] text-[10px] font-semibold">
                    CBC Panel · Grounded
                  </span>
                </div>
              </div>
            </>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`text-[12px] px-4 py-3 leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#191B23] text-white rounded-2xl rounded-br-sm ml-10'
                    : 'bg-[#F3F3FE] text-[#191B23] rounded-2xl rounded-bl-sm mr-4'
                }`}
              >
                {msg.content}
                {msg.references && msg.references.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {msg.references.map((ref, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 rounded-full bg-white text-[#004AC6] text-[10px] font-semibold"
                      >
                        {ref.type} · {ref.date}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {asking && (
            <div className="bg-[#F3F3FE] text-[#5C5E68] text-[12px] rounded-2xl rounded-bl-sm px-4 py-2.5 mr-16 italic">
              Thinking...
            </div>
          )}
        </div>

        {/* Rounded Input Pill with Blue Send Circle */}
        <form onSubmit={handleAsk} className="relative flex items-center">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${patientId} history...`}
            className="w-full bg-[#F3F3FE] rounded-full pl-4 pr-12 py-3 text-[12px] text-[#191B23] placeholder:text-[#8E92A0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Send question"
            className="absolute right-1.5 w-9 h-9 rounded-full bg-[#2563EB] hover:bg-[#004AC6] disabled:opacity-40 text-white flex items-center justify-center transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
          </button>
        </form>
      </div>
    </section>
  );
}
