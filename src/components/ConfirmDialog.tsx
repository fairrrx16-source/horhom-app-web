import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { ConfirmDialogState } from '../types';

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ dialog, onClose }) => {
  const [submitting, setSubmitting] = useState(false);

  if (!dialog) return null;

  const isDanger = dialog.tone === 'danger';

  const handleConfirm = async () => {
    try {
      setSubmitting(true);
      await dialog.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-[#E8DEC8] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-red-50 text-red-700'
                  : 'bg-[#EDF6EE] text-[#2F7A4D]'
              }`}
            >
              {isDanger ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <h3
              id="confirm-dialog-title"
              className="font-display text-lg font-bold text-[#2F1D12] leading-snug"
            >
              {dialog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6D5748] hover:bg-[#FAF4E6]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-3 text-base text-[#4B3425] leading-relaxed">{dialog.message}</p>

        {dialog.details && dialog.details.length > 0 && (
          <ul className="mt-3 space-y-1.5 rounded-2xl bg-[#FAF4E6] border border-[#E8DEC8] p-3.5 text-sm text-[#2F1D12]">
            {dialog.details.map((line, i) => (
              <li key={i} className="leading-snug">
                • {line}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E8DEC8] bg-white text-[#2F1D12] font-semibold hover:bg-[#FAF4E6] transition-colors whitespace-nowrap"
          >
            {dialog.cancelLabel || 'ยกเลิก'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`min-h-[48px] px-4 py-2.5 rounded-2xl font-semibold text-white transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
              isDanger
                ? 'bg-[#C94B38] hover:bg-[#A83B2A]'
                : 'bg-[#2F7A4D] hover:bg-[#25623D]'
            } disabled:opacity-60`}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'กำลังบันทึก...' : dialog.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
