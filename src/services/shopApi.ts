import {
  DeliverySlot,
  Ingredient,
  MenuItem,
  OrderStatus,
  RecipeItem,
  ShopData,
  TransactionType,
  UndoAction,
} from '../types';

export const CLIENT_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

interface ApiResponse<T = ShopData> {
  verified: boolean;
  data: T;
  undoAction?: UndoAction;
  error?: string;
}

async function requestVerified<T = ShopData>(
  url: string,
  init?: RequestInit
): Promise<ApiResponse<T>> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-horhom-client-id': CLIENT_ID,
      ...(init?.headers ?? {}),
    },
  });

  const json = (await res.json().catch(() => ({}))) as ApiResponse<T>;

  if (!res.ok || !json.verified || !json.data) {
    throw new Error(json.error || 'บันทึกหรือตรวจสอบข้อมูลไม่สำเร็จ กรุณาลองใหม่');
  }

  return json;
}

export async function fetchShopData(): Promise<ShopData> {
  const res = await requestVerified<ShopData>('/api/shop');
  return res.data;
}

export async function fetchShareInfo(): Promise<string> {
  try {
    const res = await fetch('/api/share-info');
    if (res.ok) {
      const json = (await res.json()) as { appUrl?: string };
      if (json.appUrl && json.appUrl !== 'MY_APP_URL') {
        return json.appUrl;
      }
    }
  } catch {
    // fallback to current origin
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
}

export function subscribeShopRealtime(callbacks: {
  onShopData: (data: ShopData, meta?: { isRemote: boolean; summary?: string }) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  let closedByCaller = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let backoffMs = 1000;
  let hasConnectedOnce = false;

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
      backoffMs = 1000;
      if (hasConnectedOnce) {
        socket?.send(JSON.stringify({ type: 'shop:sync' }));
      }
      hasConnectedOnce = true;
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          data?: ShopData;
          sourceClientId?: string;
          summary?: string;
        };
        if (!msg.data) return;

        if (msg.type === 'shop:init') {
          callbacks.onShopData(msg.data, { isRemote: false });
        } else if (msg.type === 'shop:updated') {
          const isRemote = Boolean(msg.sourceClientId && msg.sourceClientId !== CLIENT_ID);
          callbacks.onShopData(msg.data, { isRemote, summary: msg.summary });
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
      // let onclose handle reconnect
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
    backoffMs = Math.min(backoffMs * 2, 10000);
  };

  connect();

  return () => {
    closedByCaller = true;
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
}): Promise<{ shopData: ShopData; undoAction?: UndoAction }> {
  const res = await requestVerified<ShopData>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return { shopData: res.data, undoAction: res.undoAction };
}

export async function updateOrderStatusApi(
  orderId: string,
  status: OrderStatus
): Promise<ShopData> {
  const res = await requestVerified<ShopData>(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return res.data;
}

export async function recordStockPurchaseApi(params: {
  ingredientId: string;
  qtyAdded: number;
  totalCost: number;
  supplierNote: string;
  recordExpense: boolean;
}): Promise<ShopData> {
  const res = await requestVerified<ShopData>('/api/stock-purchases', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.data;
}

export async function saveIngredientApi(
  ingredient: Ingredient,
  isNew: boolean
): Promise<ShopData> {
  const res = await requestVerified<ShopData>('/api/ingredients', {
    method: 'POST',
    body: JSON.stringify({ ingredient, isNew }),
  });
  return res.data;
}

export async function saveMenuAndRecipeApi(
  menu: MenuItem,
  recipeLines: RecipeItem[],
  isNew: boolean
): Promise<ShopData> {
  const res = await requestVerified<ShopData>('/api/menus', {
    method: 'POST',
    body: JSON.stringify({ menu, recipeLines, isNew }),
  });
  return res.data;
}

export async function addTransactionApi(params: {
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  date: string;
}): Promise<{ shopData: ShopData; undoAction?: UndoAction }> {
  const res = await requestVerified<ShopData>('/api/transactions', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return { shopData: res.data, undoAction: res.undoAction };
}

export async function undoLastActionApi(undo: UndoAction): Promise<ShopData> {
  const res = await requestVerified<ShopData>('/api/undo', {
    method: 'POST',
    body: JSON.stringify(undo),
  });
  return res.data;
}
