import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import type {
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
} from './src/types.ts';
import {
  applyClearDeletedRecords,
  applyDeleteIngredient,
  applyDeleteMenu,
  applyDeleteOrder,
  applyDeleteStockPurchase,
  applyDeleteTransaction,
  applyPurgeDeletedRecord,
  applyRestoreDeletedRecord,
} from './src/utils/shopMutations.ts';

const PORT = Number(process.env.PORT) || 3000;
function resolveDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'horhom-data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}
const DATA_DIR = resolveDataDir();
const DB_FILE = path.join(DATA_DIR, 'horhom-db.json');

function getBangkokDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function isValidDateString(value?: string): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function buildIsoForBangkokDate(dateStr?: string, slot?: DeliverySlot): string {
  const now = new Date();
  const todayStr = getBangkokDateString(now);
  const clean = isValidDateString(dateStr) ? dateStr.trim() : todayStr;
  if (clean === todayStr) {
    return now.toISOString();
  }
  const timePart =
    slot === '11:00-12:00'
      ? '11:30:00'
      : slot === '18:00-19:00'
      ? '18:30:00'
      : '12:00:00';
  const parsed = new Date(`${clean}T${timePart}+07:00`);
  return Number.isNaN(parsed.getTime()) ? now.toISOString() : parsed.toISOString();
}

function createStarterData(): ShopData {
  const menus: MenuItem[] = [
    {
      id: 'menu-moo-sam-chan',
      name: 'ข้าวหมูสามชั้นทอด',
      price: 65,
      imagePath: '/src/assets/images/menu_moo_sam_chan_tod_1796495264571.jpg',
      colorTheme: 'peach',
      active: true,
    },
    {
      id: 'menu-kai-tom',
      name: 'ข้าวไก่ต้มน้ำปลา',
      price: 55,
      imagePath: '/src/assets/images/menu_kai_tom_nam_pla_1796495264182.jpg',
      colorTheme: 'mint',
      active: true,
    },
  ];

  const ingredients: Ingredient[] = [
    {
      id: 'ing-pork-belly',
      name: 'หมูสามชั้น',
      category: 'เนื้อสัตว์',
      unit: 'กรัม',
      stockQty: 3000,
      minThreshold: 800,
      costPerUnit: 0.21,
    },
    {
      id: 'ing-chicken',
      name: 'สะโพกไก่',
      category: 'เนื้อสัตว์',
      unit: 'กรัม',
      stockQty: 3000,
      minThreshold: 800,
      costPerUnit: 0.11,
    },
    {
      id: 'ing-rice',
      name: 'ข้าวหอมมะลิ',
      category: 'ข้าวและแป้ง',
      unit: 'กรัม',
      stockQty: 10000,
      minThreshold: 2000,
      costPerUnit: 0.045,
    },
    {
      id: 'ing-veggie',
      name: 'แตงกวาและผักชี',
      category: 'ผัก',
      unit: 'กรัม',
      stockQty: 1000,
      minThreshold: 250,
      costPerUnit: 0.07,
    },
    {
      id: 'ing-seasoning',
      name: 'น้ำปลาและเครื่องปรุง',
      category: 'เครื่องปรุง',
      unit: 'หน่วย',
      stockQty: 100,
      minThreshold: 20,
      costPerUnit: 3.5,
    },
  ];

  const recipes: RecipeItem[] = [
    // ข้าวหมูสามชั้นทอด
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-pork-belly', quantityPerServing: 120 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-rice', quantityPerServing: 180 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-veggie', quantityPerServing: 30 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-seasoning', quantityPerServing: 1 },
    // ข้าวไก่ต้มน้ำปลา
    { menuId: 'menu-kai-tom', ingredientId: 'ing-chicken', quantityPerServing: 150 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-rice', quantityPerServing: 180 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-veggie', quantityPerServing: 30 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-seasoning', quantityPerServing: 1 },
  ];

  return {
    updatedAt: new Date().toISOString(),
    menus,
    ingredients,
    recipes,
    orders: [],
    transactions: [],
    stockPurchases: [],
  };
}

