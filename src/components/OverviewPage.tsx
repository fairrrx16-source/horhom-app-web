import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  History,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  User,
} from 'lucide-react';
import { DeliverySlot, MainTab, Order, ShopData } from '../types';
import {
  DELIVERY_SLOTS,
  formatBaht,
  formatQty,
  formatThaiTime,
  getDeliverySlotLabel,
  getLowStockIngredients,
  getTodayMetrics,
} from '../utils/shopCalculations';
import { HorhomAppIcon } from './HorhomLogo';

interface OverviewPageProps {
  data: ShopData;
  onNavigate: (tab: MainTab) => void;
  onQuickTodaySummary: () => void;
  onCompleteOrder: (order: Order) => void;
  onDeleteOrder: (order: Order) => void;
  onOpenTrash: () => void;
  onResetData: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  data,
  onNavigate,
  onQuickTodaySummary,
  onCompleteOrder,
  onDeleteOrder,
  onOpenTrash,
  onResetData,
}) => {
  const [slotFilter, setSlotFilter] = useState<'all' | DeliverySlot>('all');
  const metrics = getTodayMetrics(data);
  const lowStock = getLowStockIngredients(data.ingredients);

  const visiblePendingOrders = useMemo(() => {
    if (slotFilter === 'all') return metrics.pendingOrders;
    return metrics.pendingOrders.filter((o) => o.deliverySlot === slotFilter);
  }, [metrics.pendingOrders, slotFilter]);

  return (
    <div className="space-y-6">
      {/* Cozy Homey Welcome Header with High-Contrast Cocoa Backdrop */}
      <div className="rounded-3xl bg-gradient-to-r from-[#4B2D1B] via-[#59351F] to-[#432716] border border-[#6E442A] p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-5 shadow-sm text-[#FFF8EC]">
        <div className="flex items-center gap-4">
          <HorhomAppIcon
            sizeClass="w-20 h-20 sm:w-24 sm:h-24"
            roundedClass="rounded-2xl"
          />
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-[#ECCB9F] uppercase">
              HORHOM · ครัวข้าวเด็กหอ
            </p>
            <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#FFF8EC] text-balance">
              ร้านหอหอม · Horhom
            </h1>
            <p className="mt-1 text-sm sm:text-base text-[#EBD4B7]">
              เมนูพร้อมขาย {data.menus.filter((m) => m.active).length} เมนู · ออเดอร์ค้างทำ{' '}
              {metrics.pendingOrders.length} รายการ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onQuickTodaySummary}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E8D2B0] bg-[#FFF7E8] text-[#4A2C19] hover:bg-[#F8EAD1] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 text-[#2F7A4D]" />
            <span>ดูยอดขาย-กำไรวันนี้</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="min-h-[48px] px-5 py-2.5 rounded-2xl border border-[#499C6B] bg-[#2F7A4D] hover:bg-[#25623D] text-white font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shadow-xs"
          >
            <Plus className="w-5 h-5" />
            <span>รับออเดอร์ใหม่</span>
          </button>
        </div>
      </div>

      {/* Low Stock Alert Banner */}
      {lowStock.length > 0 && (
        <div className="rounded-3xl bg-[#FFF4E6] border border-[#F0C98D] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFE5C2] text-[#9A4E0B] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#753906] text-base">
                แจ้งเตือน: วัตถุดิบเหลือน้อยกว่าเกณฑ์ {lowStock.length} รายการ
              </h2>
              <p className="mt-1 text-sm text-[#8F470A]">
                {lowStock
                  .map(
                    (i) =>
                      `${i.name} (เหลือ ${formatQty(i.stockQty)} ${i.unit} / ขั้นต่ำ ${formatQty(i.minThreshold)} ${i.unit})`
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#C85A1E] hover:bg-[#A84A16] text-white text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <span>ไปเติมวัตถุดิบ</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Homey Pastel KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-3xl bg-[#EDF6EE] border border-[#C5E0C9] p-4 sm:p-5">
          <p className="text-sm font-semibold text-[#25623D]">ยอดขายวันนี้</p>
          <p className="mt-2 font-num text-2xl sm:text-3xl font-bold text-[#1D5131] tabular-nums">
            {formatBaht(metrics.todaySales)}
          </p>
          <p className="mt-1.5 text-xs text-[#3C6E4F]">รวมทุกออเดอร์วันนี้</p>
        </div>

        <div className="rounded-3xl bg-[#FFF7E2] border border-[#EEDBA8] p-4 sm:p-5">
          <p className="text-sm font-semibold text-[#8C5B0A]">จำนวนออเดอร์วันนี้</p>
          <p className="mt-2 font-num text-2xl sm:text-3xl font-bold text-[#633E05] tabular-nums">
            {metrics.todayOrderCount}
          </p>
          <p className="mt-1.5 text-xs text-[#8C5B0A]">
            กำลังทำ {metrics.pendingOrders.length} · เสร็จแล้ว{' '}
            {Math.max(0, metrics.todayOrderCount - metrics.pendingOrders.length)}
          </p>
        </div>

        <div className="rounded-3xl bg-[#EEF6FB] border border-[#C6DFF0] p-4 sm:p-5">
          <p className="text-sm font-semibold text-[#1F5C8E]">กำไรเบื้องต้นวันนี้</p>
          <p
            className={`mt-2 font-num text-2xl sm:text-3xl font-bold tabular-nums ${
              metrics.todayGrossProfit >= 0 ? 'text-[#184B75]' : 'text-red-700'
            }`}
          >
            {formatBaht(metrics.todayGrossProfit)}
          </p>
          <p className="mt-1.5 text-xs text-[#2D699B]">
            หักต้นทุนสูตรอาหาร {formatBaht(metrics.todayRecipeCost)}
          </p>
        </div>

        <div className="rounded-3xl bg-[#FCF0EA] border border-[#F0D1C2] p-4 sm:p-5">
          <p className="text-sm font-semibold text-[#A34220]">ค่าใช้จ่ายวันนี้</p>
          <p className="mt-2 font-num text-2xl sm:text-3xl font-bold text-[#823217] tabular-nums">
            {formatBaht(metrics.todayExpenses)}
          </p>
          <p className="mt-1.5 text-xs text-[#A34220]">
            คงเหลือเงินสดวันนี้ {formatBaht(metrics.todayNetCashflow)}
          </p>
        </div>
      </div>

      {/* Pending / In-Progress Orders */}
      <section className="rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC8] space-y-3 bg-[#FFFDF9]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-[#C85A1E]" />
              <h2 className="font-display text-lg font-bold text-[#2F1D12]">
                รายการออเดอร์ที่ต้องทำและจัดส่ง
              </h2>
            </div>
            <span className="text-sm font-medium text-[#6D5748]">
              ค้างทำ {metrics.pendingOrders.length} ออเดอร์
            </span>
          </div>

          {metrics.pendingOrders.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSlotFilter('all')}
                className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  slotFilter === 'all'
                    ? 'bg-[#2F1D12] border-[#2F1D12] text-white'
                    : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425] hover:bg-[#F3EAD6]'
                }`}
              >
                ทุกรอบ ({metrics.pendingOrders.length})
              </button>
              {DELIVERY_SLOTS.map((slot) => {
                const count = metrics.pendingOrders.filter(
                  (o) => o.deliverySlot === slot.id
                ).length;
                const active = slotFilter === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSlotFilter(slot.id)}
                    className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C85A1E] border-[#C85A1E] text-white'
                        : 'bg-[#FFF7E2] border-[#EEDBA8] text-[#754308] hover:bg-[#FFEFCA]'
                    }`}
                  >
                    {slot.label} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {visiblePendingOrders.length === 0 ? (
          <div className="p-8 sm:p-10 text-center">
            <div className="w-14 h-14 rounded-3xl bg-[#EDF6EE] text-[#2F7A4D] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <p className="mt-3 font-bold text-base text-[#2F1D12]">
              {metrics.pendingOrders.length === 0
                ? 'ยังไม่มีออเดอร์ค้างทำในตอนนี้'
                : 'ยังไม่มีออเดอร์ค้างทำในรอบส่งนี้'}
            </p>
            <p className="mt-1 text-sm text-[#6D5748]">
              กดปุ่มรับออเดอร์ใหม่เพื่อจดรายการให้ลูกค้าได้เลย
            </p>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="mt-4 min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>ไปหน้ารับออเดอร์</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E8DEC8]">
            {visiblePendingOrders.map((order) => (
              <div
                key={order.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF4E6]/60 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-num font-bold text-[#2F1D12]">
                      #{order.orderNumber}
                    </span>
                    <span aria-hidden="true" className="text-[#6D5748]">
                      ·
                    </span>
                    <span className="text-[#C85A1E] font-semibold">กำลังทำ</span>
                    {order.deliverySlot && (
                      <>
                        <span aria-hidden="true" className="text-[#6D5748]">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFF4E6] border border-[#F0C98D] text-xs font-bold text-[#8F470A] tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{getDeliverySlotLabel(order.deliverySlot)}</span>
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#6D5748]">
                      ·
                    </span>
                    <span className="text-[#6D5748] tabular-nums text-xs">
                      สั่ง {formatThaiTime(order.createdAt)} น.
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-base font-medium text-[#2F1D12]">
                    {order.items.map((item, idx) => (
                      <span key={`${order.id}-${idx}`}>
                        {item.menuName} × {item.qty}
                      </span>
                    ))}
                  </div>

                  {(order.customerName || order.customerPhone || order.customerAddress) && (
                    <div className="mt-2 rounded-2xl bg-[#FAF4E6] border border-[#E8DEC8] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#2F1D12]">
                      {order.customerName && (
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <User className="w-4 h-4 text-[#6D5748] shrink-0" />
                          <span>คุณ{order.customerName.replace(/^คุณ/, '')}</span>
                        </span>
                      )}
                      {order.customerPhone && (
                        <a
                          href={`tel:${order.customerPhone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center gap-1.5 font-num font-semibold text-[#2F7A4D] underline underline-offset-2"
                        >
                          <Phone className="w-4 h-4 shrink-0" />
                          <span>{order.customerPhone}</span>
                        </a>
                      )}
                      {order.customerAddress && (
                        <span className="inline-flex items-center gap-1.5 text-[#4B3425]">
                          <MapPin className="w-4 h-4 text-[#C85A1E] shrink-0" />
                          <span>ส่งที่ {order.customerAddress}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {order.note && (
                    <p className="mt-1 text-sm text-[#6D5748]">หมายเหตุ: {order.note}</p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <div className="text-left sm:text-right mr-1">
                    <p className="font-num text-lg font-bold text-[#2F1D12] tabular-nums">
                      {formatBaht(order.totalAmount)}
                    </p>
                    <p className="text-xs text-[#2F7A4D] tabular-nums">
                      กำไร {formatBaht(order.profit)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCompleteOrder(order)}
                    className="min-h-[48px] px-4 sm:px-5 py-2.5 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ทำเสร็จแล้ว</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteOrder(order)}
                    className="min-h-[48px] min-w-[48px] px-3 py-2.5 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                    aria-label={`ลบออเดอร์ #${order.orderNumber}`}
                    title="ลบออเดอร์นี้"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Trash & Reset Shop Data Section */}
      <section className="rounded-3xl bg-[#FFFDF9] border border-[#E8DEC8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#2F1D12]">
            จัดการประวัติที่ลบ และเริ่มนับยอดร้านใหม่
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-[#6D5748]">
            กู้คืนรายการที่เผลอลบ หรือล้างยอดออเดอร์และบัญชีทั้งหมดให้เริ่มจากศูนย์
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTrash}
            className="min-h-[46px] px-4 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] hover:bg-[#F3EAD6] text-[#2F1D12] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#2F7A4D]" />
            <span>กู้คืนที่ลบ ({(data.deletedItems || []).length})</span>
          </button>
          <button
            type="button"
            onClick={onResetData}
            className="min-h-[46px] px-4 py-2 rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>รีเซ็ตข้อมูลทั้งหมด</span>
          </button>
        </div>
      </section>
    </div>
  );
};
