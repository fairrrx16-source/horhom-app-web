import {
  DeliverySlot,
  Ingredient,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  RecipeItem,
  ShopData,
  StockPurchase,
  Transaction,
  TransactionType,
  UndoAction,
} from '../types';
import {
  buildIsoForBangkokDate,
  getBangkokDateString,
  getMenuCostPerServing,
  isValidDateString,
} from '../utils/shopCalculations';
import { createStarterShopData } from '../utils/starterData';
import {
  applyClearDeletedRecords,
  applyDeleteIngredient,
  applyDeleteMenu,
  applyDeleteOrder,
  applyDeleteStockPurchase,
  applyDeleteTransaction,
  applyPurgeDeletedRecord,
  applyRestoreDeletedRecord,
} from '../utils/shopMutations';

const STORAGE_KEY = 'horhom_shop_data_v1';
const LOCAL_EDITED_KEY = 'horhom_shop_local_edited_v1';

export const CLIENT_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

let memoryFallback: ShopData | null = null;

function isValidShopData(value: unknown): value is ShopData {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ShopData>;
  return (
    Array.isArray(candidate.menus) &&
    Array.isArray(candidate.ingredients) &&
    Array.isArray(candidate.recipes) &&
    Array.isArray(candidate.orders) &&
    Array.isArray(candidate.transactions) &&
    Array.isArray(candidate.stockPurchases)
  );
}

function writeLocalShopData(nextData: ShopData, markEdited = true): ShopData {
  const payload: ShopData = {
    ...nextData,
    updatedAt: new Date().toISOString(),
  };
  memoryFallback = payload;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      if (markEdited) {
        window.localStorage.setItem(LOCAL_EDITED_KEY, '1');
      }
    } catch {
      // ignore storage quota/private-mode errors and rely on memoryFallback
    }
  }
  return payload;
}

function isUntouchedSampleData(data: ShopData): boolean {
  const hasAnySample =
    data.orders.some((o) => o.id.startsWith('sample-')) ||
    data.transactions.some((t) => t.id.startsWith('sample-')) ||
    data.stockPurchases.some((p) => p.id.startsWith('sample-'));
  if (!hasAnySample) return false;
  return (
    data.orders.every((o) => o.id.startsWith('sample-')) &&
    data.transactions.every((t) => t.id.startsWith('sample-')) &&
    data.stockPurchases.every((p) => p.id.startsWith('sample-'))
  );
}

export function getInitialLocalShopData(): ShopData {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (isValidShopData(parsed)) {
          if (isUntouchedSampleData(parsed) && !hasLocalEdits()) {
            const cleanStarter = createStarterShopData();
            return writeLocalShopData(cleanStarter, false);
          }
          memoryFallback = parsed;
          return parsed;
        }
      }
    } catch {
      // fall through to starter seed
    }
  }

  if (memoryFallback) {
    return memoryFallback;
  }

  const starter = createStarterShopData();
  return writeLocalShopData(starter, false);
}

function hasLocalEdits(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LOCAL_EDITED_KEY) === '1';
  } catch {
    return false;
  }
}

function syncToServerBestEffort(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-horhom-client-id': CLIENT_ID,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    // Silent fallback: browser localStorage is primary storage
  });
}

export async function fetchShopData(): Promise<ShopData> {
  const localData = getInitialLocalShopData();

  // Best-effort check for newer remote state if backend is running,
  // without ever failing or showing an error if offline / static hosting.
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/shop', {
        headers: { 'x-horhom-client-id': CLIENT_ID },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = (await res.json().catch(() => null)) as {
          verified?: boolean;
          data?: unknown;
        } | null;
        if (json?.verified && isValidShopData(json.data)) {
          const serverHasRealActivity =
            json.data.orders.length > 0 ||
            json.data.transactions.length > 0 ||
            json.data.stockPurchases.length > 0 ||
            (json.data.deletedItems?.length || 0) > 0;
          if (serverHasRealActivity && (!hasLocalEdits() || json.data.updatedAt > localData.updatedAt)) {
            return writeLocalShopData(json.data, false);
          }
        }
      }
    } catch {
      // ignore backend unavailability
    }
  }

  return localData;
}

export async function fetchShareInfo(): Promise<string> {
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return '';
}

