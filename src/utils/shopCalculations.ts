import {
  DeliverySlot,
  Ingredient,
  MenuItem,
  Order,
  RecipeItem,
  ShopData,
} from '../types';

export const DELIVERY_SLOTS: Array<{
  id: DeliverySlot;
  label: string;
  shortLabel: string;
}> = [
  {
    id: '11:00-12:00',
    label: 'รอบ 11.00 - 12.00 น.',
    shortLabel: '11.00-12.00 น.',
  },
  {
    id: '18:00-19:00',
    label: 'รอบ 18.00 - 19.00 น.',
    shortLabel: '18.00-19.00 น.',
  },
];

export function getDeliverySlotLabel(slot?: DeliverySlot): string {
  if (slot === '11:00-12:00') return 'ส่งรอบ 11.00 - 12.00 น.';
  if (slot === '18:00-19:00') return 'ส่งรอบ 18.00 - 19.00 น.';
  return '';
}

export function getDefaultDeliverySlot(date: Date = new Date()): DeliverySlot {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    hour12: false,
  }).format(date);
  const hour = Number(hourStr);
  return Number.isFinite(hour) && hour < 12 ? '11:00-12:00' : '18:00-19:00';
}

export function getBangkokDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isValidDateString(value?: string): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export function shiftBangkokDateString(daysDelta: number): string {
  const todayStr = getBangkokDateString();
  const base = new Date(`${todayStr}T12:00:00+07:00`);
  base.setDate(base.getDate() + daysDelta);
  return getBangkokDateString(base);
}

export function buildIsoForBangkokDate(
  dateStr?: string,
  slot?: DeliverySlot
): string {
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

export function formatThaiDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const parsed = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  }).format(parsed);
}

export function formatThaiDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatThaiTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatBaht(amount: number): string {
  return `฿${amount.toLocaleString('th-TH', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQty(qty: number): string {
  return qty.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function getMenuCostPerServing(
  menuId: string,
  recipes: RecipeItem[],
  ingredients: Ingredient[]
): number {
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  return recipes
    .filter((r) => r.menuId === menuId)
    .reduce((sum, r) => {
      const ing = ingMap.get(r.ingredientId);
      if (!ing) return sum;
      return sum + r.quantityPerServing * ing.costPerUnit;
    }, 0);
}

export function getSortedPopularMenus(menus: MenuItem[], orders: Order[]): MenuItem[] {
  const counts = new Map<string, number>();
  for (const order of orders) {
    for (const item of order.items) {
      counts.set(item.menuId, (counts.get(item.menuId) || 0) + item.qty);
    }
  }
  return [...menus]
    .filter((m) => m.active)
    .sort((a, b) => {
      const diff = (counts.get(b.id) || 0) - (counts.get(a.id) || 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'th');
    });
}

export function getMenuSoldCountMap(orders: Order[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const order of orders) {
    for (const item of order.items) {
      counts.set(item.menuId, (counts.get(item.menuId) || 0) + item.qty);
    }
  }
  return counts;
}

export function getLowStockIngredients(ingredients: Ingredient[]): Ingredient[] {
  return ingredients.filter((i) => i.stockQty <= i.minThreshold);
}

export function getTodayMetrics(data: ShopData) {
  const today = getBangkokDateString();
  const todayOrders = data.orders.filter(
    (o) => getBangkokDateString(new Date(o.createdAt)) === today
  );
  const todaySales = todayOrders.reduce((s, o) => s + o.totalAmount, 0);
  const todayRecipeCost = todayOrders.reduce((s, o) => s + o.totalCost, 0);
  const todayGrossProfit = todaySales - todayRecipeCost;

  const todayTx = data.transactions.filter((t) => t.date === today);
  const todayIncome = todayTx
    .filter((t) => t.type === 'รายรับ')
    .reduce((s, t) => s + t.amount, 0);
  const todayExpenses = todayTx
    .filter((t) => t.type === 'รายจ่าย')
    .reduce((s, t) => s + t.amount, 0);
  const todayNetCashflow = todayIncome - todayExpenses;

  const pendingOrders = data.orders
    .filter((o) => o.status === 'กำลังทำ')
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const sortedTodayOrders = [...todayOrders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    today,
    todayOrders: sortedTodayOrders,
    todayOrderCount: todayOrders.length,
    todaySales,
    todayRecipeCost,
    todayGrossProfit,
    todayIncome,
    todayExpenses,
    todayNetCashflow,
    pendingOrders,
  };
}

export type SummaryPeriod = 'today' | '7days' | 'month' | 'all';

export function isDateInPeriod(dateStr: string, period: SummaryPeriod): boolean {
  if (period === 'all') return true;
  const todayStr = getBangkokDateString();
  if (period === 'today') return dateStr === todayStr;

  const todayDate = new Date(`${todayStr}T00:00:00+07:00`);
  const targetDate = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(targetDate.getTime())) return false;

  if (period === '7days') {
    const diffDays = (todayDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays < 7;
  }

  if (period === 'month') {
    return dateStr.slice(0, 7) === todayStr.slice(0, 7);
  }
  return true;
}

export function getPeriodSummary(data: ShopData, period: SummaryPeriod) {
  const orders = data.orders
    .filter((o) => isDateInPeriod(getBangkokDateString(new Date(o.createdAt)), period))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const transactions = data.transactions
    .filter((t) => isDateInPeriod(t.date, period))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const stockPurchases = data.stockPurchases
    .filter((p) => isDateInPeriod(getBangkokDateString(new Date(p.createdAt)), period))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const orderRevenue = orders.reduce((s, o) => s + o.totalAmount, 0);
  const orderRecipeCost = orders.reduce((s, o) => s + o.totalCost, 0);
  const grossProfit = orderRevenue - orderRecipeCost;

  const totalIncome = transactions
    .filter((t) => t.type === 'รายรับ')
    .reduce((s, t) => s + t.amount, 0);
  const totalExpenses = transactions
    .filter((t) => t.type === 'รายจ่าย')
    .reduce((s, t) => s + t.amount, 0);
  const netProfit = totalIncome - totalExpenses;

  return {
    orders,
    transactions,
    stockPurchases,
    orderRevenue,
    orderRecipeCost,
    grossProfit,
    totalIncome,
    totalExpenses,
    netProfit,
  };
}

export function matchesQuery(query: string, ...fields: Array<string | undefined>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => (f || '').toLowerCase().includes(q));
}
