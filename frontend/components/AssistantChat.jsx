'use client';

import { useEffect, useState } from 'react';
import { Sparkles, ArrowUp } from 'lucide-react';
import { apiRequest } from '@/lib/api';

const QUICK_QUESTIONS = [
  'What was the previous hemoglobin level?',
  'Has blood sugar improved?',
  'What medicines are currently active?',
  'What trends exist across reports?',
];

function renderInlineMarkdown(text) {
  // Parse **bold** and *italic* inline tokens safely without dangerouslySetInnerHTML
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-bold text-[#191B23]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedAssistantMessage({ content }) {
  const lines = String(content || '').split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyPrefix}`} className="list-disc pl-4 space-y-1 my-1">
          {listItems.map((item, i) => (
            <li key={i} className={item.nested ? 'ml-3 list-[circle]' : ''}>
              {renderInlineMarkdown(item.text)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const bulletMatch = rawLine.match(/^(\s*)(?:[\*\-•])\s+(.*)$/);
    if (bulletMatch) {
      listItems.push({
        nested: bulletMatch[1].length >= 2,
        text: bulletMatch[2].trim(),
      });
      return;
    }

    flushList(idx);
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const headingMatch = trimmed.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${idx}`} className="font-bold text-[#191B23] mt-2 first:mt-0">
          {renderInlineMarkdown(headingMatch[1])}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="mt-1.5 first:mt-0">
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  });

  flushList('end');
  return <div className="space-y-0.5">{blocks}</div>;
}

export default function AssistantChat({ patientId, patientName, role = 'doctor' }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setMessages([]);
    setQuestion('');
    setError(null);
    if (!patientId) return;

    let active = true;
    const loadHistory = async () => {
      try {
        const res = await apiRequest(
          `/api/assistant/${encodeURIComponent(patientId)}/history`,
          { role }
        );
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

  if (!patientId) {
    return (
      <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
        Select a patient to open their grounded AI Assistant.
      </div>
    );
  }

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
      const res = await apiRequest(`/api/assistant/${encodeURIComponent(patientId)}/ask`, {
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
    <section className="card-elevated p-5 md:p-6 space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-2 pb-3 divider-dashed">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#191B23] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-[#191B23]">Patient AI Assistant</h2>
            <p className="text-[11px] text-[#5C5E68] truncate">
              Grounded strictly in {patientName || patientId} ({patientId})
            </p>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[#E8F1FF] text-[#003EA8] text-[10px] font-semibold uppercase shrink-0">
          {role}
        </span>
      </div>

      {/* Quick Prompt Chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => handleAsk(q)}
            className="px-3 py-1 rounded-full bg-[#F3F3FE] hover:bg-[#E8F1FF] text-[#191B23] hover:text-[#003EA8] text-[11px] font-medium transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">{error}</div>
      )}

      {/* Messages */}
      <div className="space-y-3 max-h-[340px] md:max-h-[520px] overflow-y-auto pr-0.5">
        {messages.length === 0 ? (
          <div className="bg-[#F3F3FE] text-[#191B23] text-[12px] rounded-2xl px-4 py-3.5 leading-relaxed">
            No messages yet for <strong>{patientName || patientId}</strong> ({patientId}). Ask a
            question about their approved consultations, lab trends, or medications.
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`text-[12px] px-4 py-3 leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#191B23] text-white rounded-2xl rounded-br-sm ml-10 whitespace-pre-wrap'
                  : 'bg-[#F3F3FE] text-[#191B23] rounded-2xl rounded-bl-sm mr-4'
              }`}
            >
              {msg.role === 'user' ? (
                msg.content
              ) : (
                <FormattedAssistantMessage content={msg.content} />
              )}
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
        {loading && (
          <div className="bg-[#F3F3FE] text-[#5C5E68] text-[12px] rounded-2xl rounded-bl-sm px-4 py-2.5 mr-16 italic">
            Reviewing {patientId} records...
          </div>
        )}
      </div>

      {/* Input Pill */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="relative flex items-center"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about ${patientName || patientId}...`}
          className="w-full bg-[#F3F3FE] rounded-full pl-4 pr-12 py-3 text-[12px] text-[#191B23] placeholder:text-[#8E92A0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Send question"
          className="absolute right-1.5 w-9 h-9 rounded-full bg-[#2563EB] hover:bg-[#004AC6] disabled:opacity-40 text-white flex items-center justify-center transition-all"
        >
          <ArrowUp className="w-[18px] h-[18px]" />
        </button>
      </form>
    </section>
  );
}