export function subscribeShopRealtime(callbacks: {
  onShopData: (data: ShopData, meta?: { isRemote: boolean; summary?: string }) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  let closedByCaller = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let backoffMs = 2000;
  let hasConnectedOnce = false;

  // Cross-tab localStorage synchronization on the same device
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as unknown;
      if (isValidShopData(parsed)) {
        memoryFallback = parsed;
        callbacks.onShopData(parsed, {
          isRemote: true,
          summary: 'อัปเดตข้อมูลจากอีกแท็บ',
        });
      }
    } catch {
      // ignore malformed storage event
    }
  };
  window.addEventListener('storage', handleStorage);

  const connect = () => {
    if (closedByCaller) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/shop`;

    try {
      socket = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.onopen = () => {
      backoffMs = 2000;
      if (hasConnectedOnce) {
        socket?.send(JSON.stringify({ type: 'shop:sync' }));
      }
      hasConnectedOnce = true;
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          data?: unknown;
          sourceClientId?: string;
          summary?: string;
        };
        if (!isValidShopData(msg.data)) return;

        if (msg.type === 'shop:init') {
          const serverHasActivity =
            msg.data.orders.length > 0 ||
            msg.data.transactions.length > 0 ||
            msg.data.stockPurchases.length > 0;
          if (serverHasActivity && !hasLocalEdits()) {
            const saved = writeLocalShopData(msg.data, false);
            callbacks.onShopData(saved, { isRemote: false });
          }
        } else if (msg.type === 'shop:updated') {
          const isRemote = Boolean(msg.sourceClientId && msg.sourceClientId !== CLIENT_ID);
          if (isRemote) {
            const saved = writeLocalShopData(msg.data, true);
            callbacks.onShopData(saved, { isRemote: true, summary: msg.summary });
          }
        }
      } catch {
        // ignore malformed server frame
      }
    };

    socket.onclose = () => {
      socket = null;
      scheduleReconnect();
    };

    socket.onerror = () => {
      // silent reconnect if WebSocket is unavailable (e.g. static hosting)
    };
  };

  const scheduleReconnect = () => {
    if (closedByCaller) return;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, backoffMs);
    backoffMs = Math.min(backoffMs * 2, 15000);
  };

  connect();

  return () => {
    closedByCaller = true;
    window.removeEventListener('storage', handleStorage);
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  };
}

export async function createOrderApi(params: {
  cart: Record<string, number>;
  note: string;
  deliverySlot?: DeliverySlot;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  orderDate?: string;
  status?: OrderStatus;
  deductStock?: boolean;
}): Promise<{ shopData: ShopData; undoAction?: UndoAction }> {
  const current = getInitialLocalShopData();
  const entries = Object.entries(params.cart || {}).filter(
    ([, qty]) => typeof qty === 'number' && qty > 0
  );
  if (entries.length === 0) {
    throw new Error('กรุณาเลือกเมนูอย่างน้อย 1 รายการ');
  }

  const now = new Date();
  const todayStr = getBangkokDateString(now);
  const targetDateStr = isValidDateString(params.orderDate)
    ? params.orderDate.trim()
    : todayStr;
  const deliverySlot: DeliverySlot | undefined =
    params.deliverySlot === '11:00-12:00' || params.deliverySlot === '18:00-19:00'
      ? params.deliverySlot
      : undefined;
  const orderCreatedAt = buildIsoForBangkokDate(targetDateStr, deliverySlot);

  const dateOrderCount = current.orders.filter(
    (o) => getBangkokDateString(new Date(o.createdAt)) === targetDateStr
  ).length;

  const orderNumber = `${targetDateStr.replace(/-/g, '').slice(4)}-${String(
    dateOrderCount + 1
  ).padStart(3, '0')}`;
  const orderId = `ord-${now.getTime()}`;

  const items: OrderItem[] = [];
  for (const [menuId, qty] of entries) {
    const menu = current.menus.find((m) => m.id === menuId);
    if (!menu) continue;
    const unitCost = getMenuCostPerServing(menu.id, current.recipes, current.ingredients);
    items.push({
      menuId: menu.id,
      menuName: menu.name,
      qty,
      unitPrice: menu.price,
      unitCost,
      lineTotal: menu.price * qty,
      lineCost: unitCost * qty,
    });
  }

  if (items.length === 0) {
    throw new Error('ไม่พบเมนูที่เลือกในระบบ');
  }

  const totalAmount = items.reduce((s, i) => s + i.lineTotal, 0);
  const totalCost = items.reduce((s, i) => s + i.lineCost, 0);
  const profit = totalAmount - totalCost;

  const customerName = params.customerName.trim() || undefined;
  const customerPhone = params.customerPhone.trim() || undefined;
  const customerAddress = params.customerAddress.trim() || undefined;
  const note = params.note.trim() || undefined;
  const orderStatus: OrderStatus =
    params.status === 'เสร็จแล้ว' || params.status === 'กำลังทำ'
      ? params.status
      : targetDateStr < todayStr
      ? 'เสร็จแล้ว'
      : 'กำลังทำ';
  const shouldDeductStock = params.deductStock !== false;

  const newOrder: Order = {
    id: orderId,
    orderNumber,
    createdAt: orderCreatedAt,
    items,
    totalAmount,
    totalCost,
    profit,
    status: orderStatus,
    deliverySlot,
    customerName,
    customerPhone,
    customerAddress,
    note,
    stockDeducted: shouldDeductStock,
  };

  const txId = `tx-${now.getTime()}`;
  const txMetaParts = [
    customerName,
    deliverySlot ? `รอบ ${deliverySlot.replace('-', ' - ')} น.` : undefined,
  ].filter(Boolean);

  const linkedTx: Transaction = {
    id: txId,
    date: targetDateStr,
    createdAt: orderCreatedAt,
    type: 'รายรับ',
    category: 'รายได้จากการขาย',
    description: `ออเดอร์ #${orderNumber}${
      txMetaParts.length > 0 ? ` (${txMetaParts.join(' · ')})` : ''
    }: ${items.map((i) => `${i.menuName}×${i.qty}`).join(', ')}`,
    amount: totalAmount,
    relatedId: orderId,
  };

  const usedMap = new Map<string, number>();
  if (shouldDeductStock) {
    for (const item of items) {
      for (const r of current.recipes) {
        if (r.menuId === item.menuId) {
          usedMap.set(
            r.ingredientId,
            (usedMap.get(r.ingredientId) || 0) + r.quantityPerServing * item.qty
          );
        }
      }
    }
  }

  const nextIngredients = current.ingredients.map((ing) => {
    const used = usedMap.get(ing.id) || 0;
    if (used <= 0) return ing;
    return {
      ...ing,
      stockQty: Math.max(0, Number((ing.stockQty - used).toFixed(3))),
    };
  });

  const saved = writeLocalShopData({
    ...current,
    orders: [...current.orders, newOrder],
    transactions: [...current.transactions, linkedTx],
    ingredients: nextIngredients,
  });

  const undoAction: UndoAction = {
    kind: 'order',
    orderId,
    orderNumber,
    linkedTransactionId: txId,
    restoredIngredients: Array.from(usedMap.entries()).map(
      ([ingredientId, qtyUsed]) => ({ ingredientId, qtyUsed })
    ),
    label: `ออเดอร์ #${orderNumber} (${totalAmount.toLocaleString('th-TH')} บาท)`,
  };

  syncToServerBestEffort('/api/orders', 'POST', {
    ...params,
    orderId,
    txId,
    orderNumber,
    orderDate: targetDateStr,
    status: orderStatus,
    deductStock: shouldDeductStock,
  });
  return { shopData: saved, undoAction };
}