function ensureDbInitialized(): ShopData {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const starter = createStarterData();
    fs.writeFileSync(DB_FILE, JSON.stringify(starter, null, 2), 'utf-8');
    return starter;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  const parsed = JSON.parse(raw) as ShopData;

  // Migrate untouched previous default seed to the user's exact 2-menu setup
  const isUntouchedLegacySeed =
    parsed.orders.length === 0 &&
    parsed.transactions.length === 0 &&
    parsed.stockPurchases.length === 0 &&
    parsed.menus.some((m) => m.id === 'menu-kaprao');

  if (isUntouchedLegacySeed) {
    const starter = createStarterData();
    fs.writeFileSync(DB_FILE, JSON.stringify(starter, null, 2), 'utf-8');
    return starter;
  }

  return parsed;
}

interface BroadcastMeta {
  sourceClientId?: string;
  summary?: string;
}

let broadcastShopUpdate:
  | ((data: ShopData, meta?: BroadcastMeta) => void)
  | null = null;

function getClientId(req: express.Request): string | undefined {
  const val = req.header('x-horhom-client-id');
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function writeAndVerifyDb(
  nextData: ShopData,
  verifyFn: (persisted: ShopData) => boolean,
  broadcastMeta?: BroadcastMeta
): ShopData {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const payload: ShopData = {
    ...nextData,
    updatedAt: new Date().toISOString(),
  };
  const tmpFile = `${DB_FILE}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);

  const rawBack = fs.readFileSync(DB_FILE, 'utf-8');
  const persisted = JSON.parse(rawBack) as ShopData;
  if (!verifyFn(persisted)) {
    throw new Error('ตรวจสอบความถูกต้องหลังบันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่');
  }
  if (broadcastShopUpdate) {
    broadcastShopUpdate(persisted, broadcastMeta);
  }
  return persisted;
}

function computeMenuCost(
  menuId: string,
  recipes: RecipeItem[],
  ingredients: Ingredient[]
): number {
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  return recipes
    .filter((r) => r.menuId === menuId)
    .reduce((sum, r) => {
      const ing = ingMap.get(r.ingredientId);
      return ing ? sum + r.quantityPerServing * ing.costPerUnit : sum;
    }, 0);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/ws/shop') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    aliveMap.set(ws, true);
    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    try {
      const current = ensureDbInitialized();
      ws.send(JSON.stringify({ type: 'shop:init', data: current }));
    } catch {
      // ignore send error during disconnect
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === 'shop:sync' && ws.readyState === WebSocket.OPEN) {
          const latest = ensureDbInitialized();
          ws.send(JSON.stringify({ type: 'shop:init', data: latest }));
        }
      } catch {
        // ignore malformed client messages
      }
    });
  });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        return;
      }
      aliveMap.set(ws, false);
      ws.ping();
    });
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  broadcastShopUpdate = (data, meta) => {
    const message = JSON.stringify({
      type: 'shop:updated',
      data,
      sourceClientId: meta?.sourceClientId,
      summary: meta?.summary,
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/share-info', (_req, res) => {
    res.json({
      appUrl: typeof process.env.APP_URL === 'string' ? process.env.APP_URL : '',
    });
  });

  app.get('/api/shop', (_req, res) => {
    try {
      const data = ensureDbInitialized();
      res.json({ verified: true, data });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'โหลดข้อมูลร้านไม่สำเร็จ',
      });
    }
  });

  app.post('/api/orders', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const body = req.body as {
        cart?: Record<string, number>;
        note?: string;
        deliverySlot?: string;
        customerName?: string;
        customerPhone?: string;
        customerAddress?: string;
        orderDate?: string;
        status?: OrderStatus;
        deductStock?: boolean;
        orderId?: string;
        txId?: string;
        orderNumber?: string;
      };
      const cart = body.cart || {};

      const entries = Object.entries(cart).filter(
        ([, qty]) => typeof qty === 'number' && qty > 0
      );
      if (entries.length === 0) {
        res.status(400).json({ verified: false, error: 'กรุณาเลือกเมนูอย่างน้อย 1 รายการ' });
        return;
      }

      const now = new Date();
      const todayStr = getBangkokDateString(now);
      const targetDateStr = isValidDateString(body.orderDate)
        ? body.orderDate.trim()
        : todayStr;
      const deliverySlot: DeliverySlot | undefined =
        body.deliverySlot === '11:00-12:00' || body.deliverySlot === '18:00-19:00'
          ? body.deliverySlot
          : undefined;
      const orderCreatedAt = buildIsoForBangkokDate(targetDateStr, deliverySlot);

      const dateOrderCount = current.orders.filter(
        (o) => getBangkokDateString(new Date(o.createdAt)) === targetDateStr
      ).length;

      const orderNumber =
        typeof body.orderNumber === 'string' && body.orderNumber.trim()
          ? body.orderNumber.trim()
          : `${targetDateStr.replace(/-/g, '').slice(4)}-${String(
              dateOrderCount + 1
            ).padStart(3, '0')}`;
      const orderId =
        typeof body.orderId === 'string' && body.orderId.trim()
          ? body.orderId.trim()
          : `ord-${now.getTime()}`;

      const items: OrderItem[] = [];
      for (const [menuId, qty] of entries) {
        const menu = current.menus.find((m) => m.id === menuId);
        if (!menu) continue;
        const unitCost = computeMenuCost(menu.id, current.recipes, current.ingredients);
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
        res.status(400).json({ verified: false, error: 'ไม่พบเมนูที่เลือกในระบบ' });
        return;
      }

      const totalAmount = items.reduce((s, i) => s + i.lineTotal, 0);
      const totalCost = items.reduce((s, i) => s + i.lineCost, 0);
      const profit = totalAmount - totalCost;

      const customerName =
        typeof body.customerName === 'string' && body.customerName.trim()
          ? body.customerName.trim()
          : undefined;
      const customerPhone =
        typeof body.customerPhone === 'string' && body.customerPhone.trim()
          ? body.customerPhone.trim()
          : undefined;
      const customerAddress =
        typeof body.customerAddress === 'string' && body.customerAddress.trim()
          ? body.customerAddress.trim()
          : undefined;
      const orderStatus: OrderStatus =
        body.status === 'เสร็จแล้ว' || body.status === 'กำลังทำ'
          ? body.status
          : targetDateStr < todayStr
          ? 'เสร็จแล้ว'
          : 'กำลังทำ';
      const shouldDeductStock = body.deductStock !== false;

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
        note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : undefined,
        stockDeducted: shouldDeductStock,
      };

      const txId =
        typeof body.txId === 'string' && body.txId.trim()
          ? body.txId.trim()
          : `tx-${now.getTime()}`;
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

      const persisted = writeAndVerifyDb(
        {
          ...current,
          orders: [...current.orders, newOrder],
          transactions: [...current.transactions, linkedTx],
          ingredients: nextIngredients,
        },
        (d) =>
          d.orders.some((o) => o.id === orderId) &&
          d.transactions.some((t) => t.id === txId),
        {
          sourceClientId: getClientId(req),
          summary: `ออเดอร์ใหม่ #${orderNumber}`,
        }
      );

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

      res.status(201).json({ verified: true, data: persisted, undoAction });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'บันทึกออเดอร์ไม่สำเร็จ',
      });
    }
  });

  app.patch('/api/orders/:id/status', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const orderId = req.params.id;
      const status = (req.body as { status?: OrderStatus }).status;
      if (status !== 'กำลังทำ' && status !== 'เสร็จแล้ว') {
        res.status(400).json({ verified: false, error: 'สถานะออเดอร์ไม่ถูกต้อง' });
        return;
      }

      if (!current.orders.some((o) => o.id === orderId)) {
        res.status(404).json({ verified: false, error: 'ไม่พบออเดอร์ที่ต้องการอัปเดต' });
        return;
      }

      const nextOrders = current.orders.map((o) =>
        o.id === orderId ? { ...o, status } : o
      );

      const targetOrder = current.orders.find((o) => o.id === orderId);
      const persisted = writeAndVerifyDb(
        { ...current, orders: nextOrders },
        (d) => d.orders.some((o) => o.id === orderId && o.status === status),
        {
          sourceClientId: getClientId(req),
          summary: `ออเดอร์ #${targetOrder?.orderNumber || ''} ${status}`,
        }
      );

      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'อัปเดตสถานะออเดอร์ไม่สำเร็จ',
      });
    }
  });

  app.post('/api/stock-purchases', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const body = req.body as {
        ingredientId?: string;
        qtyAdded?: number;
        totalCost?: number;
        supplierNote?: string;
        recordExpense?: boolean;
        purchaseDate?: string;
        purchaseId?: string;
        txId?: string;
      };

      const targetIng = current.ingredients.find((i) => i.id === body.ingredientId);
      const qtyAdded = Number(body.qtyAdded);
      const totalCost = Number(body.totalCost);

      if (!targetIng) {
        res.status(400).json({ verified: false, error: 'ไม่พบวัตถุดิบที่เลือก' });
        return;
      }
      if (!Number.isFinite(qtyAdded) || qtyAdded <= 0 || !Number.isFinite(totalCost) || totalCost < 0) {
        res.status(400).json({ verified: false, error: 'จำนวนหรือราคาที่ซื้อไม่ถูกต้อง' });
        return;
      }

      const now = new Date();
      const targetDateStr = isValidDateString(body.purchaseDate)
        ? body.purchaseDate.trim()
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

      const purchaseId =
        typeof body.purchaseId === 'string' && body.purchaseId.trim()
          ? body.purchaseId.trim()
          : `pur-${now.getTime()}`;
      const purchase: StockPurchase = {
        id: purchaseId,
        createdAt: createdAtIso,
        ingredientId: targetIng.id,
        ingredientName: targetIng.name,
        qtyAdded,
        unit: targetIng.unit,
        totalCost,
        unitCost,
        supplierNote: body.supplierNote?.trim() || undefined,
      };

      const nextTransactions = [...current.transactions];
      let createdTxId: string | undefined;
      if (body.recordExpense) {
        createdTxId =
          typeof body.txId === 'string' && body.txId.trim()
            ? body.txId.trim()
            : `tx-${now.getTime()}`;
        nextTransactions.push({
          id: createdTxId,
          date: targetDateStr,
          createdAt: createdAtIso,
          type: 'รายจ่าย',
          category: 'ค่าวัตถุดิบ',
          description: `ซื้อ${targetIng.name} ${qtyAdded} ${targetIng.unit}${
            body.supplierNote?.trim() ? ` (${body.supplierNote.trim()})` : ''
          }`,
          amount: totalCost,
          relatedId: purchaseId,
        });
      }

      const persisted = writeAndVerifyDb(
        {
          ...current,
          ingredients: nextIngredients,
          stockPurchases: [...current.stockPurchases, purchase],
          transactions: nextTransactions,
        },
        (d) =>
          d.stockPurchases.some((p) => p.id === purchaseId) &&
          (!createdTxId || d.transactions.some((t) => t.id === createdTxId)),
        {
          sourceClientId: getClientId(req),
          summary: `ซื้อ${targetIng.name} +${qtyAdded} ${targetIng.unit}`,
        }
      );

      res.status(201).json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'บันทึกซื้อวัตถุดิบไม่สำเร็จ',
      });
    }
  });

  app.post('/api/ingredients', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const body = req.body as { ingredient?: Ingredient; isNew?: boolean };
      const ing = body.ingredient;

      if (!ing || !ing.id || !ing.name?.trim() || !ing.unit?.trim()) {
        res.status(400).json({ verified: false, error: 'ข้อมูลวัตถุดิบไม่ครบถ้วน' });
        return;
      }

      const exists = current.ingredients.some((i) => i.id === ing.id);
      const nextIngredients =
        body.isNew && !exists
          ? [...current.ingredients, ing]
          : current.ingredients.map((i) => (i.id === ing.id ? ing : i));

      const persisted = writeAndVerifyDb(
        { ...current, ingredients: nextIngredients },
        (d) => d.ingredients.some((i) => i.id === ing.id && i.name === ing.name),
        {
          sourceClientId: getClientId(req),
          summary: `อัปเดตวัตถุดิบ ${ing.name}`,
        }
      );

      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'บันทึกข้อมูลวัตถุดิบไม่สำเร็จ',
      });
    }
  });

  app.post('/api/menus', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const body = req.body as {
        menu?: MenuItem;
        recipeLines?: RecipeItem[];
        isNew?: boolean;
      };
      const menu = body.menu;
      const recipeLines = body.recipeLines || [];

      if (!menu || !menu.id || !menu.name?.trim() || Number(menu.price) <= 0) {
        res.status(400).json({ verified: false, error: 'ข้อมูลเมนูอาหารไม่ถูกต้อง' });
        return;
      }

      const exists = current.menus.some((m) => m.id === menu.id);
      const nextMenus =
        body.isNew && !exists
          ? [...current.menus, menu]
          : current.menus.map((m) => (m.id === menu.id ? menu : m));

      const otherRecipes = current.recipes.filter((r) => r.menuId !== menu.id);
      const nextRecipes = [...otherRecipes, ...recipeLines];

      const persisted = writeAndVerifyDb(
        { ...current, menus: nextMenus, recipes: nextRecipes },
        (d) => d.menus.some((m) => m.id === menu.id && m.name === menu.name),
        {
          sourceClientId: getClientId(req),
          summary: `อัปเดตเมนู ${menu.name}`,
        }
      );

      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'บันทึกเมนูและสูตรอาหารไม่สำเร็จ',
      });
    }
  });

  app.post('/api/transactions', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const body = req.body as {
        type?: TransactionType;
        category?: string;
        description?: string;
        amount?: number;
        date?: string;
        txId?: string;
      };

      const amount = Number(body.amount);
      if (
        (body.type !== 'รายรับ' && body.type !== 'รายจ่าย') ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        res.status(400).json({ verified: false, error: 'ข้อมูลรายรับ-รายจ่ายไม่ถูกต้อง' });
        return;
      }

      const now = new Date();
      const targetDateStr = isValidDateString(body.date)
        ? body.date.trim()
        : getBangkokDateString(now);
      const txId =
        typeof body.txId === 'string' && body.txId.trim()
          ? body.txId.trim()
          : `tx-${now.getTime()}`;
      const tx: Transaction = {
        id: txId,
        date: targetDateStr,
        createdAt: buildIsoForBangkokDate(targetDateStr),
        type: body.type,
        category: body.category || 'อื่น ๆ',
        description: body.description?.trim() || body.category || 'รายการร้าน',
        amount,
      };

      const persisted = writeAndVerifyDb(
        { ...current, transactions: [...current.transactions, tx] },
        (d) => d.transactions.some((t) => t.id === txId),
        {
          sourceClientId: getClientId(req),
          summary: `${tx.type}: ${tx.description}`,
        }
      );

      const undoAction: UndoAction = {
        kind: 'transaction',
        transactionId: txId,
        label: `${tx.type}: ${tx.description} (${tx.amount.toLocaleString('th-TH')} บาท)`,
      };

      res.status(201).json({ verified: true, data: persisted, undoAction });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'บันทึกรายรับ-รายจ่ายไม่สำเร็จ',
      });
    }
  });

  app.post('/api/undo', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const undo = req.body as UndoAction;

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

        const persisted = writeAndVerifyDb(
          {
            ...current,
            orders: remainingOrders,
            transactions: remainingTx,
            ingredients: restoredIngredients,
          },
          (d) => !d.orders.some((o) => o.id === undo.orderId),
          {
            sourceClientId: getClientId(req),
            summary: `ย้อนออเดอร์ #${undo.orderNumber}`,
          }
        );

        res.json({ verified: true, data: persisted });
        return;
      }

      if (undo.kind === 'transaction') {
        const remainingTx = current.transactions.filter(
          (t) => t.id !== undo.transactionId
        );
        const persisted = writeAndVerifyDb(
          { ...current, transactions: remainingTx },
          (d) => !d.transactions.some((t) => t.id === undo.transactionId),
          {
            sourceClientId: getClientId(req),
            summary: `ย้อนรายการรายรับ-รายจ่ายล่าสุด`,
          }
        );
        res.json({ verified: true, data: persisted });
        return;
      }

      res.status(400).json({ verified: false, error: 'ไม่สามารถย้อนรายการนี้ได้' });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ย้อนรายการล่าสุดไม่สำเร็จ',
      });
    }
  });

  app.post('/api/reset', (req, res) => {
    try {
      const fresh = { ...createStarterData(), deletedItems: [] };
      const persisted = writeAndVerifyDb(
        fresh,
        (d) =>
          d.orders.length === 0 &&
          d.transactions.length === 0 &&
          d.stockPurchases.length === 0,
        {
          sourceClientId: getClientId(req),
          summary: 'รีเซ็ตข้อมูลร้านเริ่มใหม่จากศูนย์',
        }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'รีเซ็ตข้อมูลไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/orders/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const trashId = typeof req.query.trashId === 'string' ? req.query.trashId : undefined;
      const next = applyDeleteOrder(current, req.params.id, trashId);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบออเดอร์ที่ต้องการลบ' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !d.orders.some((o) => o.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบออเดอร์ลงประวัติถังขยะ' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบออเดอร์ไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/transactions/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const trashId = typeof req.query.trashId === 'string' ? req.query.trashId : undefined;
      const next = applyDeleteTransaction(current, req.params.id, trashId);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบรายการที่ต้องการลบ' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !d.transactions.some((t) => t.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบรายการรายรับ-รายจ่าย' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบรายการไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/stock-purchases/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const trashId = typeof req.query.trashId === 'string' ? req.query.trashId : undefined;
      const next = applyDeleteStockPurchase(current, req.params.id, trashId);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบรายการซื้อวัตถุดิบ' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !d.stockPurchases.some((p) => p.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบรายการซื้อวัตถุดิบ' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบรายการซื้อวัตถุดิบไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/ingredients/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const trashId = typeof req.query.trashId === 'string' ? req.query.trashId : undefined;
      const next = applyDeleteIngredient(current, req.params.id, trashId);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบวัตถุดิบที่ต้องการลบ' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !d.ingredients.some((i) => i.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบวัตถุดิบ' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบวัตถุดิบไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/menus/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const trashId = typeof req.query.trashId === 'string' ? req.query.trashId : undefined;
      const next = applyDeleteMenu(current, req.params.id, trashId);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบเมนูที่ต้องการลบ' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !d.menus.some((m) => m.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบเมนูอาหาร' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบเมนูไม่สำเร็จ',
      });
    }
  });

  app.post('/api/deleted/:id/restore', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const next = applyRestoreDeletedRecord(current, req.params.id);
      if (!next) {
        res.status(404).json({ verified: false, error: 'ไม่พบรายการที่จะกู้คืน' });
        return;
      }
      const persisted = writeAndVerifyDb(
        next,
        (d) => !(d.deletedItems || []).some((item) => item.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'กู้คืนรายการที่ลบ' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'กู้คืนรายการไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/deleted/:id', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const next = applyPurgeDeletedRecord(current, req.params.id);
      const persisted = writeAndVerifyDb(
        next,
        (d) => !(d.deletedItems || []).some((item) => item.id === req.params.id),
        { sourceClientId: getClientId(req), summary: 'ลบประวัติถาวร' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ลบประวัติถาวรไม่สำเร็จ',
      });
    }
  });

  app.delete('/api/deleted', (req, res) => {
    try {
      const current = ensureDbInitialized();
      const next = applyClearDeletedRecords(current);
      const persisted = writeAndVerifyDb(
        next,
        (d) => (d.deletedItems || []).length === 0,
        { sourceClientId: getClientId(req), summary: 'ล้างประวัติที่ลบทั้งหมด' }
      );
      res.json({ verified: true, data: persisted });
    } catch (err) {
      res.status(500).json({
        verified: false,
        error: err instanceof Error ? err.message : 'ล้างประวัติที่ลบไม่สำเร็จ',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Horhom server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Horhom server:', err);
  process.exit(1);
});
