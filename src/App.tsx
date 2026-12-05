import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Home,
  Loader2,
  Package,
  RefreshCw,
  Share2,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import {
  ConfirmDialogState,
  DeliverySlot,
  Ingredient,
  MainTab,
  MenuItem,
  Order,
  RecipeItem,
  ShopData,
  TransactionType,
  UndoAction,
} from './types';
import {
  addTransactionApi,
  createOrderApi,
  fetchShopData,
  recordStockPurchaseApi,
  saveIngredientApi,
  saveMenuAndRecipeApi,
  subscribeShopRealtime,
  undoLastActionApi,
  updateOrderStatusApi,
} from './services/shopApi';
import {
  getLowStockIngredients,
  SummaryPeriod,
} from './utils/shopCalculations';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HorhomLogo } from './components/HorhomLogo';
import { ShareShopModal } from './components/ShareShopModal';
import { OverviewPage } from './components/OverviewPage';
import { OrdersPage } from './components/OrdersPage';
import { InventoryPage } from './components/InventoryPage';
import { LedgerPage } from './components/LedgerPage';
import { SummaryPage } from './components/SummaryPage';

const NAV_ITEMS: Array<{
  id: MainTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'ภาพรวมร้าน', mobileLabel: 'ภาพรวม', icon: Home },
  { id: 'orders', label: 'รับออเดอร์', mobileLabel: 'รับออเดอร์', icon: ShoppingBag },
  { id: 'inventory', label: 'วัตถุดิบ', mobileLabel: 'วัตถุดิบ', icon: Package },
  { id: 'ledger', label: 'รายรับ-รายจ่าย', mobileLabel: 'รายรับจ่าย', icon: Wallet },
  { id: 'summary', label: 'สรุปยอดขายและกำไร', mobileLabel: 'สรุปยอด', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriod>('today');

  const [shopData, setShopData] = useState<ShopData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [lastUndo, setLastUndo] = useState<UndoAction | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const markSyncedNow = useCallback(() => {
    const timeStr = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date());
    setLastSyncedAt(`${timeStr} น.`);
  }, []);

  const loadShop = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setIsLoading(true);
        } else {
          setIsSyncing(true);
        }
        setLoadError(null);
        const data = await fetchShopData();
        setShopData(data);
        markSyncedNow();
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลร้านได้ กรุณาลองใหม่';
        setLoadError(msg);
        if (silent) showToast('error', msg);
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [markSyncedNow, showToast]
  );

  useEffect(() => {
    loadShop(false);
  }, [loadShop]);

  useEffect(() => {
    const unsubscribe = subscribeShopRealtime({
      onShopData: (nextData, meta) => {
        setShopData(nextData);
        setIsLoading(false);
        setLoadError(null);
        markSyncedNow();
        if (meta?.isRemote) {
          showToast(
            'success',
            meta.summary
              ? `อัปเดตจากอีกเครื่อง: ${meta.summary}`
              : 'อัปเดตข้อมูลล่าสุดจากอีกเครื่องแล้ว'
          );
        }
      },
    });
    return unsubscribe;
  }, [markSyncedNow, showToast]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadShop(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [loadShop]);

  const handleSubmitOrder = async (params: {
    cart: Record<string, number>;
    note: string;
    deliverySlot?: DeliverySlot;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
  }) => {
    try {
      setIsSaving(true);
      const res = await createOrderApi(params);
      setShopData(res.shopData);
      if (res.undoAction) setLastUndo(res.undoAction);
      markSyncedNow();
      showToast(
        'success',
        `บันทึกออเดอร์${res.undoAction ? ` ${res.undoAction.label}` : ''} และตรวจสอบความถูกต้องเรียบร้อยแล้ว`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'บันทึกออเดอร์ไม่สำเร็จ';
      showToast('error', msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestCompleteOrder = (order: Order) => {
    setConfirmDialog({
      title: `ยืนยันออเดอร์ #${order.orderNumber} ทำเสร็จแล้ว?`,
      message: 'ระบบจะอัปเดตสถานะออเดอร์เป็น “เสร็จแล้ว” และตรวจสอบความถูกต้อง',
      details: order.items.map((i) => `${i.menuName} × ${i.qty}`),
      confirmLabel: 'ยืนยันทำเสร็จแล้ว',
      tone: 'primary',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const refreshed = await updateOrderStatusApi(order.id, 'เสร็จแล้ว');
          setShopData(refreshed);
          markSyncedNow();
          showToast('success', `อัปเดตออเดอร์ #${order.orderNumber} เป็นเสร็จแล้วเรียบร้อย`);
        } catch (err) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'อัปเดตสถานะออเดอร์ไม่สำเร็จ'
          );
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestUndo = (undo: UndoAction) => {
    setConfirmDialog({
      title: 'ยืนยันย้อนรายการล่าสุด?',
      message:
        undo.kind === 'order'
          ? 'ระบบจะลบออเดอร์ล่าสุด ลบรายรับที่เชื่อมโยง และคืนสต็อกวัตถุดิบทั้งหมด'
          : 'ระบบจะลบรายการรายรับ-รายจ่ายล่าสุดออก',
      details: [undo.label],
      confirmLabel: 'ยืนยันย้อนรายการ',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const refreshed = await undoLastActionApi(undo);
          setShopData(refreshed);
          setLastUndo(null);
          markSyncedNow();
          showToast('success', 'ย้อนรายการล่าสุดและตรวจสอบเรียบร้อยแล้ว');
        } catch (err) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'ย้อนรายการล่าสุดไม่สำเร็จ'
          );
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRecordStockPurchase = async (params: {
    ingredientId: string;
    qtyAdded: number;
    totalCost: number;
    supplierNote: string;
    recordExpense: boolean;
  }) => {
    try {
      setIsSaving(true);
      const refreshed = await recordStockPurchaseApi(params);
      setShopData(refreshed);
      markSyncedNow();
      showToast('success', 'บันทึกการซื้อวัตถุดิบและอัปเดตสต็อกเรียบร้อยแล้ว');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'บันทึกซื้อวัตถุดิบไม่สำเร็จ'
      );
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveIngredient = async (ingredient: Ingredient, isNew: boolean) => {
    const executeSave = async () => {
      try {
        setIsSaving(true);
        const refreshed = await saveIngredientApi(ingredient, isNew);
        setShopData(refreshed);
        markSyncedNow();
        showToast('success', `บันทึกข้อมูลวัตถุดิบ “${ingredient.name}” เรียบร้อยแล้ว`);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'บันทึกข้อมูลวัตถุดิบไม่สำเร็จ'
        );
      } finally {
        setIsSaving(false);
      }
    };

    if (isNew) {
      await executeSave();
    } else {
      setConfirmDialog({
        title: `ยืนยันแก้ไขวัตถุดิบ “${ingredient.name}”?`,
        message: 'ระบบจะอัปเดตจำนวนสต็อก เกณฑ์แจ้งเตือน และต้นทุนต่อหน่วย',
        details: [
          `คงเหลือ: ${ingredient.stockQty} ${ingredient.unit}`,
          `แจ้งเตือนเมื่อ ≤ ${ingredient.minThreshold} ${ingredient.unit}`,
          `ต้นทุนต่อหน่วย: ${ingredient.costPerUnit} บาท`,
        ],
        confirmLabel: 'บันทึกการแก้ไข',
        tone: 'primary',
        onConfirm: executeSave,
      });
    }
  };

  const handleSaveMenuAndRecipe = async (
    menu: MenuItem,
    recipeLines: RecipeItem[],
    isNew: boolean
  ) => {
    const executeSave = async () => {
      try {
        setIsSaving(true);
        const refreshed = await saveMenuAndRecipeApi(menu, recipeLines, isNew);
        setShopData(refreshed);
        markSyncedNow();
        showToast('success', `บันทึกเมนูและสูตร “${menu.name}” เรียบร้อยแล้ว`);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'บันทึกเมนูและสูตรอาหารไม่สำเร็จ'
        );
      } finally {
        setIsSaving(false);
      }
    };

    if (isNew) {
      await executeSave();
    } else {
      setConfirmDialog({
        title: `ยืนยันอัปเดตเมนูและสูตร “${menu.name}”?`,
        message: 'ระบบจะบันทึกชื่อ ราคาขาย และสัดส่วนวัตถุดิบใหม่',
        details: [
          `ราคาขาย: ${menu.price} บาท`,
          `จำนวนวัตถุดิบในสูตร: ${recipeLines.length} รายการ`,
        ],
        confirmLabel: 'บันทึกสูตรอาหาร',
        tone: 'primary',
        onConfirm: executeSave,
      });
    }
  };

  const handleAddTransaction = async (params: {
    type: TransactionType;
    category: string;
    description: string;
    amount: number;
    date: string;
  }) => {
    try {
      setIsSaving(true);
      const res = await addTransactionApi(params);
      setShopData(res.shopData);
      if (res.undoAction) setLastUndo(res.undoAction);
      markSyncedNow();
      showToast(
        'success',
        `บันทึก${params.type} (${params.amount.toLocaleString('th-TH')} บาท) และตรวจสอบเรียบร้อยแล้ว`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'บันทึกรายการไม่สำเร็จ');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const lowStockCount = shopData
    ? getLowStockIngredients(shopData.ingredients).length
    : 0;

  return (
    <div className="min-h-screen bg-[#FAF4E6] text-[#2F1D12] flex flex-col lg:flex-row">
      {/* Desktop / iPad Landscape Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#FFFDF9] border-r border-[#E8DEC8] z-30">
        <div className="p-4 border-b border-[#E8DEC8]">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="w-full rounded-2xl bg-[#FAF1DF] border border-[#E8DEC8] px-4 py-2.5 flex items-center justify-center hover:brightness-[0.98] transition"
            aria-label="กลับหน้าภาพรวมร้าน Horhom"
          >
            <HorhomLogo className="h-20 w-auto" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-2xl flex items-center justify-between text-base font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2F7A4D] text-white'
                    : 'text-[#3D2719] hover:bg-[#FAF1DF]/70'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span
                    className={`font-num text-xs font-bold ${
                      active ? 'text-[#FFE4C2]' : 'text-[#C85A1E]'
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E8DEC8] space-y-2">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="w-full min-h-[44px] px-3 rounded-2xl border border-[#C5E0C9] bg-[#EDF6EE] hover:bg-[#E1F1E3] text-xs font-bold text-[#25623D] flex items-center justify-center gap-2 transition-colors"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>แชร์เว็บให้เพื่อนช่วยคีย์</span>
          </button>

          <button
            type="button"
            onClick={() => loadShop(true)}
            disabled={isSyncing}
            className="w-full min-h-[44px] px-3 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] hover:bg-[#F3EAD6] text-xs font-semibold text-[#2F1D12] flex items-center justify-between gap-2 transition-colors"
          >
            <span className="flex items-center gap-2">
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#2F7A4D] ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>อัปเดตข้อมูลล่าสุด</span>
            </span>
            {lastSyncedAt && (
              <span className="text-[#6D5748] tabular-nums">{lastSyncedAt}</span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile / Portrait Tablet Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-[56px] bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#E8DEC8] px-3.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className="flex items-center gap-2 shrink-0"
          aria-label="กลับหน้าภาพรวมร้าน Horhom"
        >
          <div className="h-10 px-2 rounded-xl bg-[#FAF1DF] border border-[#E8DEC8] flex items-center justify-center">
            <HorhomLogo className="h-8 w-auto" />
          </div>
          <span className="font-display text-lg font-bold text-[#6D4325] whitespace-nowrap">
            หอหอม
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="min-h-[40px] px-3 rounded-2xl border border-[#C5E0C9] bg-[#EDF6EE] text-xs font-bold text-[#25623D] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>แชร์</span>
          </button>

          <button
            type="button"
            onClick={() => loadShop(true)}
            disabled={isSyncing}
            className="min-h-[40px] px-3 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-xs font-semibold text-[#2F1D12] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#2F7A4D] ${isSyncing ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">
              {lastSyncedAt ? `อัปเดต ${lastSyncedAt}` : 'รีเฟรช'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        {toast && (
          <div className="fixed top-16 lg:top-5 right-4 left-4 sm:left-auto sm:max-w-md z-50">
            <div
              className={`rounded-2xl px-4 py-3.5 shadow-lg border flex items-start gap-3 ${
                toast.type === 'success'
                  ? 'bg-[#2F7A4D] text-white border-[#25623D]'
                  : 'bg-[#C94B38] text-white border-[#A83B2A]'
              }`}
              role="status"
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <p className="text-sm font-semibold leading-snug">{toast.message}</p>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-[#6D5748]">
            <Loader2 className="w-8 h-8 animate-spin text-[#2F7A4D]" />
            <p className="text-base font-medium">กำลังโหลดข้อมูลร้านหอหอม...</p>
          </div>
        ) : loadError || !shopData ? (
          <div className="max-w-md mx-auto my-12 p-6 rounded-3xl bg-white border border-red-200 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-700 mx-auto" />
            <p className="font-semibold text-[#2F1D12]">
              {loadError || 'ไม่พบข้อมูลร้าน'}
            </p>
            <button
              type="button"
              onClick={() => loadShop(false)}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#2F7A4D] text-white font-semibold"
            >
              ลองโหลดใหม่อีกครั้ง
            </button>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
            {activeTab === 'overview' && (
              <OverviewPage
                data={shopData}
                onNavigate={setActiveTab}
                onQuickTodaySummary={() => {
                  setSummaryPeriod('today');
                  setActiveTab('summary');
                }}
                onCompleteOrder={handleRequestCompleteOrder}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersPage
                data={shopData}
                isSaving={isSaving}
                lastUndo={lastUndo}
                onSubmitOrder={handleSubmitOrder}
                onCompleteOrder={handleRequestCompleteOrder}
                onRequestUndo={handleRequestUndo}
                onSaveMenuAndRecipe={handleSaveMenuAndRecipe}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryPage
                data={shopData}
                isSaving={isSaving}
                onRecordStockPurchase={handleRecordStockPurchase}
                onSaveIngredient={handleSaveIngredient}
                onSaveMenuAndRecipe={handleSaveMenuAndRecipe}
              />
            )}

            {activeTab === 'ledger' && (
              <LedgerPage
                data={shopData}
                isSaving={isSaving}
                lastUndo={lastUndo}
                onAddTransaction={handleAddTransaction}
                onRequestUndo={handleRequestUndo}
              />
            )}

            {activeTab === 'summary' && (
              <SummaryPage
                data={shopData}
                period={summaryPeriod}
                onChangePeriod={setSummaryPeriod}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile & Tablet Portrait Bottom Tab Bar (5 main menus) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E8DEC8] pb-safe"
        aria-label="แถบเมนูหลัก"
      >
        <div className="grid grid-cols-5 h-[62px] items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-[#2F7A4D]' : 'text-[#6D5748]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                  {item.mobileLabel}
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span className="absolute top-1.5 right-3 font-num text-[10px] font-bold text-[#C85A1E]">
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Confirmation Dialog */}
      <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />

      {/* Share Link Dialog */}
      <ShareShopModal open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
