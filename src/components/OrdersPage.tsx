import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  User,
  Utensils,
} from 'lucide-react';
import {
  DeliverySlot,
  MenuItem,
  Order,
  OrderStatus,
  RecipeItem,
  ShopData,
  UndoAction,
} from '../types';
import {
  DELIVERY_SLOTS,
  formatBaht,
  formatThaiDate,
  formatThaiDateTime,
  getBangkokDateString,
  getDefaultDeliverySlot,
  getDeliverySlotLabel,
  getMenuCostPerServing,
  getMenuSoldCountMap,
  getSortedPopularMenus,
  getTodayMetrics,
  matchesQuery,
  shiftBangkokDateString,
} from '../utils/shopCalculations';
import { getMenuTheme } from './HorhomLogo';
import { MenuRecipeModal } from './MenuRecipeModal';

interface OrdersPageProps {
  data: ShopData;
  isSaving: boolean;
  lastUndo: UndoAction | null;
  onSubmitOrder: (params: {
    cart: Record<string, number>;
    note: string;
    deliverySlot?: DeliverySlot;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    orderDate?: string;
    status?: OrderStatus;
    deductStock?: boolean;
  }) => Promise<void>;
  onCompleteOrder: (order: Order) => void;
  onDeleteOrder: (order: Order) => void;
  onRequestUndo: (undo: UndoAction) => void;
  onOpenTrash: () => void;
  onSaveMenuAndRecipe: (
    menu: MenuItem,
    recipeLines: RecipeItem[],
    isNew: boolean
  ) => Promise<void>;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  data,
  isSaving,
  lastUndo,
  onSubmitOrder,
  onCompleteOrder,
  onDeleteOrder,
  onRequestUndo,
  onOpenTrash,
  onSaveMenuAndRecipe,
}) => {
  const todayStr = getBangkokDateString();
  const yesterdayStr = shiftBangkokDateString(-1);

  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderDate, setOrderDate] = useState<string>(() => todayStr);
  const [markDoneImmediately, setMarkDoneImmediately] = useState<boolean>(false);
  const [deductStock, setDeductStock] = useState<boolean>(true);
  const [deliverySlot, setDeliverySlot] = useState<DeliverySlot | undefined>(() =>
    getDefaultDeliverySlot()
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [note, setNote] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [slotFilter, setSlotFilter] = useState<'all' | DeliverySlot>('all');
  const [listScope, setListScope] = useState<'selectedDate' | 'today' | 'all'>('selectedDate');
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const isBackdated = orderDate !== todayStr;

  const handleOrderDateChange = (nextDate: string) => {
    const clean = nextDate || todayStr;
    setOrderDate(clean);
    if (clean < todayStr) {
      setMarkDoneImmediately(true);
      setDeductStock(false);
    } else {
      setMarkDoneImmediately(false);
      setDeductStock(true);
    }
    setListScope('selectedDate');
  };

  const popularMenus = useMemo(
    () => getSortedPopularMenus(data.menus, data.orders),
    [data.menus, data.orders]
  );
  const soldCounts = useMemo(() => getMenuSoldCountMap(data.orders), [data.orders]);

  const filteredMenus = useMemo(
    () => popularMenus.filter((m) => matchesQuery(searchQuery, m.name)),
    [popularMenus, searchQuery]
  );

  const todayMetrics = useMemo(() => getTodayMetrics(data), [data]);

  const scopedOrders = useMemo(() => {
    const base =
      listScope === 'all'
        ? [...data.orders]
        : listScope === 'today'
        ? data.orders.filter(
            (o) => getBangkokDateString(new Date(o.createdAt)) === todayStr
          )
        : data.orders.filter(
            (o) => getBangkokDateString(new Date(o.createdAt)) === orderDate
          );
    return base.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [data.orders, listScope, orderDate, todayStr]);

  const scopedTotalSales = useMemo(
    () => scopedOrders.reduce((s, o) => s + o.totalAmount, 0),
    [scopedOrders]
  );

  const filteredScopedOrders = useMemo(() => {
    return scopedOrders.filter((o) => {
      if (orderFilter === 'pending' && o.status !== 'กำลังทำ') return false;
      if (orderFilter === 'done' && o.status !== 'เสร็จแล้ว') return false;
      if (slotFilter !== 'all' && o.deliverySlot !== slotFilter) return false;
      if (!searchQuery.trim()) return true;
      const itemNames = o.items.map((i) => i.menuName).join(' ');
      return matchesQuery(
        searchQuery,
        o.orderNumber,
        itemNames,
        o.deliverySlot,
        getDeliverySlotLabel(o.deliverySlot),
        o.customerName,
        o.customerPhone,
        o.customerAddress,
        o.note
      );
    });
  }, [scopedOrders, orderFilter, slotFilter, searchQuery]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menuId, qty]) => {
        const menu = data.menus.find((m) => m.id === menuId);
        if (!menu) return null;
        const unitCost = getMenuCostPerServing(menu.id, data.recipes, data.ingredients);
        return {
          menu,
          qty,
          unitCost,
          lineTotal: menu.price * qty,
          lineCost: unitCost * qty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, data.menus, data.recipes, data.ingredients]);

  const cartTotalAmount = cartItems.reduce((s, item) => s + item.lineTotal, 0);
  const cartTotalCost = cartItems.reduce((s, item) => s + item.lineCost, 0);
  const cartProfit = cartTotalAmount - cartTotalCost;
  const cartQtyTotal = cartItems.reduce((s, item) => s + item.qty, 0);

  const updateQty = (menuId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[menuId] || 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[menuId];
        return copy;
      }
      return { ...prev, [menuId]: nextQty };
    });
  };

  const handleCheckout = async () => {
    if (cartItems.length === 0 || isSaving) return;
    await onSubmitOrder({
      cart,
      note,
      deliverySlot,
      customerName,
      customerPhone,
      customerAddress,
      orderDate,
      status: markDoneImmediately ? 'เสร็จแล้ว' : 'กำลังทำ',
      deductStock,
    });
    setCart({});
    setDeliverySlot(getDefaultDeliverySlot());
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setNote('');
  };

  const renderMenuCard = (menu: MenuItem, isTopRanked: boolean) => {
    const qtyInCart = cart[menu.id] || 0;
    const unitCost = getMenuCostPerServing(menu.id, data.recipes, data.ingredients);
    const unitProfit = menu.price - unitCost;
    const sold = soldCounts.get(menu.id) || 0;
    const theme = getMenuTheme(menu.colorTheme);

    return (
      <div
        key={menu.id}
        className={`rounded-3xl border transition-colors overflow-hidden flex flex-col ${
          theme.cardBg
        } ${
          qtyInCart > 0
            ? 'border-[#2F7A4D] ring-2 ring-[#2F7A4D]/30'
            : theme.cardBorder
        }`}
      >
        <button
          type="button"
          onClick={() => updateQty(menu.id, 1)}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7A4D] flex-1 flex flex-col"
        >
          <div className="relative aspect-[4/3] w-full bg-white/70 overflow-hidden">
            {menu.imagePath ? (
              <img
                src={menu.imagePath}
                alt={menu.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className={`w-full h-full flex flex-col items-center justify-center ${theme.accentText} gap-2 px-4 text-center`}>
                <div className="w-14 h-14 rounded-2xl bg-white/85 flex items-center justify-center shadow-xs">
                  <Utensils className="w-7 h-7" />
                </div>
                <span className="font-display text-sm font-bold">{menu.name}</span>
              </div>
            )}
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between bg-white">
            <div>
              {isTopRanked && (
                <p className={`text-xs font-semibold ${theme.accentText} flex items-center gap-1 mb-1`}>
                  <Flame className="w-3.5 h-3.5" />
                  <span>ขายบ่อย · สั่งแล้ว {sold} จาน</span>
                </p>
              )}
              <h3 className="font-display font-bold text-lg text-[#2F1D12] leading-snug">
                {menu.name}
              </h3>
              <p className="mt-1 text-xs text-[#6D5748] tabular-nums">
                ต้นทุน {formatBaht(unitCost)} · กำไร {formatBaht(unitProfit)}/จาน
              </p>
            </div>
            <p className="mt-3 font-num text-2xl font-bold text-[#2F7A4D] tabular-nums">
              {formatBaht(menu.price)}
            </p>
          </div>
        </button>

        <div className="px-4 pb-4 pt-1 bg-white flex items-center justify-between gap-2">
          {qtyInCart === 0 ? (
            <button
              type="button"
              onClick={() => updateQty(menu.id, 1)}
              className={`w-full min-h-[48px] rounded-2xl font-bold flex items-center justify-center gap-2 transition-colors ${theme.softBtn}`}
            >
              <Plus className="w-5 h-5" />
              <span>เพิ่มลงออเดอร์</span>
            </button>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl p-1">
              <button
                type="button"
                onClick={() => updateQty(menu.id, -1)}
                className="min-h-[44px] min-w-[48px] rounded-xl bg-white border border-[#E8DEC8] text-[#2F1D12] hover:bg-[#F3EAD6] flex items-center justify-center"
                aria-label={`ลด ${menu.name}`}
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="font-num text-lg font-bold text-[#2F1D12] tabular-nums">
                {qtyInCart}
              </span>
              <button
                type="button"
                onClick={() => updateQty(menu.id, 1)}
                className="min-h-[44px] min-w-[48px] rounded-xl bg-[#2F7A4D] text-white hover:bg-[#25623D] flex items-center justify-center"
                aria-label={`เพิ่ม ${menu.name}`}
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Add Menu Shortcut + Undo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2F1D12]">
            รับออเดอร์
          </h1>
          <p className="mt-0.5 text-sm text-[#6D5748]">
            เมนูขายบ่อยอยู่ด้านบน · วันนี้ขายได้ {formatBaht(todayMetrics.todaySales)} ({todayMetrics.todayOrderCount} ออเดอร์)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAddMenuOpen(true)}
            className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#C5E0C9] bg-[#EDF6EE] hover:bg-[#E1F1E3] text-[#25623D] font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มเมนูใหม่</span>
          </button>

          <button
            type="button"
            onClick={onOpenTrash}
            className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-[#2F1D12] font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#2F7A4D]" />
            <span>กู้คืนที่ลบ ({(data.deletedItems || []).length})</span>
          </button>

          {lastUndo?.kind === 'order' && (
            <button
              type="button"
              onClick={() => onRequestUndo(lastUndo)}
              disabled={isSaving}
              className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#F3C88B] bg-[#FFF4E6] hover:bg-[#FFE8CC] text-[#8F470A] font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ย้อนออเดอร์ล่าสุด</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Search */}
      <div className="relative">
        <Search className="w-5 h-5 text-[#6D5748] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ค้นหาเมนู ชื่อลูกค้า เบอร์โทร หอพัก หรือเลขออเดอร์..."
          className="w-full min-h-[48px] pl-12 pr-4 py-3 rounded-2xl bg-white border border-[#E8DEC8] text-base text-[#2F1D12] placeholder:text-[#6D5748] focus:outline-none focus:border-[#2F7A4D]"
        />
      </div>

      {/* Main Split: Menu Grid + Cart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {filteredMenus.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E8DEC8] p-8 text-center text-[#6D5748]">
              ไม่พบเมนูที่ตรงกับ “{searchQuery}”
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredMenus.map((menu, index) =>
                renderMenuCard(menu, index < 2 && (soldCounts.get(menu.id) || 0) > 0)
              )}
            </div>
          )}
        </div>

        {/* Order Cart / Summary Panel */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-3xl bg-white border border-[#E8DEC8] p-5 lg:sticky lg:top-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E8DEC8]">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#2F7A4D]" />
              <h2 className="font-display text-lg font-bold text-[#2F1D12]">
                รายการที่เลือก
              </h2>
            </div>
            {cartQtyTotal > 0 && (
              <button
                type="button"
                onClick={() => setCart({})}
                className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ล้าง</span>
              </button>
            )}
          </div>

          {/* Always-visible Bill Date Picker (Supports Past Dates Before Website) */}
          <div className="mt-3 pb-3 border-b border-[#E8DEC8] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="order-bill-date"
                className="text-xs font-semibold text-[#6D5748] flex items-center gap-1.5"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#2F7A4D]" />
                <span>วันที่ขาย / ออกบิล (ลงย้อนหลังได้)</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOrderDateChange(todayStr)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    orderDate === todayStr
                      ? 'bg-[#2F7A4D] border-[#2F7A4D] text-white'
                      : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425]'
                  }`}
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={() => handleOrderDateChange(yesterdayStr)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    orderDate === yesterdayStr
                      ? 'bg-[#C85A1E] border-[#C85A1E] text-white'
                      : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#4B3425]'
                  }`}
                >
                  เมื่อวาน
                </button>
              </div>
            </div>
            <input
              id="order-bill-date"
              type="date"
              max={todayStr}
              value={orderDate}
              onChange={(e) => handleOrderDateChange(e.target.value)}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-2xl border font-num text-sm focus:outline-none ${
                isBackdated
                  ? 'border-[#F0C98D] bg-[#FFF4E6] text-[#8F470A] font-bold focus:border-[#C85A1E]'
                  : 'border-[#E8DEC8] bg-[#FAF4E6] text-[#2F1D12] focus:border-[#2F7A4D]'
              }`}
            />
            {isBackdated && (
              <p className="text-xs font-semibold text-[#8F470A] bg-[#FFF4E6] border border-[#F0C98D] rounded-xl px-3 py-1.5">
                กำลังบันทึกบิลย้อนหลัง: วันที่ {formatThaiDate(orderDate)}
              </p>
            )}

            <div className="rounded-2xl bg-[#FAF4E6] border border-[#E8DEC8] px-3 py-2 space-y-1.5">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#2F1D12] cursor-pointer">
                <input
                  type="checkbox"
                  checked={markDoneImmediately}
                  onChange={(e) => setMarkDoneImmediately(e.target.checked)}
                  className="w-4 h-4 accent-[#2F7A4D]"
                />
                <span>บันทึกเป็น “เสร็จแล้ว / ส่งแล้ว” ทันที</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#2F1D12] cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductStock}
                  onChange={(e) => setDeductStock(e.target.checked)}
                  className="w-4 h-4 accent-[#2F7A4D]"
                />
                <span>
                  {isBackdated
                    ? 'หักสต็อกวัตถุดิบปัจจุบันด้วย (ติ๊กถ้ายังไม่ได้หัก)'
                    : 'หักสต็อกวัตถุดิบอัตโนมัติ'}
                </span>
              </label>
            </div>
          </div>

          {cartItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#6D5748] px-2">
              {isBackdated
                ? `เลือกวันที่ ${formatThaiDate(orderDate)} แล้ว — แตะเมนูด้านซ้ายเพื่อลงยอดขาย/ออเดอร์ย้อนหลัง`
                : 'แตะที่เมนูอาหารด้านซ้ายเพื่อเพิ่มลงในออเดอร์'}
            </div>
          ) : (
            <>
              <div className="mt-3 divide-y divide-[#E8DEC8]">
                {cartItems.map((item) => (
                  <div
                    key={item.menu.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-[#2F1D12] truncate">
                        {item.menu.name}
                      </p>
                      <p className="text-xs text-[#6D5748] tabular-nums">
                        {formatBaht(item.menu.price)} × {item.qty}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.menu.id, -1)}
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E8DEC8] bg-[#FAF4E6] flex items-center justify-center text-[#2F1D12]"
                        aria-label="ลดจำนวน"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-7 text-center font-num font-bold text-sm tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.menu.id, 1)}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-[#2F7A4D] text-white flex items-center justify-center"
                        aria-label="เพิ่มจำนวน"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="w-16 text-right font-num font-bold text-sm text-[#2F1D12] tabular-nums">
                      {formatBaht(item.lineTotal)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-3 border-t border-[#E8DEC8] space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#6D5748]">
                      รอบเวลาจัดส่ง
                    </p>
                    {deliverySlot ? (
                      <button
                        type="button"
                        onClick={() => setDeliverySlot(undefined)}
                        className="text-[11px] font-medium text-[#6D5748] hover:text-[#2F1D12] underline"
                      >
                        ไม่ระบุรอบส่ง
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#6D5748]">ไม่ได้เลือกรอบส่ง</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DELIVERY_SLOTS.map((slot) => {
                      const active = deliverySlot === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() =>
                            setDeliverySlot((prev) => (prev === slot.id ? undefined : slot.id))
                          }
                          className={`min-h-[46px] px-2.5 py-2 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-[#2F7A4D] border-[#2F7A4D] text-white'
                              : 'bg-[#FAF4E6] border-[#E8DEC8] text-[#2F1D12] hover:bg-[#F3EAD6]'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span className="tabular-nums">{slot.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#6D5748]">
                    ข้อมูลลูกค้าและสถานที่จัดส่ง
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="ชื่อลูกค้า (เช่น น้องมิ้นท์)"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
                    />
                    <input
                      type="tel"
                      inputMode="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="เบอร์โทร (เช่น 08x-xxx-xxxx)"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
                    />
                  </div>
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="สถานที่ส่ง (เช่น หอ B ห้อง 204 / ตึก...)"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
                  />
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="หมายเหตุเพิ่มเติม (เช่น พิเศษข้าว, ไม่ราดน้ำจิ้ม)"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm text-[#2F1D12] focus:outline-none focus:border-[#2F7A4D]"
                  />
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E8DEC8] space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-[#6D5748]">
                  <span>จำนวนรวม</span>
                  <span className="font-num tabular-nums">{cartQtyTotal} จาน</span>
                </div>
                <div className="flex items-center justify-between text-[#6D5748]">
                  <span>ต้นทุนวัตถุดิบประมาณการ</span>
                  <span className="font-num tabular-nums">{formatBaht(cartTotalCost)}</span>
                </div>
                <div className="flex items-center justify-between text-[#2F7A4D] font-medium">
                  <span>กำไรเบื้องต้น</span>
                  <span className="font-num tabular-nums">{formatBaht(cartProfit)}</span>
                </div>
                <div className="pt-2 flex items-center justify-between text-lg font-bold text-[#2F1D12]">
                  <span>ยอดรวมสุทธิ</span>
                  <span className="font-num text-2xl text-[#2F7A4D] tabular-nums">
                    {formatBaht(cartTotalAmount)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                disabled={isSaving}
                className="mt-4 w-full min-h-[54px] px-5 py-3 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white text-base font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>กำลังบันทึกและตรวจสอบ...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>บันทึกออเดอร์ ({formatBaht(cartTotalAmount)})</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Scoped Orders List (Today / Selected Backdate / All) */}
      <section className="rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC8] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2F1D12]">
                {listScope === 'all'
                  ? 'รายการออเดอร์ทั้งหมด'
                  : listScope === 'today'
                  ? 'รายการออเดอร์วันนี้'
                  : isBackdated
                  ? `บิลย้อนหลังวันที่ ${formatThaiDate(orderDate)}`
                  : 'รายการออเดอร์วันนี้'}
              </h2>
              <p className="text-xs text-[#6D5748] mt-0.5 tabular-nums">
                ยอดขายช่วงที่เลือก {formatBaht(scopedTotalSales)} · {scopedOrders.length} ออเดอร์
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl">
                {(
                  [
                    {
                      id: 'selectedDate',
                      label: isBackdated ? formatThaiDate(orderDate) : 'วันนี้',
                    },
                    ...(isBackdated ? [{ id: 'today' as const, label: 'วันนี้' }] : []),
                    { id: 'all', label: `ทั้งหมด (${data.orders.length})` },
                  ] as const
                ).map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setListScope(scope.id)}
                    className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      listScope === scope.id
                        ? 'bg-[#2F1D12] text-white'
                        : 'text-[#6D5748] hover:text-[#2F1D12]'
                    }`}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#FAF4E6] border border-[#E8DEC8] rounded-2xl">
                {(
                  [
                    { id: 'all', label: 'ทุกสถานะ' },
                    {
                      id: 'pending',
                      label: `กำลังทำ (${scopedOrders.filter((o) => o.status === 'กำลังทำ').length})`,
                    },
                    { id: 'done', label: 'เสร็จแล้ว' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrderFilter(tab.id)}
                    className={`min-h-[38px] px-3 py-1 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                      orderFilter === tab.id
                        ? 'bg-[#2F7A4D] text-white'
                        : 'text-[#6D5748] hover:text-[#2F1D12]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6D5748]">ดูตามรอบส่ง:</span>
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
                ทุกรอบ ({scopedOrders.length})
              </button>
              {DELIVERY_SLOTS.map((slot) => {
                const count = scopedOrders.filter(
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
          </div>
        </div>

        {filteredScopedOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6D5748]">
            ยังไม่มีออเดอร์ในวันที่หรือหมวดที่เลือก
          </div>
        ) : (
          <div className="divide-y divide-[#E8DEC8]">
            {filteredScopedOrders.map((order) => (
              <div
                key={order.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-num font-bold text-[#2F1D12]">
                      #{order.orderNumber}
                    </span>
                    <span className="text-[#6D5748]">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        order.status === 'เสร็จแล้ว' ? 'text-[#2F7A4D]' : 'text-[#D96B27]'
                      }`}
                    >
                      {order.status === 'เสร็จแล้ว' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                      <span>{order.status}</span>
                    </span>
                    {order.deliverySlot && (
                      <>
                        <span className="text-[#6D5748]">·</span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFF4E6] border border-[#F0C98D] text-xs font-bold text-[#8F470A] tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{getDeliverySlotLabel(order.deliverySlot)}</span>
                        </span>
                      </>
                    )}
                    <span className="text-[#6D5748]">·</span>
                    <span className="text-[#6D5748] tabular-nums text-xs">
                      {formatThaiDateTime(order.createdAt)} น.
                    </span>
                  </div>

                  <p className="mt-1.5 text-base font-medium text-[#2F1D12]">
                    {order.items.map((i) => `${i.menuName} × ${i.qty}`).join(' , ')}
                  </p>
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
                    <p className="mt-1 text-xs text-[#6D5748]">หมายเหตุ: {order.note}</p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <div className="text-left sm:text-right mr-1">
                    <p className="font-num text-lg font-bold text-[#2F1D12] tabular-nums">
                      {formatBaht(order.totalAmount)}
                    </p>
                    <p className="text-xs text-[#6D5748] tabular-nums">
                      กำไร {formatBaht(order.profit)}
                    </p>
                  </div>

                  {order.status === 'กำลังทำ' && (
                    <button
                      type="button"
                      onClick={() => onCompleteOrder(order)}
                      disabled={isSaving}
                      className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white text-sm font-semibold whitespace-nowrap"
                    >
                      ทำเสร็จแล้ว
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteOrder(order)}
                    disabled={isSaving}
                    className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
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

      <MenuRecipeModal
        open={addMenuOpen}
        onClose={() => setAddMenuOpen(false)}
        editingMenu={null}
        ingredients={data.ingredients}
        existingRecipes={data.recipes}
        isSaving={isSaving}
        onSave={onSaveMenuAndRecipe}
      />
    </div>
  );
};
