import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  MapPin,
  Package,
  Phone,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  User,
} from 'lucide-react';
import { Order, ShopData, StockPurchase, Transaction } from '../types';
import {
  formatBaht,
  formatQty,
  formatThaiDate,
  formatThaiDateTime,
  getBangkokDateString,
  getDeliverySlotLabel,
  getPeriodSummary,
  matchesQuery,
  SummaryPeriod,
} from '../utils/shopCalculations';

interface SummaryPageProps {
  data: ShopData;
  period: SummaryPeriod;
  onChangePeriod: (p: SummaryPeriod) => void;
  onDeleteOrder: (order: Order) => void;
  onDeleteStockPurchase: (purchase: StockPurchase) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onOpenTrash: () => void;
}

type HistoryTab = 'sales' | 'purchases' | 'ledger';

export const SummaryPage: React.FC<SummaryPageProps> = ({
  data,
  period,
  onChangePeriod,
  onDeleteOrder,
  onDeleteStockPurchase,
  onDeleteTransaction,
  onOpenTrash,
}) => {
  const [historyTab, setHistoryTab] = useState<HistoryTab>('sales');
  const [searchQuery, setSearchQuery] = useState('');

  const summary = useMemo(() => getPeriodSummary(data, period), [data, period]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of summary.transactions) {
      if (tx.type === 'รายจ่าย') {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [summary.transactions]);

  const topDishes = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const order of summary.orders) {
      for (const item of order.items) {
        const cur = map.get(item.menuId) || {
          name: item.menuName,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.qty;
        cur.revenue += item.lineTotal;
        map.set(item.menuId, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [summary.orders]);

  const dailyBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { date: string; orderCount: number; sales: number; expenses: number; net: number }
    >();
    const ensure = (d: string) => {
      let cur = map.get(d);
      if (!cur) {
        cur = { date: d, orderCount: 0, sales: 0, expenses: 0, net: 0 };
        map.set(d, cur);
      }
      return cur;
    };
    for (const o of summary.orders) {
      const d = getBangkokDateString(new Date(o.createdAt));
      const cur = ensure(d);
      cur.orderCount += 1;
      cur.sales += o.totalAmount;
    }
    for (const tx of summary.transactions) {
      const d = tx.date || getBangkokDateString(new Date(tx.createdAt));
      const cur = ensure(d);
      if (tx.type === 'รายรับ') cur.net += tx.amount;
      else {
        cur.expenses += tx.amount;
        cur.net -= tx.amount;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [summary.orders, summary.transactions]);

  const filteredSales = useMemo(
    () =>
      summary.orders.filter((o) =>
        matchesQuery(
          searchQuery,
          o.orderNumber,
          o.status,
          o.deliverySlot,
          getDeliverySlotLabel(o.deliverySlot),
          o.customerName,
          o.customerPhone,
          o.customerAddress,
          o.note,
          o.items.map((i) => i.menuName).join(' ')
        )
      ),
    [summary.orders, searchQuery]
  );

  const filteredPurchases = useMemo(
    () =>
      summary.stockPurchases.filter((p) =>
        matchesQuery(searchQuery, p.ingredientName, p.supplierNote, p.unit)
      ),
    [summary.stockPurchases, searchQuery]
  );

  const filteredLedger = useMemo(
    () =>
      summary.transactions.filter((t) =>
        matchesQuery(searchQuery, t.description, t.category, t.type, t.date)
      ),
    [summary.transactions, searchQuery]
  );

  const periodLabel =
    period === 'today'
      ? 'วันนี้'
      : period === '7days'
      ? '7 วันล่าสุด'
      : period === 'month'
      ? 'เดือนนี้'
      : 'ทั้งหมด';

  const isProfit = summary.netProfit >= 0;

  return (
    <div className="space-y-6">
      {/* Header + 1-Tap Today Summary Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2F1D12]">
            สรุปยอดขายและกำไร
          </h1>
          <p className="mt-0.5 text-sm text-[#6D5748]">
            กำลังแสดงสรุปช่วงเวลา: {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangePeriod('today')}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>เช็กยอดขาย-กำไรวันนี้</span>
          </button>

          <button
            type="button"
            onClick={onOpenTrash}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-[#2F1D12] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#2F7A4D]" />
            <span>กู้คืนที่ลบ ({(data.deletedItems || []).length})</span>
          </button>

          <div className="flex items-center gap-1 p-1 bg-white border border-[#E8DEC8] rounded-2xl">
            {(
              [
                { id: 'today', label: 'วันนี้' },
                { id: '7days', label: '7 วัน' },
                { id: 'month', label: 'เดือนนี้' },
                { id: 'all', label: 'ทั้งหมด' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangePeriod(p.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  period === p.id
                    ? 'bg-[#EDF6EE] text-[#25623D]'
                    : 'text-[#6D5748] hover:text-[#2F1D12]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Helpful Banner when viewing Today with existing backdated records */}
      {period === 'today' &&
        summary.orders.length === 0 &&
        summary.transactions.length === 0 &&
        (data.orders.length > 0 || data.transactions.length > 0) && (
          <div className="rounded-3xl bg-[#FFF4E6] border border-[#F0C98D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm font-medium text-[#753906]">
              มีข้อมูลออเดอร์/บัญชีจากวันก่อนหน้าอยู่ในระบบ ({data.orders.length} ออเดอร์ ·{' '}
              {data.transactions.length} รายการ)
            </p>
            <button
              type="button"
              onClick={() => onChangePeriod('all')}
              className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#C85A1E] hover:bg-[#A84A16] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              ดูสรุปทั้งหมดรวมย้อนหลัง
            </button>
          </div>
        )}

      {/* Main 3 Verdict Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-[#FFF9E6] border border-[#F2DF9F] p-5">
          <p className="text-sm font-semibold text-[#8A5D08]">ยอดขาย ({periodLabel})</p>
          <p className="mt-2 font-num text-3xl font-bold text-[#6E4904] tabular-nums">
            {formatBaht(summary.orderRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-[#8A5D08] tabular-nums">
            จาก {summary.orders.length} ออเดอร์ · รายรับรวม {formatBaht(summary.totalIncome)}
          </p>
        </div>

        <div className="rounded-3xl bg-[#FFF2EC] border border-[#F5D3C2] p-5">
          <p className="text-sm font-semibold text-[#A34220]">ค่าใช้จ่าย ({periodLabel})</p>
          <p className="mt-2 font-num text-3xl font-bold text-[#8B3517] tabular-nums">
            {formatBaht(summary.totalExpenses)}
          </p>
          <p className="mt-1.5 text-xs text-[#A34220] tabular-nums">
            ต้นทุนสูตรอาหารตามจานที่ขาย {formatBaht(summary.orderRecipeCost)}
          </p>
        </div>

        <div
          className={`rounded-3xl border p-5 ${
            isProfit
              ? 'bg-[#EDF6EE] border-[#C5E0C9]'
              : 'bg-red-50 border-red-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-sm font-semibold ${
                isProfit ? 'text-[#1D5131]' : 'text-red-900'
              }`}
            >
              สรุปผล ({periodLabel})
            </p>
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold ${
                isProfit ? 'text-[#2F7A4D]' : 'text-red-700'
              }`}
            >
              {isProfit ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
              <span>{isProfit ? 'กำไรสุทธิ' : 'ขาดทุนสุทธิ'}</span>
            </span>
          </div>
          <p
            className={`mt-2 font-num text-3xl font-bold tabular-nums ${
              isProfit ? 'text-[#1D5131]' : 'text-red-700'
            }`}
          >
            {formatBaht(summary.netProfit)}
          </p>
          <p className="mt-1.5 text-xs text-[#4B3425] tabular-nums">
            กำไรเบื้องต้นจากเมนู {formatBaht(summary.grossProfit)}
          </p>
        </div>
      </div>

      {/* Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-white border border-[#E8DEC8] p-5">
          <h2 className="font-display text-base font-bold text-[#2F1D12]">
            เมนูที่ขายได้ ({periodLabel})
          </h2>
          {topDishes.length === 0 ? (
            <p className="mt-4 text-sm text-[#6D5748]">ยังไม่มียอดขายในช่วงเวลานี้</p>
          ) : (
            <div className="mt-3 divide-y divide-[#E8DEC8]">
              {topDishes.map((d) => (
                <div
                  key={d.name}
                  className="py-2.5 flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-[#2F1D12]">{d.name}</span>
                  <div className="font-num tabular-nums text-right">
                    <span className="text-[#6D5748] mr-3">{d.qty} จาน</span>
                    <span className="font-bold text-[#2F7A4D]">
                      {formatBaht(d.revenue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white border border-[#E8DEC8] p-5">
          <h2 className="font-display text-base font-bold text-[#2F1D12]">
            ค่าใช้จ่ายแยกตามหมวด ({periodLabel})
          </h2>
          {expenseByCategory.length === 0 ? (
            <p className="mt-4 text-sm text-[#6D5748]">ยังไม่มีรายจ่ายในช่วงเวลานี้</p>
          ) : (
            <div className="mt-3 divide-y divide-[#E8DEC8]">
              {expenseByCategory.map(([cat, total]) => (
                <div
                  key={cat}
                  className="py-2.5 flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-[#2F1D12]">{cat}</span>
                  <span className="font-num font-bold text-[#C94B38] tabular-nums">
                    {formatBaht(total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Breakdown (Useful for checking historical backdated days) */}
      {dailyBreakdown.length > 0 && (
        <section className="rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8DEC8] flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#2F1D12]">
              สรุปยอดขายและกำไรแยกตามวัน ({dailyBreakdown.length} วัน)
            </h2>
            <span className="text-xs text-[#6D5748]">เรียงจากวันล่าสุด</span>
          </div>
          <div className="divide-y divide-[#E8DEC8]">
            {dailyBreakdown.map((day) => (
              <div
                key={day.date}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-[#2F1D12]">{formatThaiDate(day.date)}</span>
                  <span className="text-xs text-[#6D5748] tabular-nums">
                    ({day.orderCount} ออเดอร์)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-num tabular-nums text-xs sm:text-sm">
                  <span className="text-[#8A5D08]">ขาย {formatBaht(day.sales)}</span>
                  <span className="text-[#A34220]">จ่าย {formatBaht(day.expenses)}</span>
                  <span
                    className={`font-bold ${
                      day.net >= 0 ? 'text-[#2F7A4D]' : 'text-red-700'
                    }`}
                  >
                    สุทธิ {formatBaht(day.net)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* History Explorer */}
      <section className="rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E8DEC8] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl overflow-x-auto self-start">
            {(
              [
                { id: 'sales', label: `ประวัติการขาย (${filteredSales.length})`, icon: Receipt },
                { id: 'purchases', label: `ประวัติซื้อวัตถุดิบ (${filteredPurchases.length})`, icon: Package },
                { id: 'ledger', label: `รายรับ-รายจ่าย (${filteredLedger.length})`, icon: History },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setHistoryTab(t.id)}
                  className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    historyTab === t.id
                      ? 'bg-[#2F7A4D] text-white'
                      : 'text-[#6D5748] hover:text-[#2F1D12]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-5 h-5 text-[#6D5748] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาประวัติย้อนหลัง..."
              className="w-full min-h-[46px] pl-11 pr-4 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>
        </div>

        {historyTab === 'sales' && (
          <div className="divide-y divide-[#E8DEC8]">
            {filteredSales.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6D5748]">
                ไม่พบประวัติการขายในช่วงเวลานี้
              </div>
            ) : (
              filteredSales.map((o) => (
                <div
                  key={o.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6D5748]">
                      <span className="font-num font-bold text-[#2F1D12]">
                        #{o.orderNumber}
                      </span>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          o.status === 'เสร็จแล้ว' ? 'text-[#2F7A4D]' : 'text-[#D96B27]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{o.status}</span>
                      </span>
                      {o.deliverySlot && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-[#8F470A] font-semibold tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{getDeliverySlotLabel(o.deliverySlot)}</span>
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatThaiDateTime(o.createdAt)}</span>
                    </div>
                    <p className="mt-1 font-medium text-[#2F1D12]">
                      {o.items.map((i) => `${i.menuName} × ${i.qty}`).join(' , ')}
                    </p>
                    {(o.customerName || o.customerPhone || o.customerAddress) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B3425]">
                        {o.customerName && (
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <User className="w-3.5 h-3.5 text-[#6D5748]" />
                            <span>คุณ{o.customerName.replace(/^คุณ/, '')}</span>
                          </span>
                        )}
                        {o.customerPhone && (
                          <span className="inline-flex items-center gap-1 font-num">
                            <Phone className="w-3.5 h-3.5 text-[#2F7A4D]" />
                            <span>{o.customerPhone}</span>
                          </span>
                        )}
                        {o.customerAddress && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#C85A1E]" />
                            <span>ส่งที่ {o.customerAddress}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <p className="font-num font-bold text-base text-[#2F1D12] tabular-nums">
                        {formatBaht(o.totalAmount)}
                      </p>
                      <p className="text-xs text-[#2F7A4D] tabular-nums">
                        กำไรเมนู {formatBaht(o.profit)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteOrder(o)}
                      className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบออเดอร์ #${o.orderNumber}`}
                      title="ลบออเดอร์นี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {historyTab === 'purchases' && (
          <div className="divide-y divide-[#E8DEC8]">
            {filteredPurchases.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6D5748]">
                ไม่พบประวัติการซื้อวัตถุดิบในช่วงเวลานี้
              </div>
            ) : (
              filteredPurchases.map((p) => (
                <div
                  key={p.id}
                  className="p-4 sm:px-5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-[#2F1D12]">
                      {p.ingredientName} (+{formatQty(p.qtyAdded)} {p.unit})
                    </p>
                    <p className="text-xs text-[#6D5748]">
                      {formatThaiDateTime(p.createdAt)}
                      {p.supplierNote ? ` · ${p.supplierNote}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <p className="font-num font-bold text-[#2F1D12] tabular-nums">
                      {formatBaht(p.totalCost)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onDeleteStockPurchase(p)}
                      className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบรายการซื้อ ${p.ingredientName}`}
                      title="ลบรายการนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {historyTab === 'ledger' && (
          <div className="divide-y divide-[#E8DEC8]">
            {filteredLedger.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6D5748]">
                ไม่พบรายการรายรับ-รายจ่ายในช่วงเวลานี้
              </div>
            ) : (
              filteredLedger.map((tx) => (
                <div
                  key={tx.id}
                  className="p-4 sm:px-5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-[#6D5748]">
                      <span
                        className={`font-bold ${
                          tx.type === 'รายรับ' ? 'text-[#2F7A4D]' : 'text-[#C94B38]'
                        }`}
                      >
                        {tx.type}
                      </span>
                      {' · '}
                      {tx.category}
                      {' · '}
                      <span className="font-semibold">{formatThaiDate(tx.date)}</span>
                    </p>
                    <p className="mt-0.5 font-medium text-[#2F1D12]">{tx.description}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <p
                      className={`font-num font-bold tabular-nums ${
                        tx.type === 'รายรับ' ? 'text-[#2F7A4D]' : 'text-[#C94B38]'
                      }`}
                    >
                      {tx.type === 'รายรับ' ? '+' : '-'}
                      {formatBaht(tx.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx)}
                      className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบรายการ ${tx.description}`}
                      title="ลบรายการนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
