import React, { useEffect, useState } from 'react';
import { Check, Copy, Share2, Users, X } from 'lucide-react';
import { fetchShareInfo } from '../services/shopApi';

interface ShareShopModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShareShopModal: React.FC<ShareShopModalProps> = ({ open, onClose }) => {
  const [shareUrl, setShareUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    if (currentOrigin) {
      setShareUrl(currentOrigin);
      return;
    }
    let active = true;
    fetchShareInfo().then((url) => {
      if (active) {
        setShareUrl(url);
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const displayUrl = shareUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const input = document.getElementById('horhom-share-url-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: 'Horhom (หอหอม) — จัดการร้านข้าวด้วยกัน',
        text: 'เปิดลิงก์นี้เพื่อช่วยรับออเดอร์และเช็กสต็อกร้านหอหอมแบบเรียลไทม์',
        url: displayUrl,
      });
    } catch {
      // user cancelled share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#FFFDF9] border border-[#E8DEC8] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC8] flex items-center justify-between bg-[#FAF4E6]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#EDF6EE] text-[#2F7A4D] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h2 id="share-modal-title" className="font-display text-lg font-bold text-[#2F1D12]">
              แชร์เว็บให้เพื่อนช่วยคีย์ข้อมูล
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#E8DEC8]/50 flex items-center justify-center text-[#6D5748]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-[#EDF6EE] border border-[#C5E0C9] p-4 text-sm text-[#1D5131] space-y-1.5">
            <p className="font-bold">อัปเดตตรงกันทุกเครื่องแบบ Real-Time</p>
            <p className="text-xs leading-relaxed text-[#25623D]">
              เมื่อส่งลิงก์นี้ให้เพื่อนเปิดบนมือถือหรือ iPad เครื่องไหนบันทึกออเดอร์ กดทำเสร็จแล้ว หรืออัปเดตสต็อก อีกเครื่องจะเด้งอัปเดตทันทีโดยไม่ต้องรีเฟรช
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="horhom-share-url-input"
              className="block text-xs font-semibold text-[#6D5748]"
            >
              ลิงก์ร้าน Horhom สำหรับส่งให้เพื่อน
            </label>
            <input
              id="horhom-share-url-input"
              type="text"
              readOnly
              value={displayUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-xs sm:text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>คัดลอกลิงก์แล้ว!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>คัดลอกลิงก์</span>
                </>
              )}
            </button>

            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] hover:bg-[#F3EAD6] text-[#2F1D12] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 className="w-4 h-4 text-[#2F7A4D]" />
                <span>ส่งผ่านแอปแชท</span>
              </button>
            )}
          </div>

          <p className="text-xs text-[#6D5748] leading-relaxed">
            หมายเหตุ: หากกำลังเปิดจากหน้าแก้ไข AI Studio (`ais-dev-...`) แนะนำให้ใช้ลิงก์จากปุ่ม <strong>Share</strong> ด้านบนขวาของ AI Studio เพื่อส่งให้เพื่อนเข้าใช้งานร่วมกันได้ทันทีครับ
          </p>
        </div>
      </div>
    </div>
  );
};
