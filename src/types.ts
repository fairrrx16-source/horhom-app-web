export type MainTab = 'overview' | 'orders' | 'inventory' | 'ledger' | 'summary';

export type OrderStatus = 'กำลังทำ' | 'เสร็จแล้ว';

export type DeliverySlot = '11:00-12:00' | '18:00-19:00';

export type TransactionType = 'รายรับ' | 'รายจ่าย';

export type MenuColorTheme = 'mint' | 'butter' | 'peach' | 'sky' | 'taro';

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  imagePath?: string;
  colorTheme?: MenuColorTheme;
  active: boolean;
}

export interface Ingredient {
  id: string;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  minThreshold: number;
  costPerUnit: number;
}

export interface RecipeItem {
  menuId: string;
  ingredientId: string;
  quantityPerServing: number;
}

export interface OrderItem {
  menuId: string;
  menuName: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
  lineCost: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  items: OrderItem[];
  totalAmount: number;
  totalCost: number;
  profit: number;
  status: OrderStatus;
  deliverySlot?: DeliverySlot;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  note?: string;
  stockDeducted?: boolean;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD (Asia/Bangkok)
  createdAt: string;
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  relatedId?: string;
}

export interface StockPurchase {
  id: string;
  createdAt: string;
  ingredientId: string;
  ingredientName: string;
  qtyAdded: number;
  unit: string;
  totalCost: number;
  unitCost: number;
  supplierNote?: string;
}

export type DeletedRecordKind =
  | 'order'
  | 'transaction'
  | 'stockPurchase'
  | 'ingredient'
  | 'menu';

export interface DeletedRecord {
  id: string;
  kind: DeletedRecordKind;
  deletedAt: string;
  title: string;
  detail: string;
  order?: Order;
  linkedTransaction?: Transaction;
  transaction?: Transaction;
  stockPurchase?: StockPurchase;
  ingredient?: Ingredient;
  menu?: MenuItem;
  recipes?: RecipeItem[];
  ingredientAdjustments?: Array<{ ingredientId: string; qtyDelta: number }>;
}

export interface ShopData {
  updatedAt: string;
  menus: MenuItem[];
  ingredients: Ingredient[];
  recipes: RecipeItem[];
  orders: Order[];
  transactions: Transaction[];
  stockPurchases: StockPurchase[];
  deletedItems?: DeletedRecord[];
}

export type UndoAction =
  | {
      kind: 'order';
      orderId: string;
      orderNumber: string;
      linkedTransactionId?: string;
      restoredIngredients: Array<{ ingredientId: string; qtyUsed: number }>;
      label: string;
    }
  | {
      kind: 'transaction';
      transactionId: string;
      label: string;
    };

export interface ConfirmDialogState {
  title: string;
  message: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
}
