import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  History,
  Loader2,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { Ingredient, MenuItem, RecipeItem, ShopData, StockPurchase } from '../types';
import {
  formatBaht,
  formatQty,
  formatThaiDateTime,
  getBangkokDateString,
  getLowStockIngredients,
  getMenuCostPerServing,
  matchesQuery,
} from '../utils/shopCalculations';
import { getMenuTheme } from './HorhomLogo';
import { MenuRecipeModal } from './MenuRecipeModal';

interface InventoryPageProps {
  data: ShopData;
  isSaving: boolean;
  onRecordStockPurchase: (params: {
    ingredientId: string;
    qtyAdded: number;
    totalCost: number;
    supplierNote: string;
    recordExpense: boolean;
    purchaseDate?: string;
  }) => Promise<void>;
  onSaveIngredient: (ingredient: Ingredient, isNew: boolean) => Promise<void>;
  onSaveMenuAndRecipe: (
    menu: MenuItem,
    recipeLines: RecipeItem[],
    isNew: boolean
  ) => Promise<void>;
  onDeleteIngredient: (ingredient: Ingredient) => void;
  onDeleteMenu: (menu: MenuItem) => void;
  onDeleteStockPurchase: (purchase: StockPurchase) => void;
  onOpenTrash: () => void;
}

type InventorySubTab = 'stock' | 'recipes' | 'history';

const INGREDIENT_CATEGORIES = [
  'เนื้อสัตว์',
  'ข้าวและแป้ง',
  'ไข่',
  'ผัก',
  'เครื่องปรุง',
  'บรรจุภัณฑ์',
  'อื่น ๆ',
];

