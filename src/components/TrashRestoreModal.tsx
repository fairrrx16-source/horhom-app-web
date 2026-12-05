import React, { useMemo, useState } from 'react';
import {
  ArchiveRestore,
  BookOpen,
  History,
  Package,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { DeletedRecord, DeletedRecordKind } from '../types';
import { formatThaiDateTime, matchesQuery } from '../utils/shopCalculations';

interface TrashRestoreModalProps {
  open: boolean;
  onClose: () => void;
  deletedItems: DeletedRecord[];
  isSaving: boolean;
  onRestore: (record: DeletedRecord) => Promise<void>;
  onPurgeOne: (record: DeletedRecord) => void;
  onClearAll: () => void;
}

const KIND_LABELS: Record<DeletedRecordKind, string> = {
  order: 'ออเดอร์',
  transaction: 'รายรับ-รายจ่าย',
  stockPurchase: 'ซื้อวัตถุดิบ',
  ingredient: 'วัตถุดิบ',
  menu: 'เมนูอาหาร',
};

function getKindIcon(kind: DeletedRecordKind) {
  switch (kind) {
    case 'order':
      return Receipt;
    case 'transaction':
      return Wallet;
    case 'stockPurchase':
      return Package;
    case 'ingredient':
      return Package;
    case 'menu':
      return BookOpen;
  }
}

export const TrashRestoreModal: React.FC<TrashRestoreModalProps> = ({
  open,
  onClose,
  deletedItems,
  isSaving,
  onRestore,
  onPurgeOne,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | DeletedRecordKind>('all');

  const filtered = useMemo(() => {
    return deletedItems.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      return matchesQuery(search, item.title, item.detail, KIND_LABELS[item.kind]);
    });
  }, [deletedItems, kindFilter, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trash-modal-title"
    >
      <div className="w-full sm:max-w-2xl bg-[#FFFDF9] border border-[#E8DEC8] rounded-t-3xl sm:rounded-3xl shadow-xl flex flex-col max-h-[88vh] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC8] flex items-center justify-between bg-[#FAF4E6]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#EDF6EE] text-[#2F7A4D] flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 id="trash-modal-title" className="font-display text-lg font-bold text-[#2F1D12]">
                ประวัติที่ลบและกู้คืนข้อมูล
              </h2>
              <p className="text-xs text-[#6D5748]">
                รายการที่ลบไว้ ({deletedItems.length} รายการ) — กดกู้คืนกลับเข้าสู่ร้านได้ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl hover:bg-[#E8DEC8]/60 flex items-center justify-center text-[#6D5748]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-[#E8DEC8] space-y-3 bg-white">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6D5748] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารายการที่ลบ เช่น เลขออเดอร์ ชื่อลูกค้า เมนู..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setKindFilter('all')}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                  kindFilter === 'all'
                    ? 'bg-[#2F7A4D] border-[#2F7A4D] text-white'
                    : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425]'
                }`}
              >
                ทั้งหมด ({deletedItems.length})
              </button>
              {(['order', 'transaction', 'stockPurchase', 'ingredient', 'menu'] as const).map(
                (k) => {
                  const count = deletedItems.filter((i) => i.kind === k).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setKindFilter(k)}
                      className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                        kindFilter === k
                          ? 'bg-[#2F7A4D] border-[#2F7A4D] text-white'
                          : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425]'
                      }`}
                    >
                      {KIND_LABELS[k]} ({count})
                    </button>
                  );
                }
              )}
            </div>

            {deletedItems.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                disabled={isSaving}
                className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
              >
                ล้างถาวรทั้งหมด
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E8DEC8] bg-white">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6D5748]">
              {deletedItems.length === 0
                ? 'ยังไม่มีประวัติรายการที่ถูกลบ'
                : 'ไม่พบรายการที่ตรงกับคำค้นหา'}
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = getKindIcon(item.kind);
              return (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#6D5748]">
                      <span className="inline-flex items-center gap-1 font-bold text-[#8F470A]">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{KIND_LABELS[item.kind]}</span>
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">ลบเมื่อ {formatThaiDateTime(item.deletedAt)}</span>
                    </div>
                    <p className="mt-1 font-semibold text-sm sm:text-base text-[#2F1D12]">
                      {item.title}
                    </p>
                    {item.detail && (
                      <p className="mt-0.5 text-xs text-[#6D5748]">{item.detail}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestore(item)}
                      disabled={isSaving}
                      className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                    >
                      <ArchiveRestore className="w-4 h-4" />
                      <span>กู้คืน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPurgeOne(item)}
                      disabled={isSaving}
                      className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบถาวร ${item.title}`}
                      title="ลบถาวร"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