export async function updateOrderStatusApi(
  orderId: string,
  status: OrderStatus
): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const nextOrders = current.orders.map((o) =>
    o.id === orderId ? { ...o, status } : o
  );
  const saved = writeLocalShopData({ ...current, orders: nextOrders });
  syncToServerBestEffort(`/api/orders/${orderId}/status`, 'PATCH', { status });
  return saved;
}

export async function recordStockPurchaseApi(params: {
  ingredientId: string;
  qtyAdded: number;
  totalCost: number;
  supplierNote: string;
  recordExpense: boolean;
  purchaseDate?: string;
}): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const targetIng = current.ingredients.find((i) => i.id === params.ingredientId);
  if (!targetIng) {
    throw new Error('ไม่พบวัตถุดิบที่เลือก');
  }

  const qtyAdded = Number(params.qtyAdded);
  const totalCost = Number(params.totalCost);
  if (!Number.isFinite(qtyAdded) || qtyAdded <= 0 || !Number.isFinite(totalCost) || totalCost < 0) {
    throw new Error('จำนวนหรือราคาที่ซื้อไม่ถูกต้อง');
  }

  const now = new Date();
  const targetDateStr = isValidDateString(params.purchaseDate)
    ? params.purchaseDate.trim()
    : getBangkokDateString(now);
  const createdAtIso = buildIsoForBangkokDate(targetDateStr);
  const unitCost = Number((totalCost / qtyAdded).toFixed(4));
  const existingValue = Math.max(0, targetIng.stockQty) * targetIng.costPerUnit;
  const newQty = Number((targetIng.stockQty + qtyAdded).toFixed(3));
  const avgUnitCost =
    newQty > 0
      ? Number(((existingValue + totalCost) / newQty).toFixed(4))
      : unitCost;

  const nextIngredients = current.ingredients.map((i) =>
    i.id === targetIng.id ? { ...i, stockQty: newQty, costPerUnit: avgUnitCost } : i
  );

  const purchaseId = `pur-${now.getTime()}`;
  const purchase: StockPurchase = {
    id: purchaseId,
    createdAt: createdAtIso,
    ingredientId: targetIng.id,
    ingredientName: targetIng.name,
    qtyAdded,
    unit: targetIng.unit,
    totalCost,
    unitCost,
    supplierNote: params.supplierNote.trim() || undefined,
  };

  const nextTransactions = [...current.transactions];
  const txId = params.recordExpense ? `tx-${now.getTime()}` : undefined;
  if (txId) {
    nextTransactions.push({
      id: txId,
      date: targetDateStr,
      createdAt: createdAtIso,
      type: 'รายจ่าย',
      category: 'ค่าวัตถุดิบ',
      description: `ซื้อ${targetIng.name} ${qtyAdded} ${targetIng.unit}${
        params.supplierNote.trim() ? ` (${params.supplierNote.trim()})` : ''
      }`,
      amount: totalCost,
      relatedId: purchaseId,
    });
  }

  const saved = writeLocalShopData({
    ...current,
    ingredients: nextIngredients,
    stockPurchases: [...current.stockPurchases, purchase],
    transactions: nextTransactions,
  });

  syncToServerBestEffort('/api/stock-purchases', 'POST', {
    ...params,
    purchaseId,
    txId,
    purchaseDate: targetDateStr,
  });
  return saved;
}