export const InventoryPage: React.FC<InventoryPageProps> = ({
  data,
  isSaving,
  onRecordStockPurchase,
  onSaveIngredient,
  onSaveMenuAndRecipe,
  onDeleteIngredient,
  onDeleteMenu,
  onDeleteStockPurchase,
  onOpenTrash,
}) => {
  const [subTab, setSubTab] = useState<InventorySubTab>('stock');
  const [searchQuery, setSearchQuery] = useState('');

  // Purchase modal state
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseIngId, setPurchaseIngId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState('');
  const [purchaseTotalCost, setPurchaseTotalCost] = useState('');
  const [purchaseNote, setPurchaseNote] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => getBangkokDateString());
  const [purchaseLogExpense, setPurchaseLogExpense] = useState(true);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // Add/Edit ingredient modal state
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [ingName, setIngName] = useState('');
  const [ingCategory, setIngCategory] = useState('เนื้อสัตว์');
  const [ingUnit, setIngUnit] = useState('กรัม');
  const [ingStock, setIngStock] = useState('0');
  const [ingMin, setIngMin] = useState('500');
  const [ingCost, setIngCost] = useState('0');
  const [ingError, setIngError] = useState<string | null>(null);

  // Add/Edit menu & recipe modal state
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);

  const lowStock = useMemo(
    () => getLowStockIngredients(data.ingredients),
    [data.ingredients]
  );

  const filteredIngredients = useMemo(
    () =>
      data.ingredients.filter((i) =>
        matchesQuery(searchQuery, i.name, i.category, i.unit)
      ),
    [data.ingredients, searchQuery]
  );

  const filteredMenus = useMemo(
    () => data.menus.filter((m) => matchesQuery(searchQuery, m.name)),
    [data.menus, searchQuery]
  );

  const filteredPurchases = useMemo(
    () =>
      [...data.stockPurchases]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .filter((p) =>
          matchesQuery(searchQuery, p.ingredientName, p.supplierNote, p.unit)
        ),
    [data.stockPurchases, searchQuery]
  );

  const openPurchaseModal = (ingredientId?: string) => {
    const defaultId = ingredientId || data.ingredients[0]?.id || '';
    setPurchaseIngId(defaultId);
    setPurchaseQty('');
    setPurchaseTotalCost('');
    setPurchaseNote('');
    setPurchaseDate(getBangkokDateString());
    setPurchaseLogExpense(true);
    setPurchaseError(null);
    setPurchaseOpen(true);
  };

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(purchaseQty);
    const total = Number(purchaseTotalCost);
    if (!purchaseIngId) {
      setPurchaseError('กรุณาเลือกวัตถุดิบ');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setPurchaseError('กรุณากรอกจำนวนที่ซื้อให้มากกว่า 0');
      return;
    }
    if (!Number.isFinite(total) || total < 0) {
      setPurchaseError('กรุณากรอกราคารวมที่ซื้อให้ถูกต้อง');
      return;
    }

    setPurchaseError(null);
    await onRecordStockPurchase({
      ingredientId: purchaseIngId,
      qtyAdded: qty,
      totalCost: total,
      supplierNote: purchaseNote.trim(),
      recordExpense: purchaseLogExpense,
      purchaseDate,
    });
    setPurchaseOpen(false);
  };

  const openIngredientModal = (ing?: Ingredient) => {
    if (ing) {
      setEditingIng(ing);
      setIngName(ing.name);
      setIngCategory(ing.category);
      setIngUnit(ing.unit);
      setIngStock(String(ing.stockQty));
      setIngMin(String(ing.minThreshold));
      setIngCost(String(ing.costPerUnit));
    } else {
      setEditingIng(null);
      setIngName('');
      setIngCategory('เนื้อสัตว์');
      setIngUnit('กรัม');
      setIngStock('0');
      setIngMin('500');
      setIngCost('0');
    }
    setIngError(null);
    setIngModalOpen(true);
  };

  const handleIngredientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingName.trim()) {
      setIngError('กรุณากรอกชื่อวัตถุดิบ');
      return;
    }
    if (!ingUnit.trim()) {
      setIngError('กรุณากรอกหน่วยนับ เช่น กรัม, ฟอง, ขวด');
      return;
    }
    const stock = Number(ingStock);
    const min = Number(ingMin);
    const cost = Number(ingCost);
    if (
      !Number.isFinite(stock) ||
      stock < 0 ||
      !Number.isFinite(min) ||
      min < 0 ||
      !Number.isFinite(cost) ||
      cost < 0
    ) {
      setIngError('กรุณากรอกตัวเลขให้ถูกต้อง (ไม่ติดลบ)');
      return;
    }

    const item: Ingredient = {
      id: editingIng ? editingIng.id : `ing-${Date.now()}`,
      name: ingName.trim(),
      category: ingCategory,
      unit: ingUnit.trim(),
      stockQty: stock,
      minThreshold: min,
      costPerUnit: cost,
    };

    setIngError(null);
    await onSaveIngredient(item, !editingIng);
    setIngModalOpen(false);
  };

  const openRecipeModal = (menu?: MenuItem) => {
    setEditingMenu(menu || null);
    setRecipeModalOpen(true);
  };

  const selectedPurchaseIng = data.ingredients.find((i) => i.id === purchaseIngId);
  const purchaseUnitCostPreview =
    Number(purchaseQty) > 0 && Number(purchaseTotalCost) >= 0
      ? Number(purchaseTotalCost) / Number(purchaseQty)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2F1D12]">
            วัตถุดิบและสูตรอาหาร
          </h1>
          <p className="mt-0.5 text-sm text-[#6D5748]">
            สต็อกคงเหลือ {data.ingredients.length} รายการ · เหลือน้อย {lowStock.length} รายการ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openPurchaseModal()}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>บันทึกซื้อวัตถุดิบ</span>
          </button>
          <button
            type="button"
            onClick={() =>
              subTab === 'recipes' ? openRecipeModal() : openIngredientModal()
            }
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#C5E0C9] bg-[#EDF6EE] hover:bg-[#E1F1E3] text-[#25623D] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{subTab === 'recipes' ? 'เพิ่มเมนูใหม่' : 'เพิ่มวัตถุดิบใหม่'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenTrash}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-[#2F1D12] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#2F7A4D]" />
            <span>กู้คืนที่ลบ ({(data.deletedItems || []).length})</span>
          </button>
        </div>
      </div>

      {/* Low-stock Alert */}
      {lowStock.length > 0 && (
        <div className="rounded-3xl bg-[#FFF2EC] border border-[#F5C2AC] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B84A24] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-[#8B3517]">
                วัตถุดิบใกล้หมด / ต่ำกว่าเกณฑ์ ({lowStock.length} รายการ)
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {lowStock.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openPurchaseModal(item.id)}
                    className="min-h-[40px] px-3 py-1.5 rounded-2xl bg-white border border-[#F5C2AC] text-sm text-[#8B3517] hover:bg-[#FFE6DA] font-medium flex items-center gap-2 transition-colors"
                  >
                    <span>
                      {item.name}: เหลือ{' '}
                      <strong className="font-num tabular-nums">
                        {formatQty(item.stockQty)}
                      </strong>{' '}
                      {item.unit}
                    </span>
                    <span className="text-xs font-bold text-[#2F7A4D] underline">
                      + ซื้อเติม
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E8DEC8] rounded-2xl self-start overflow-x-auto max-w-full">
          {(
            [
              { id: 'stock', label: 'สต็อกวัตถุดิบ', icon: Package },
              { id: 'recipes', label: 'สูตรอาหารและเมนู', icon: BookOpen },
              { id: 'history', label: 'ประวัติซื้อเข้า', icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  subTab === t.id
                    ? 'bg-[#2F7A4D] text-white'
                    : 'text-[#6D5748] hover:text-[#2F1D12]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-5 h-5 text-[#6D5748] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subTab === 'recipes'
                ? 'ค้นหาชื่อเมนู...'
                : 'ค้นหาชื่อวัตถุดิบ เช่น หมู ไก่ ข้าว...'
            }
            className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl bg-white border border-[#E8DEC8] text-sm text-[#2F1D12] placeholder:text-[#6D5748] focus:outline-none focus:border-[#2F7A4D]"
          />
        </div>
      </div>

      {/* Subtab 1: Stock */}
      {subTab === 'stock' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredIngredients.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-3xl bg-white border border-[#E8DEC8] p-8 text-center text-[#6D5748]">
              ไม่พบวัตถุดิบที่ค้นหา
            </div>
          ) : (
            filteredIngredients.map((ing) => {
              const isLow = ing.stockQty <= ing.minThreshold;
              const stockValue = ing.stockQty * ing.costPerUnit;

              return (
                <div
                  key={ing.id}
                  className={`rounded-3xl bg-white border p-5 flex flex-col justify-between ${
                    isLow ? 'border-[#F3C88B] bg-[#FFFDF8]' : 'border-[#E8DEC8]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#6D5748]">{ing.category}</p>
                        <h3 className="mt-0.5 font-display font-bold text-lg text-[#2F1D12]">
                          {ing.name}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          isLow ? 'text-[#D96B27]' : 'text-[#2F7A4D]'
                        }`}
                      >
                        {isLow ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isLow ? 'เหลือน้อย' : 'ปกติ'}</span>
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-[#E8DEC8]">
                      <div>
                        <p className="text-xs text-[#6D5748]">คงเหลือตอนนี้</p>
                        <p
                          className={`mt-0.5 font-num text-xl font-bold tabular-nums ${
                            isLow ? 'text-[#D96B27]' : 'text-[#2F1D12]'
                          }`}
                        >
                          {formatQty(ing.stockQty)}{' '}
                          <span className="text-sm font-normal text-[#6D5748]">
                            {ing.unit}
                          </span>
                        </p>
                        <p className="text-xs text-[#6D5748] tabular-nums">
                          แจ้งเตือนเมื่อ ≤ {formatQty(ing.minThreshold)} {ing.unit}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#6D5748]">ต้นทุนต่อ {ing.unit}</p>
                        <p className="mt-0.5 font-num text-xl font-bold text-[#2F7A4D] tabular-nums">
                          {formatBaht(ing.costPerUnit)}
                        </p>
                        <p className="text-xs text-[#6D5748] tabular-nums">
                          มูลค่าคงคลัง {formatBaht(stockValue)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E8DEC8] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openPurchaseModal(ing.id)}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-2xl bg-[#EDF6EE] hover:bg-[#E1F1E3] text-[#25623D] text-sm font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>ซื้อเติม</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openIngredientModal(ing)}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-2xl border border-[#E8DEC8] bg-white hover:bg-[#FAF4E6] text-[#2F1D12] text-sm font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>แก้ไข</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIngredient(ing)}
                      disabled={isSaving}
                      className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors shrink-0"
                      aria-label={`ลบวัตถุดิบ ${ing.name}`}
                      title="ลบวัตถุดิบนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Subtab 2: Recipes & Per-Plate Profit */}
      {subTab === 'recipes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMenus.length === 0 ? (
            <div className="lg:col-span-2 rounded-3xl bg-white border border-[#E8DEC8] p-8 text-center text-[#6D5748]">
              ไม่พบเมนูอาหารที่ค้นหา
            </div>
          ) : (
            filteredMenus.map((menu) => {
              const costPerPlate = getMenuCostPerServing(
                menu.id,
                data.recipes,
                data.ingredients
              );
              const profitPerPlate = menu.price - costPerPlate;
              const marginPct =
                menu.price > 0 ? Math.round((profitPerPlate / menu.price) * 100) : 0;
              const menuRecipes = data.recipes.filter((r) => r.menuId === menu.id);
              const theme = getMenuTheme(menu.colorTheme);

              return (
                <div
                  key={menu.id}
                  className={`rounded-3xl bg-white border p-5 flex flex-col justify-between ${theme.cardBorder}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${theme.swatch}`} />
                        <div>
                          <h3 className="font-display font-bold text-lg text-[#2F1D12]">
                            {menu.name}
                          </h3>
                          <p className="text-xs text-[#6D5748] mt-0.5">
                            {menu.active ? 'เปิดขายหน้าร้าน' : 'ซ่อนจากหน้าขาย'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openRecipeModal(menu)}
                          className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E8DEC8] hover:bg-[#FAF4E6] text-sm font-semibold text-[#2F1D12] flex items-center gap-1.5"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>แก้ไขสูตร/ราคา</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMenu(menu)}
                          disabled={isSaving}
                          className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                          aria-label={`ลบเมนู ${menu.name}`}
                          title="ลบเมนูนี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className={`mt-4 grid grid-cols-3 gap-3 rounded-2xl border p-3.5 ${theme.cardBg} ${theme.cardBorder}`}>
                      <div>
                        <p className="text-xs text-[#6D5748]">ราคาขาย</p>
                        <p className="font-num text-lg font-bold text-[#2F1D12] tabular-nums">
                          {formatBaht(menu.price)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#6D5748]">ต้นทุนต่อจาน</p>
                        <p className="font-num text-lg font-bold text-[#2F1D12] tabular-nums">
                          {formatBaht(costPerPlate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#6D5748]">กำไรต่อจาน</p>
                        <p
                          className={`font-num text-lg font-bold tabular-nums ${
                            profitPerPlate >= 0 ? 'text-[#2F7A4D]' : 'text-red-700'
                          }`}
                        >
                          {formatBaht(profitPerPlate)} ({marginPct}%)
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <p className="text-xs font-semibold text-[#6D5748] mb-2">
                        วัตถุดิบที่ใช้ต่อ 1 จาน
                      </p>
                      {menuRecipes.length === 0 ? (
                        <p className="text-sm text-[#6D5748]">ยังไม่ได้กำหนดสูตรวัตถุดิบ</p>
                      ) : (
                        <div className="divide-y divide-[#E8DEC8] border-t border-[#E8DEC8]">
                          {menuRecipes.map((r) => {
                            const ing = data.ingredients.find(
                              (i) => i.id === r.ingredientId
                            );
                            if (!ing) return null;
                            const lineCost = r.quantityPerServing * ing.costPerUnit;
                            return (
                              <div
                                key={`${r.menuId}-${r.ingredientId}`}
                                className="py-2 flex items-center justify-between text-sm"
                              >
                                <span className="text-[#2F1D12]">{ing.name}</span>
                                <span className="font-num text-[#6D5748] tabular-nums">
                                  {formatQty(r.quantityPerServing)} {ing.unit} ·{' '}
                                  {formatBaht(lineCost)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Subtab 3: Stock Purchase History */}
      {subTab === 'history' && (
        <section className="rounded-3xl bg-white border border-[#E8DEC8] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8DEC8] flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#2F1D12]">
              ประวัติการซื้อวัตถุดิบเข้าร้าน
            </h2>
            <span className="text-sm text-[#6D5748] tabular-nums">
              {filteredPurchases.length} รายการ
            </span>
          </div>

          {filteredPurchases.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6D5748]">
              ยังไม่มีประวัติการซื้อวัตถุดิบ
            </div>
          ) : (
            <div className="divide-y divide-[#E8DEC8]">
              {filteredPurchases.map((p) => (
                <div
                  key={p.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-base text-[#2F1D12]">
                      {p.ingredientName} · เพิ่ม{' '}
                      <span className="font-num text-[#2F7A4D] tabular-nums">
                        +{formatQty(p.qtyAdded)} {p.unit}
                      </span>
                    </p>
                    <p className="text-xs text-[#6D5748] mt-0.5">
                      {formatThaiDateTime(p.createdAt)}
                      {p.supplierNote ? ` · ${p.supplierNote}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <p className="font-num font-bold text-base text-[#2F1D12] tabular-nums">
                        {formatBaht(p.totalCost)}
                      </p>
                      <p className="text-xs text-[#6D5748] tabular-nums">
                        เฉลี่ย {formatBaht(p.unitCost)} / {p.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteStockPurchase(p)}
                      disabled={isSaving}
                      className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors"
                      aria-label={`ลบรายการซื้อ ${p.ingredientName}`}
                      title="ลบรายการนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Modal: Record Stock Purchase */}
      {purchaseOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handlePurchaseSubmit}
            className="w-full sm:max-w-md bg-white border border-[#E8DEC8] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#2F1D12]">
                บันทึกซื้อวัตถุดิบเข้าร้าน
              </h3>
              <button
                type="button"
                onClick={() => setPurchaseOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6D5748]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                เลือกวัตถุดิบ
              </label>
              <select
                value={purchaseIngId}
                onChange={(e) => setPurchaseIngId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-base text-[#2F1D12]"
              >
                {data.ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} (คงเหลือ {formatQty(i.stockQty)} {i.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                  จำนวนที่ซื้อ ({selectedPurchaseIng?.unit || 'หน่วย'})
                </label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={purchaseQty}
                  onChange={(e) => setPurchaseQty(e.target.value)}
                  placeholder="เช่น 1000"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-base"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                  ราคารวมที่จ่าย (บาท)
                </label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={purchaseTotalCost}
                  onChange={(e) => setPurchaseTotalCost(e.target.value)}
                  placeholder="เช่น 190"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-base"
                />
              </div>
            </div>

            {purchaseUnitCostPreview > 0 && selectedPurchaseIng && (
              <p className="text-xs font-medium text-[#25623D] bg-[#EDF6EE] rounded-2xl px-3.5 py-2 tabular-nums">
                ต้นทุนรอบนี้: {formatBaht(purchaseUnitCostPreview)} / {selectedPurchaseIng.unit}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                  วันที่ซื้อวัตถุดิบ
                </label>
                <input
                  type="date"
                  max={getBangkokDateString()}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#2F1D12] mb-1.5">
                  หมายเหตุ / ร้านที่ซื้อ
                </label>
                <input
                  type="text"
                  value={purchaseNote}
                  onChange={(e) => setPurchaseNote(e.target.value)}
                  placeholder="เช่น ตลาดเช้า, แม็คโคร"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={purchaseLogExpense}
                onChange={(e) => setPurchaseLogExpense(e.target.checked)}
                className="w-5 h-5 accent-[#2F7A4D]"
              />
              <span className="text-sm font-medium text-[#2F1D12]">
                บันทึกลง “รายจ่าย (ค่าวัตถุดิบ)” โดยอัตโนมัติ
              </span>
            </label>

            {purchaseError && (
              <p className="text-sm font-medium text-red-700">{purchaseError}</p>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[52px] rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกซื้อวัตถุดิบ'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Ingredient */}
      {ingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleIngredientSubmit}
            className="w-full sm:max-w-md bg-white border border-[#E8DEC8] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#2F1D12]">
                {editingIng ? `แก้ไขวัตถุดิบ: ${editingIng.name}` : 'เพิ่มวัตถุดิบใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setIngModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6D5748]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">ชื่อวัตถุดิบ</label>
              <input
                type="text"
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                placeholder="เช่น หมูสามชั้น, สะโพกไก่, ไข่ไก่"
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1.5">หมวดหมู่</label>
                <select
                  value={ingCategory}
                  onChange={(e) => setIngCategory(e.target.value)}
                  className="w-full min-h-[48px] px-3 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6]"
                >
                  {INGREDIENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">หน่วยนับ</label>
                <input
                  type="text"
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value)}
                  placeholder="กรัม, ฟอง, ชิ้น"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1.5">สต็อกคงเหลือ</label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={ingStock}
                  onChange={(e) => setIngStock(e.target.value)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">เตือนเมื่อต่ำกว่า</label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={ingMin}
                  onChange={(e) => setIngMin(e.target.value)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">ต้นทุน/หน่วย</label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={ingCost}
                  onChange={(e) => setIngCost(e.target.value)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num"
                />
              </div>
            </div>

            {ingError && <p className="text-sm text-red-700 font-medium">{ingError}</p>}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[52px] rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลวัตถุดิบ'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Menu & Recipe */}
      <MenuRecipeModal
        open={recipeModalOpen}
        onClose={() => setRecipeModalOpen(false)}
        editingMenu={editingMenu}
        ingredients={data.ingredients}
        existingRecipes={data.recipes}
        isSaving={isSaving}
        onSave={onSaveMenuAndRecipe}
      />
    </div>
  );
};
