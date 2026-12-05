import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ShopData, Transaction, TransactionType, UndoAction } from '../types';
import {
  formatBaht,
  formatThaiDate,
  getBangkokDateString,
  matchesQuery,
} from '../utils/shopCalculations';

interface LedgerPageProps {
  data: ShopData;
  isSaving: boolean;
  lastUndo: UndoAction | null;
  onAddTransaction: (params: {
    type: TransactionType;
    category: string;
    description: string;
    amount: number;
    date: string;
  }) => Promise<void>;
  onDeleteTransaction: (tx: Transaction) => void;
  onRequestUndo: (undo: UndoAction) => void;
  onOpenTrash: () => void;
}

const INCOME_CATEGORIES = ['รายได้จากการขาย', 'รายรับอื่น ๆ'];
const EXPENSE_CATEGORIES = [
  'ค่าวัตถุดิบ',
  'ค่าน้ำ',
  'ค่าไฟ',
  'ค่าแก๊สหุงต้ม',
  'ค่ากล่อง / ถุง',
  'ค่าใช้จ่ายอื่น ๆ',
];

export const LedgerPage: React.FC<LedgerPageProps> = ({
  data,
  isSaving,
  lastUndo,
  onAddTransaction,
  onDeleteTransaction,
  onRequestUndo,
  onOpenTrash,
}) => {
  const [txType, setTxType] = useState<TransactionType>('รายจ่าย');
  const [category, setCategory] = useState('ค่าวัตถุดิบ');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => getBangkokDateString());
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');

  const categories = txType === 'รายรับ' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeSwitch = (next: TransactionType) => {
    setTxType(next);
    setCategory(next === 'รายรับ' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('กรุณากรอกจำนวนเงินให้มากกว่า 0');
      return;
    }
    const cleanDesc = description.trim() || category;
    setFormError(null);

    await onAddTransaction({
      type: txType,
      category,
      description: cleanDesc,
      amount: numAmount,
      date,
    });
    setDescription('');
    setAmount('');
  };

  const filteredTx = useMemo(() => {
    return [...data.transactions]
      .sort((a, b) => {
        const dateDiff = (b.date || '').localeCompare(a.date || '');
        if (dateDiff !== 0) return dateDiff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .filter((t) => {
        if (filterType !== 'all' && t.type !== filterType) return false;
        return matchesQuery(searchQuery, t.description, t.category, t.type, t.date);
      });
  }, [data.transactions, filterType, searchQuery]);

  const todayStr = getBangkokDateString();
  const todayIncome = data.transactions
    .filter((t) => t.date === todayStr && t.type === 'รายรับ')
    .reduce((s, t) => s + t.amount, 0);
  const todayExpense = data.transactions
    .filter((t) => t.date === todayStr && t.type === 'รายจ่าย')
    .reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2F1D12]">
            รายรับ-รายจ่าย
          </h1>
          <p className="mt-0.5 text-sm text-[#6D5748] tabular-nums">
            วันนี้: รายรับ {formatBaht(todayIncome)} · รายจ่าย {formatBaht(todayExpense)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onOpenTrash}
            className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-[#2F1D12] text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#2F7A4D]" />
            <span>กู้คืนที่ลบ ({(data.deletedItems || []).length})</span>
          </button>

          {lastUndo && (
            <button
              type="button"
              onClick={() => onRequestUndo(lastUndo)}
              disabled={isSaving}
              className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#F3C88B] bg-[#FFF4E6] hover:bg-[#FFE8CC] text-[#8F470A] text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ย้อนรายการล่าสุด</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-3xl bg-white border border-[#E8DEC8] p-5 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#2F1D12]">
            บันทึกรายการใหม่
          </h2>

          <div className="grid grid-cols-2 gap-2 p-1 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl">
            <button
              type="button"
              onClick={() => handleTypeSwitch('รายรับ')}
              className={`min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                txType === 'รายรับ'
                  ? 'bg-[#2F7A4D] text-white'
                  : 'text-[#6D5748] hover:text-[#2F1D12]'
              }`}
            >
              <ArrowDownCircle className="w-4 h-4" />
              <span>รายรับ</span>
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('รายจ่าย')}
              className={`min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                txType === 'รายจ่าย'
                  ? 'bg-[#C94B38] text-white'
                  : 'text-[#6D5748] hover:text-[#2F1D12]'
              }`}
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>รายจ่าย</span>
            </button>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
              หมวดหมู่
            </label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors ${
                    category === cat
                      ? 'bg-[#EDF6EE] border-[#2F7A4D] text-[#25623D] font-semibold'
                      : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425] hover:bg-[#F3EAD6]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
              จำนวนเงิน (บาท)
            </label>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-xl font-bold text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                รายละเอียด
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`เช่น ${category}`}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm focus:outline-none focus:border-[#2F7A4D]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                วันที่
              </label>
              <input
                type="date"
                max={getBangkokDateString()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-sm focus:outline-none focus:border-[#2F7A4D]"
              />
            </div>
          </div>

          {formError && (
            <p className="text-sm font-medium text-red-700">{formError}</p>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="w-full min-h-[52px] rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Plus className="w-5 h-5" />
            )}
            <span>{isSaving ? 'กำลังบันทึกและตรวจสอบ...' : 'บันทึกรายรับ-รายจ่าย'}</span>
          </button>
        </form>

        {/* History List */}
        <section className="lg:col-span-7 rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E8DEC8] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#2F1D12]">
                รายการย้อนหลัง
              </h2>
              <div className="flex items-center gap-1 p-1 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl self-start">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'รายรับ', label: 'รายรับ' },
                    { id: 'รายจ่าย', label: 'รายจ่าย' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterType(tab.id)}
                    className={`min-h-[38px] px-3 py-1 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      filterType === tab.id
                        ? 'bg-[#2F7A4D] text-white'
                        : 'text-[#6D5748] hover:text-[#2F1D12]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-5 h-5 text-[#6D5748] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหารายการย้อนหลัง เช่น ค่าน้ำ ค่าไฟ หมู ไก่..."
                className="w-full min-h-[46px] pl-11 pr-4 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm focus:outline-none focus:border-[#2F7A4D]"
              />
            </div>
          </div>

          {filteredTx.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6D5748]">
              ไม่พบรายการรายรับ-รายจ่ายที่ค้นหา
            </div>
          ) : (
            <div className="divide-y divide-[#E8DEC8]">
              {filteredTx.map((tx) => (
                <div
                  key={tx.id}
                  className="p-4 sm:px-5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#6D5748]">
                      <span
                        className={`font-bold ${
                          tx.type === 'รายรับ' ? 'text-[#2F7A4D]' : 'text-[#C94B38]'
                        }`}
                      >
                        {tx.type}
                      </span>
                      <span>·</span>
                      <span>{tx.category}</span>
                      <span>·</span>
                      <span className="tabular-nums font-semibold">{formatThaiDate(tx.date)}</span>
                    </div>
                    <p className="mt-1 font-semibold text-base text-[#2F1D12] truncate">
                      {tx.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <p
                      className={`font-num text-lg font-bold tabular-nums ${
                        tx.type === 'รายรับ' ? 'text-[#2F7A4D]' : 'text-[#C94B38]'
                      }`}
                    >
                      {tx.type === 'รายรับ' ? '+' : '-'}
                      {formatBaht(tx.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx)}
                      disabled={isSaving}
                      className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบรายการ ${tx.description}`}
                      title="ลบรายการนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