export async function saveIngredientApi(
  ingredient: Ingredient,
  isNew: boolean
): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const exists = current.ingredients.some((i) => i.id === ingredient.id);
  const nextIngredients =
    isNew && !exists
      ? [...current.ingredients, ingredient]
      : current.ingredients.map((i) => (i.id === ingredient.id ? ingredient : i));

  const saved = writeLocalShopData({ ...current, ingredients: nextIngredients });
  syncToServerBestEffort('/api/ingredients', 'POST', { ingredient, isNew });
  return saved;
}

export async function saveMenuAndRecipeApi(
  menu: MenuItem,
  recipeLines: RecipeItem[],
  isNew: boolean
): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const exists = current.menus.some((m) => m.id === menu.id);
  const nextMenus =
    isNew && !exists
      ? [...current.menus, menu]
      : current.menus.map((m) => (m.id === menu.id ? menu : m));

  const otherRecipes = current.recipes.filter((r) => r.menuId !== menu.id);
  const nextRecipes = [...otherRecipes, ...recipeLines];

  const saved = writeLocalShopData({
    ...current,
    menus: nextMenus,
    recipes: nextRecipes,
  });

  syncToServerBestEffort('/api/menus', 'POST', { menu, recipeLines, isNew });
  return saved;
}

export async function addTransactionApi(params: {
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  date: string;
}): Promise<{ shopData: ShopData; undoAction?: UndoAction }> {
  const current = getInitialLocalShopData();
  const amount = Number(params.amount);
  if (
    (params.type !== 'รายรับ' && params.type !== 'รายจ่าย') ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    throw new Error('ข้อมูลรายรับ-รายจ่ายไม่ถูกต้อง');
  }

  const now = new Date();
  const targetDateStr = isValidDateString(params.date)
    ? params.date.trim()
    : getBangkokDateString(now);
  const txId = `tx-${now.getTime()}`;
  const tx: Transaction = {
    id: txId,
    date: targetDateStr,
    createdAt: buildIsoForBangkokDate(targetDateStr),
    type: params.type,
    category: params.category || 'อื่น ๆ',
    description: params.description.trim() || params.category || 'รายการร้าน',
    amount,
  };

  const saved = writeLocalShopData({
    ...current,
    transactions: [...current.transactions, tx],
  });

  const undoAction: UndoAction = {
    kind: 'transaction',
    transactionId: txId,
    label: `${tx.type}: ${tx.description} (${tx.amount.toLocaleString('th-TH')} บาท)`,
  };

  syncToServerBestEffort('/api/transactions', 'POST', {
    ...params,
    txId,
  });
  return { shopData: saved, undoAction };
}

