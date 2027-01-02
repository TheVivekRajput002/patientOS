'use client';

import { CheckCircle2, MessageCircle, Trash2 } from 'lucide-react';

export default function ActionButtons({
  onApprove,
  onDiscard,
  isApproved,
  disabled,
  whatsappShareUrl = null,
}) {
  return (
    <div className="pt-2 pb-6 space-y-2.5">
      <button
        onClick={onApprove}
        disabled={disabled || isApproved}
        className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center space-x-2 transition-all shadow-md ${
          isApproved
            ? 'bg-emerald-600 text-white cursor-default'
            : disabled
            ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
            : 'bg-blue-600 hover:bg-blue-700 text-white active:scale-95'
        }`}
      >
        <CheckCircle2 className="w-5 h-5" />
        <span>
          {isApproved ? 'Record Approved & Saved' : 'Approve & Save to Patient Record'}
        </span>
      </button>

      {isApproved && whatsappShareUrl && (
        <a
          href={whatsappShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3 px-4 rounded-xl font-bold text-xs bg-[#E6F7EE] hover:bg-[#D3F2E2] text-[#0E5A36] border border-[#B7E8CE] flex items-center justify-center space-x-2 transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Share Patient Summary on WhatsApp</span>
        </a>
      )}

      {!isApproved && (
        <button
          onClick={onDiscard}
          disabled={disabled}
          className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4" />
          <span>Discard Draft</span>
        </button>
      )}
    </div>
  );
}
