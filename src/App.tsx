import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  History,
  Home,
  Package,
  RefreshCw,
  RotateCcw,
  Share2,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import {
  ConfirmDialogState,
  DeletedRecord,
  DeliverySlot,
  Ingredient,
  MainTab,
  MenuItem,
  Order,
  OrderStatus,
  RecipeItem,
  ShopData,
  StockPurchase,
  Transaction,
  TransactionType,
  UndoAction,
} from './types';
import {
  addTransactionApi,
  clearDeletedRecordsApi,
  createOrderApi,
  deleteIngredientApi,
  deleteMenuApi,
  deleteOrderApi,
  deleteStockPurchaseApi,
  deleteTransactionApi,
  fetchShopData,
  getInitialLocalShopData,
  purgeDeletedRecordApi,
  recordStockPurchaseApi,
  resetShopDataApi,
  restoreDeletedRecordApi,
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
import { HorhomAppIcon } from './components/HorhomLogo';
import { ShareShopModal } from './components/ShareShopModal';
import { TrashRestoreModal } from './components/TrashRestoreModal';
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

  const [shopData, setShopData] = useState<ShopData>(() => getInitialLocalShopData());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [lastUndo, setLastUndo] = useState<UndoAction | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);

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

  const loadShop = useCallback(async () => {
    try {
      setIsSyncing(true);
      const data = await fetchShopData();
      setShopData(data);
      markSyncedNow();
    } catch {
      setShopData(getInitialLocalShopData());
    } finally {
      setIsSyncing(false);
    }
  }, [markSyncedNow]);

  useEffect(() => {
    loadShop();
  }, [loadShop]);

  useEffect(() => {
    const unsubscribe = subscribeShopRealtime({
      onShopData: (nextData, meta) => {
        setShopData(nextData);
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
        loadShop();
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
    orderDate?: string;
    status?: OrderStatus;
    deductStock?: boolean;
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
    purchaseDate?: string;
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

  const handleRequestResetData = () => {
    setConfirmDialog({
      title: 'ยืนยันรีเซ็ตข้อมูลทั้งหมดเป็นศูนย์?',
      message:
        'ระบบจะล้างออเดอร์ ประวัติการขาย ประวัติซื้อวัตถุดิบ และรายรับ-รายจ่ายทั้งหมด แล้วตั้งค่าวัตถุดิบกับเมนูเริ่มต้นใหม่',
      confirmLabel: 'ยืนยันรีเซ็ตเป็นศูนย์',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const fresh = await resetShopDataApi();
          setShopData(fresh);
          setLastUndo(null);
          markSyncedNow();
          showToast('success', 'รีเซ็ตข้อมูลร้านเริ่มใหม่จากศูนย์เรียบร้อยแล้ว');
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestDeleteOrder = (order: Order) => {
    setConfirmDialog({
      title: `ยืนยันลบออเดอร์ #${order.orderNumber}?`,
      message:
        'ระบบจะลบออเดอร์และรายรับที่เชื่อมโยง พร้อมคืนสต็อกวัตถุดิบ โดยรายการจะถูกเก็บไว้ใน “กู้คืนที่ลบ” เผื่อต้องการกู้คืนภายหลัง',
      details: order.items.map((i) => `${i.menuName} × ${i.qty}`),
      confirmLabel: 'ลบออเดอร์',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await deleteOrderApi(order.id);
          setShopData(next);
          if (lastUndo?.kind === 'order' && lastUndo.orderId === order.id) {
            setLastUndo(null);
          }
          markSyncedNow();
          showToast(
            'success',
            `ลบออเดอร์ #${order.orderNumber} แล้ว (กู้คืนได้ที่ “กู้คืนที่ลบ”)`
          );
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestDeleteTransaction = (tx: Transaction) => {
    setConfirmDialog({
      title: `ยืนยันลบรายการ “${tx.description}”?`,
      message:
        'รายการนี้จะถูกลบออกจากรายรับ-รายจ่าย และเก็บไว้ใน “กู้คืนที่ลบ” เผื่อต้องการกู้คืนภายหลัง',
      details: [`${tx.type} · ${tx.amount.toLocaleString('th-TH')} บาท`],
      confirmLabel: 'ลบรายการ',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await deleteTransactionApi(tx.id);
          setShopData(next);
          if (lastUndo?.kind === 'transaction' && lastUndo.transactionId === tx.id) {
            setLastUndo(null);
          }
          markSyncedNow();
          showToast('success', 'ลบรายการแล้ว (กู้คืนได้ที่ “กู้คืนที่ลบ”)');
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestDeleteStockPurchase = (purchase: StockPurchase) => {
    setConfirmDialog({
      title: `ยืนยันลบรายการซื้อ “${purchase.ingredientName}”?`,
      message:
        'ระบบจะหักจำนวนที่ซื้อออกจากสต็อก ลบรายจ่ายที่เชื่อมโยง และเก็บไว้ใน “กู้คืนที่ลบ” เผื่อกู้คืนภายหลัง',
      details: [
        `+${purchase.qtyAdded} ${purchase.unit} · ${purchase.totalCost.toLocaleString('th-TH')} บาท`,
      ],
      confirmLabel: 'ลบรายการซื้อ',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await deleteStockPurchaseApi(purchase.id);
          setShopData(next);
          markSyncedNow();
          showToast('success', 'ลบรายการซื้อวัตถุดิบแล้ว (กู้คืนได้ที่ “กู้คืนที่ลบ”)');
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestDeleteIngredient = (ing: Ingredient) => {
    setConfirmDialog({
      title: `ยืนยันลบวัตถุดิบ “${ing.name}”?`,
      message:
        'วัตถุดิบนี้จะถูกซ่อนออกจากคลังและสูตรอาหาร โดยสามารถกดกู้คืนกลับมาได้ตลอดใน “กู้คืนที่ลบ”',
      confirmLabel: 'ลบวัตถุดิบ',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await deleteIngredientApi(ing.id);
          setShopData(next);
          markSyncedNow();
          showToast('success', `ลบวัตถุดิบ “${ing.name}” แล้ว`);
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRequestDeleteMenu = (menu: MenuItem) => {
    setConfirmDialog({
      title: `ยืนยันลบเมนู “${menu.name}”?`,
      message:
        'เมนูและสูตรของจานนี้จะถูกลบออกจากหน้าขาย โดยสามารถกดกู้คืนกลับมาได้ใน “กู้คืนที่ลบ”',
      confirmLabel: 'ลบเมนู',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await deleteMenuApi(menu.id);
          setShopData(next);
          markSyncedNow();
          showToast('success', `ลบเมนู “${menu.name}” แล้ว`);
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleRestoreDeletedRecord = async (record: DeletedRecord) => {
    try {
      setIsSaving(true);
      const next = await restoreDeletedRecordApi(record.id);
      setShopData(next);
      markSyncedNow();
      showToast('success', `กู้คืน ${record.title} เรียบร้อยแล้ว`);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePurgeDeletedRecord = (record: DeletedRecord) => {
    setConfirmDialog({
      title: 'ลบประวัตินี้ถาวร?',
      message: 'หากลบถาวรแล้วจะไม่สามารถกู้คืนรายการนี้ได้อีก',
      details: [record.title],
      confirmLabel: 'ลบถาวร',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await purgeDeletedRecordApi(record.id);
          setShopData(next);
          markSyncedNow();
          showToast('success', 'ลบประวัติถาวรแล้ว');
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const handleClearAllTrash = () => {
    setConfirmDialog({
      title: 'ล้างประวัติที่ลบทั้งหมดถาวร?',
      message: 'รายการทั้งหมดในถังขยะจะถูกลบถาวรและไม่สามารถกู้คืนได้อีก',
      confirmLabel: 'ล้างทั้งหมดถาวร',
      tone: 'danger',
      onConfirm: async () => {
        try {
          setIsSaving(true);
          const next = await clearDeletedRecordsApi();
          setShopData(next);
          markSyncedNow();
          showToast('success', 'ล้างประวัติที่ลบทั้งหมดแล้ว');
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  const deletedCount = (shopData.deletedItems || []).length;
  const lowStockCount = getLowStockIngredients(shopData.ingredients).length;

  return (
    <div className="min-h-screen bg-[#FAF4E6] text-[#2F1D12] flex flex-col lg:flex-row">
      {/* Desktop / iPad Landscape Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#FFFDF9] border-r border-[#E8DEC8] z-30">
        <div className="p-3.5 border-b border-[#E8DEC8]">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="w-full rounded-2xl bg-gradient-to-br from-[#4E2E1B] to-[#3A2112] border border-[#6A4228] px-3.5 py-3 flex items-center gap-3 text-left shadow-sm hover:brightness-105 transition"
            aria-label="กลับหน้าภาพรวมร้าน Horhom"
          >
            <HorhomAppIcon sizeClass="w-14 h-14" roundedClass="rounded-2xl" />
            <div className="min-w-0">
              <p className="font-display text-xl font-bold text-[#FFF7E8] leading-tight truncate">
                หอหอม
              </p>
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#ECCB9F] uppercase mt-0.5">
                HORHOM
              </p>
              <p className="text-xs text-[#DFC8AE] mt-0.5 truncate">
                ครัวข้าวเด็กหอ
              </p>
            </div>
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
            onClick={() => loadShop()}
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

          <button
            type="button"
            onClick={() => setTrashOpen(true)}
            className="w-full min-h-[40px] px-3 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-xs font-semibold text-[#2F1D12] flex items-center justify-between gap-2 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-[#2F7A4D]" />
              <span>กู้คืนรายการที่ลบ</span>
            </span>
            <span className="font-num font-bold text-[#6D5748] tabular-nums">
              {deletedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRequestResetData}
            disabled={isSaving}
            className="w-full min-h-[40px] px-3 rounded-2xl border border-red-200 bg-red-50/80 hover:bg-red-100 text-xs font-semibold text-red-700 flex items-center justify-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>รีเซ็ตข้อมูลเป็นศูนย์</span>
          </button>
        </div>
      </aside>

      {/* Mobile / Portrait Tablet Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-[60px] bg-gradient-to-r from-[#4B2D1B] to-[#3B2213] text-[#FFF8EC] border-b border-[#6A4228] px-3.5 flex items-center justify-between gap-2 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className="flex items-center gap-2.5 shrink-0"
          aria-label="กลับหน้าภาพรวมร้าน Horhom"
        >
          <HorhomAppIcon sizeClass="w-10 h-10" roundedClass="rounded-xl" />
          <div className="text-left leading-tight">
            <span className="block font-display text-lg font-bold text-[#FFF8EC] whitespace-nowrap">
              หอหอม
            </span>
            <span className="block text-[10px] font-bold tracking-[0.14em] text-[#ECCB9F] uppercase">
              HORHOM
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="min-h-[40px] px-3 rounded-2xl border border-[#499C6B] bg-[#2F7A4D] hover:bg-[#25623D] text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>แชร์</span>
          </button>

          <button
            type="button"
            onClick={() => loadShop()}
            disabled={isSyncing}
            className="min-h-[40px] px-3 rounded-2xl border border-[#7C5034] bg-[#5E3A23] hover:bg-[#6D442A] text-xs font-semibold text-[#FFF4E2] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#ECCB9F] ${isSyncing ? 'animate-spin' : ''}`}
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
              onDeleteOrder={handleRequestDeleteOrder}
              onOpenTrash={() => setTrashOpen(true)}
              onResetData={handleRequestResetData}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersPage
              data={shopData}
              isSaving={isSaving}
              lastUndo={lastUndo}
              onSubmitOrder={handleSubmitOrder}
              onCompleteOrder={handleRequestCompleteOrder}
              onDeleteOrder={handleRequestDeleteOrder}
              onRequestUndo={handleRequestUndo}
              onOpenTrash={() => setTrashOpen(true)}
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
              onDeleteIngredient={handleRequestDeleteIngredient}
              onDeleteMenu={handleRequestDeleteMenu}
              onDeleteStockPurchase={handleRequestDeleteStockPurchase}
              onOpenTrash={() => setTrashOpen(true)}
            />
          )}

          {activeTab === 'ledger' && (
            <LedgerPage
              data={shopData}
              isSaving={isSaving}
              lastUndo={lastUndo}
              onAddTransaction={handleAddTransaction}
              onDeleteTransaction={handleRequestDeleteTransaction}
              onRequestUndo={handleRequestUndo}
              onOpenTrash={() => setTrashOpen(true)}
            />
          )}

          {activeTab === 'summary' && (
            <SummaryPage
              data={shopData}
              period={summaryPeriod}
              onChangePeriod={setSummaryPeriod}
              onDeleteOrder={handleRequestDeleteOrder}
              onDeleteStockPurchase={handleRequestDeleteStockPurchase}
              onDeleteTransaction={handleRequestDeleteTransaction}
              onOpenTrash={() => setTrashOpen(true)}
            />
          )}
        </div>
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

      {/* Trash & Restore Deleted History Dialog */}
      <TrashRestoreModal
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        deletedItems={shopData.deletedItems || []}
        isSaving={isSaving}
        onRestore={handleRestoreDeletedRecord}
        onPurgeOne={handlePurgeDeletedRecord}
        onClearAll={handleClearAllTrash}
      />
    </div>
  );
}
