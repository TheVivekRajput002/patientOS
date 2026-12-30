'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

const QUICK_QUESTIONS = [
  'What was the previous hemoglobin level?',
  'Has blood sugar improved?',
  'What medicines are currently active?',
  'What trends exist across reports?',
];

export default function AssistantChat({ patientId, patientName, role = 'doctor' }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    const loadHistory = async () => {
      try {
        const res = await apiRequest(`/api/assistant/${patientId}/history`, { role });
        if (active) setMessages(res.messages || []);
      } catch (err) {
        if (active) setError(err.message);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [patientId, role]);

  const handleAsk = async (promptText) => {
    const q = (promptText ?? question).trim();
    if (!q || !patientId) return;
    setLoading(true);
    setError(null);
    setQuestion('');

    const optimisticUser = {
      id: `tmp_u_${Date.now()}`,
      role: 'user',
      content: q,
      references: [],
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest(`/api/assistant/${patientId}/ask`, {
        method: 'POST',
        role,
        body: { question: q },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: res.id,
          role: 'assistant',
          content: res.answer,
          intent: res.intent,
          references: res.references || [],
        },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex flex-col space-y-3">
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between">
        <div>
          <p className="text-xs font-bold text-blue-900 flex items-center gap-1">
            <span className="material-symbols-outlined text-sm">smart_toy</span>
            <span>AI Patient Assistant</span>
          </p>
          <p className="text-[10px] text-blue-700">
            Strictly grounded in {patientName || patientId} ({patientId})
          </p>
        </div>
        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white text-blue-700 border border-blue-200">
          {role}
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => handleAsk(q)}
            disabled={loading}
            className="text-[10px] px-2.5 py-1 bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 rounded-full text-slate-600 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 min-h-[220px] max-h-[340px] overflow-y-auto">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            Ask a question about this patient&apos;s approved consultations, reports, or health trends.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`p-2.5 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white ml-8'
                  : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
              }`}
            >
              {msg.content}
              {msg.references && msg.references.length > 0 && (
                <div className="mt-2 pt-1.5 border-t border-slate-200 flex flex-wrap gap-1">
                  {msg.references.map((ref, idx) => (
                    <span
                      key={idx}
                      className="text-[9px] px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-500 font-mono"
                    >
                      {ref.type}:{ref.date}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="text-[11px] text-slate-400 italic">Retrieving patient records...</div>
        )}
      </div>

      {error && (
        <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-700">
          {error}
        </div>
      )}

      {/* Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about ${patientName || patientId}...`}
          className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
        >
          Send
        </button>
      </form>
    </section>
  );
}