export async function undoLastActionApi(undo: UndoAction): Promise<ShopData> {
  const current = getInitialLocalShopData();

  if (undo.kind === 'order') {
    const remainingOrders = current.orders.filter((o) => o.id !== undo.orderId);
    const remainingTx = current.transactions.filter(
      (t) => t.id !== undo.linkedTransactionId && t.relatedId !== undo.orderId
    );

    const restoredMap = new Map<string, number>();
    for (const item of undo.restoredIngredients || []) {
      restoredMap.set(
        item.ingredientId,
        (restoredMap.get(item.ingredientId) || 0) + item.qtyUsed
      );
    }

    const restoredIngredients = current.ingredients.map((ing) => {
      const addBack = restoredMap.get(ing.id) || 0;
      return addBack > 0
        ? { ...ing, stockQty: Number((ing.stockQty + addBack).toFixed(3)) }
        : ing;
    });

    const saved = writeLocalShopData({
      ...current,
      orders: remainingOrders,
      transactions: remainingTx,
      ingredients: restoredIngredients,
    });

    syncToServerBestEffort('/api/undo', 'POST', undo);
    return saved;
  }

  const remainingTx = current.transactions.filter(
    (t) => t.id !== undo.transactionId
  );
  const saved = writeLocalShopData({
    ...current,
    transactions: remainingTx,
  });

  syncToServerBestEffort('/api/undo', 'POST', undo);
  return saved;
}

export async function resetShopDataApi(): Promise<ShopData> {
  const clean = createStarterShopData();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LOCAL_EDITED_KEY);
    } catch {
      // ignore
    }
  }
  const saved = writeLocalShopData(clean, false);
  syncToServerBestEffort('/api/reset', 'POST', {});
  return saved;
}

function createClientTrashId(): string {
  return `del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function deleteOrderApi(orderId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const trashId = createClientTrashId();
  const next = applyDeleteOrder(current, orderId, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/orders/${orderId}?trashId=${encodeURIComponent(trashId)}`, 'DELETE');
  return saved;
}

export async function deleteTransactionApi(txId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const trashId = createClientTrashId();
  const next = applyDeleteTransaction(current, txId, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/transactions/${txId}?trashId=${encodeURIComponent(trashId)}`, 'DELETE');
  return saved;
}

export async function deleteStockPurchaseApi(purchaseId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const trashId = createClientTrashId();
  const next = applyDeleteStockPurchase(current, purchaseId, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/stock-purchases/${purchaseId}?trashId=${encodeURIComponent(trashId)}`, 'DELETE');
  return saved;
}

export async function deleteIngredientApi(ingredientId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const trashId = createClientTrashId();
  const next = applyDeleteIngredient(current, ingredientId, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/ingredients/${ingredientId}?trashId=${encodeURIComponent(trashId)}`, 'DELETE');
  return saved;
}

export async function deleteMenuApi(menuId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const trashId = createClientTrashId();
  const next = applyDeleteMenu(current, menuId, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/menus/${menuId}?trashId=${encodeURIComponent(trashId)}`, 'DELETE');
  return saved;
}

export async function restoreDeletedRecordApi(trashId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const next = applyRestoreDeletedRecord(current, trashId);
  if (!next) return current;
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/deleted/${trashId}/restore`, 'POST', {});
  return saved;
}

export async function purgeDeletedRecordApi(trashId: string): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const next = applyPurgeDeletedRecord(current, trashId);
  const saved = writeLocalShopData(next);
  syncToServerBestEffort(`/api/deleted/${trashId}`, 'DELETE');
  return saved;
}

export async function clearDeletedRecordsApi(): Promise<ShopData> {
  const current = getInitialLocalShopData();
  const next = applyClearDeletedRecords(current);
  const saved = writeLocalShopData(next);
  syncToServerBestEffort('/api/deleted', 'DELETE');
  return saved;
}
