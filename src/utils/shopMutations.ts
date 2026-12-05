import type {
  DeletedRecord,
  ShopData,
} from '../types.ts';

function makeTrashId(providedId?: string): string {
  if (typeof providedId === 'string' && providedId.trim()) {
    return providedId.trim();
  }
  return `del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getDeletedList(data: ShopData): DeletedRecord[] {
  return Array.isArray(data.deletedItems) ? data.deletedItems : [];
}

function pushDeleted(data: ShopData, record: DeletedRecord): DeletedRecord[] {
  return [record, ...getDeletedList(data)].slice(0, 120);
}

export function applyDeleteOrder(data: ShopData, orderId: string, trashId?: string): ShopData | null {
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) return null;

  const linkedTx = data.transactions.find((t) => t.relatedId === orderId);
  const usedMap = new Map<string, number>();
  if (order.stockDeducted !== false) {
    for (const item of order.items) {
      for (const r of data.recipes) {
        if (r.menuId === item.menuId) {
          usedMap.set(
            r.ingredientId,
            (usedMap.get(r.ingredientId) || 0) + r.quantityPerServing * item.qty
          );
        }
      }
    }
  }

  const nextIngredients = data.ingredients.map((ing) => {
    const restoreQty = usedMap.get(ing.id) || 0;
    if (restoreQty <= 0) return ing;
    return {
      ...ing,
      stockQty: Number((ing.stockQty + restoreQty).toFixed(3)),
    };
  });

  const itemSummary = order.items.map((i) => `${i.menuName} × ${i.qty}`).join(', ');
  const trashEntry: DeletedRecord = {
    id: makeTrashId(trashId),
    kind: 'order',
    deletedAt: new Date().toISOString(),
    title: `ออเดอร์ #${order.orderNumber} (${order.totalAmount.toLocaleString('th-TH')} บาท)`,
    detail: [
      itemSummary,
      order.customerName ? `คุณ${order.customerName.replace(/^คุณ/, '')}` : '',
      order.customerAddress ? `ส่งที่ ${order.customerAddress}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    order,
    linkedTransaction: linkedTx,
    ingredientAdjustments: Array.from(usedMap.entries()).map(([ingredientId, qtyDelta]) => ({
      ingredientId,
      qtyDelta,
    })),
  };

  return {
    ...data,
    orders: data.orders.filter((o) => o.id !== orderId),
    transactions: data.transactions.filter((t) => t.relatedId !== orderId),
    ingredients: nextIngredients,
    deletedItems: pushDeleted(data, trashEntry),
  };
}

export function applyDeleteTransaction(
  data: ShopData,
  txId: string,
  trashId?: string
): ShopData | null {
  const tx = data.transactions.find((t) => t.id === txId);
  if (!tx) return null;

  const trashEntry: DeletedRecord = {
    id: makeTrashId(trashId),
    kind: 'transaction',
    deletedAt: new Date().toISOString(),
    title: `${tx.type}: ${tx.description}`,
    detail: `${tx.category} · ${tx.amount.toLocaleString('th-TH')} บาท (${tx.date})`,
    transaction: tx,
  };

  return {
    ...data,
    transactions: data.transactions.filter((t) => t.id !== txId),
    deletedItems: pushDeleted(data, trashEntry),
  };
}

export function applyDeleteStockPurchase(
  data: ShopData,
  purchaseId: string,
  trashId?: string
): ShopData | null {
  const purchase = data.stockPurchases.find((p) => p.id === purchaseId);
  if (!purchase) return null;

  const linkedTx = data.transactions.find((t) => t.relatedId === purchaseId);
  const nextIngredients = data.ingredients.map((ing) => {
    if (ing.id !== purchase.ingredientId) return ing;
    return {
      ...ing,
      stockQty: Math.max(0, Number((ing.stockQty - purchase.qtyAdded).toFixed(3))),
    };
  });

  const trashEntry: DeletedRecord = {
    id: makeTrashId(trashId),
    kind: 'stockPurchase',
    deletedAt: new Date().toISOString(),
    title: `ซื้อ${purchase.ingredientName} (+${purchase.qtyAdded} ${purchase.unit})`,
    detail: `${purchase.totalCost.toLocaleString('th-TH')} บาท${
      purchase.supplierNote ? ` · ${purchase.supplierNote}` : ''
    }`,
    stockPurchase: purchase,
    linkedTransaction: linkedTx,
  };

  return {
    ...data,
    stockPurchases: data.stockPurchases.filter((p) => p.id !== purchaseId),
    transactions: data.transactions.filter((t) => t.relatedId !== purchaseId),
    ingredients: nextIngredients,
    deletedItems: pushDeleted(data, trashEntry),
  };
}

export function applyDeleteIngredient(
  data: ShopData,
  ingredientId: string,
  trashId?: string
): ShopData | null {
  const ing = data.ingredients.find((i) => i.id === ingredientId);
  if (!ing) return null;

  const relatedRecipes = data.recipes.filter((r) => r.ingredientId === ingredientId);
  const trashEntry: DeletedRecord = {
    id: makeTrashId(trashId),
    kind: 'ingredient',
    deletedAt: new Date().toISOString(),
    title: `วัตถุดิบ: ${ing.name}`,
    detail: `คงเหลือ ${ing.stockQty} ${ing.unit} · ${ing.category}`,
    ingredient: ing,
    recipes: relatedRecipes,
  };

  return {
    ...data,
    ingredients: data.ingredients.filter((i) => i.id !== ingredientId),
    recipes: data.recipes.filter((r) => r.ingredientId !== ingredientId),
    deletedItems: pushDeleted(data, trashEntry),
  };
}

export function applyDeleteMenu(
  data: ShopData,
  menuId: string,
  trashId?: string
): ShopData | null {
  const menu = data.menus.find((m) => m.id === menuId);
  if (!menu) return null;

  const relatedRecipes = data.recipes.filter((r) => r.menuId === menuId);
  const trashEntry: DeletedRecord = {
    id: makeTrashId(trashId),
    kind: 'menu',
    deletedAt: new Date().toISOString(),
    title: `เมนู: ${menu.name}`,
    detail: `ราคาขาย ${menu.price.toLocaleString('th-TH')} บาท`,
    menu,
    recipes: relatedRecipes,
  };

  return {
    ...data,
    menus: data.menus.filter((m) => m.id !== menuId),
    recipes: data.recipes.filter((r) => r.menuId !== menuId),
    deletedItems: pushDeleted(data, trashEntry),
  };
}

export function applyRestoreDeletedRecord(data: ShopData, trashId: string): ShopData | null {
  const deletedList = getDeletedList(data);
  const rec = deletedList.find((d) => d.id === trashId);
  if (!rec) return null;

  const remainingDeleted = deletedList.filter((d) => d.id !== trashId);

  if (rec.kind === 'order' && rec.order) {
    const orderExists = data.orders.some((o) => o.id === rec.order!.id);
    const nextOrders = orderExists ? data.orders : [...data.orders, rec.order];

    let nextTransactions = data.transactions;
    if (
      rec.linkedTransaction &&
      !data.transactions.some((t) => t.id === rec.linkedTransaction!.id)
    ) {
      nextTransactions = [...nextTransactions, rec.linkedTransaction];
    }

    let nextIngredients = data.ingredients;
    if (!orderExists && rec.ingredientAdjustments?.length) {
      const deductMap = new Map<string, number>();
      for (const adj of rec.ingredientAdjustments) {
        deductMap.set(adj.ingredientId, (deductMap.get(adj.ingredientId) || 0) + adj.qtyDelta);
      }
      nextIngredients = data.ingredients.map((ing) => {
        const deduct = deductMap.get(ing.id) || 0;
        if (deduct <= 0) return ing;
        return {
          ...ing,
          stockQty: Math.max(0, Number((ing.stockQty - deduct).toFixed(3))),
        };
      });
    }

    return {
      ...data,
      orders: nextOrders,
      transactions: nextTransactions,
      ingredients: nextIngredients,
      deletedItems: remainingDeleted,
    };
  }

  if (rec.kind === 'transaction' && rec.transaction) {
    const exists = data.transactions.some((t) => t.id === rec.transaction!.id);
    return {
      ...data,
      transactions: exists ? data.transactions : [...data.transactions, rec.transaction],
      deletedItems: remainingDeleted,
    };
  }

  if (rec.kind === 'stockPurchase' && rec.stockPurchase) {
    const exists = data.stockPurchases.some((p) => p.id === rec.stockPurchase!.id);
    const nextPurchases = exists
      ? data.stockPurchases
      : [...data.stockPurchases, rec.stockPurchase];

    let nextTransactions = data.transactions;
    if (
      rec.linkedTransaction &&
      !data.transactions.some((t) => t.id === rec.linkedTransaction!.id)
    ) {
      nextTransactions = [...nextTransactions, rec.linkedTransaction];
    }

    const nextIngredients = exists
      ? data.ingredients
      : data.ingredients.map((ing) =>
          ing.id === rec.stockPurchase!.ingredientId
            ? {
                ...ing,
                stockQty: Number((ing.stockQty + rec.stockPurchase!.qtyAdded).toFixed(3)),
              }
            : ing
        );

    return {
      ...data,
      stockPurchases: nextPurchases,
      transactions: nextTransactions,
      ingredients: nextIngredients,
      deletedItems: remainingDeleted,
    };
  }

  if (rec.kind === 'ingredient' && rec.ingredient) {
    const exists = data.ingredients.some((i) => i.id === rec.ingredient!.id);
    const nextIngredients = exists
      ? data.ingredients
      : [...data.ingredients, rec.ingredient];
    const menuIds = new Set(data.menus.map((m) => m.id));
    const existingKeys = new Set(data.recipes.map((r) => `${r.menuId}:${r.ingredientId}`));
    const extraRecipes = (rec.recipes || []).filter(
      (r) => menuIds.has(r.menuId) && !existingKeys.has(`${r.menuId}:${r.ingredientId}`)
    );

    return {
      ...data,
      ingredients: nextIngredients,
      recipes: [...data.recipes, ...extraRecipes],
      deletedItems: remainingDeleted,
    };
  }

  if (rec.kind === 'menu' && rec.menu) {
    const exists = data.menus.some((m) => m.id === rec.menu!.id);
    const nextMenus = exists ? data.menus : [...data.menus, rec.menu];
    const ingIds = new Set(data.ingredients.map((i) => i.id));
    const existingKeys = new Set(data.recipes.map((r) => `${r.menuId}:${r.ingredientId}`));
    const extraRecipes = (rec.recipes || []).filter(
      (r) => ingIds.has(r.ingredientId) && !existingKeys.has(`${r.menuId}:${r.ingredientId}`)
    );

    return {
      ...data,
      menus: nextMenus,
      recipes: [...data.recipes, ...extraRecipes],
      deletedItems: remainingDeleted,
    };
  }

  return {
    ...data,
    deletedItems: remainingDeleted,
  };
}

export function applyPurgeDeletedRecord(data: ShopData, trashId: string): ShopData {
  return {
    ...data,
    deletedItems: getDeletedList(data).filter((d) => d.id !== trashId),
  };
}

export function applyClearDeletedRecords(data: ShopData): ShopData {
  return {
    ...data,
    deletedItems: [],
  };
}
