import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Ingredient, MenuColorTheme, MenuItem, RecipeItem } from '../types';
import { formatBaht } from '../utils/shopCalculations';
import { MENU_COLOR_THEMES } from './HorhomLogo';

interface MenuRecipeModalProps {
  open: boolean;
  onClose: () => void;
  editingMenu: MenuItem | null;
  ingredients: Ingredient[];
  existingRecipes: RecipeItem[];
  isSaving: boolean;
  onSave: (
    menu: MenuItem,
    recipeLines: RecipeItem[],
    isNew: boolean
  ) => Promise<void>;
}

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถประมวลผลรูปภาพได้'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปภาพไม่สำเร็จ'));
    reader.readAsDataURL(file);
  });
}

export const MenuRecipeModal: React.FC<MenuRecipeModalProps> = ({
  open,
  onClose,
  editingMenu,
  ingredients,
  existingRecipes,
  isSaving,
  onSave,
}) => {
  const [menuName, setMenuName] = useState('');
  const [menuPrice, setMenuPrice] = useState('55');
  const [menuActive, setMenuActive] = useState(true);
  const [colorTheme, setColorTheme] = useState<MenuColorTheme>('butter');
  const [imagePath, setImagePath] = useState<string | undefined>(undefined);
  const [draftRecipes, setDraftRecipes] = useState<
    Array<{ ingredientId: string; qty: string }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingMenu) {
      setMenuName(editingMenu.name);
      setMenuPrice(String(editingMenu.price));
      setMenuActive(editingMenu.active);
      setColorTheme(editingMenu.colorTheme || 'mint');
      setImagePath(editingMenu.imagePath);
      const lines = existingRecipes
        .filter((r) => r.menuId === editingMenu.id)
        .map((r) => ({
          ingredientId: r.ingredientId,
          qty: String(r.quantityPerServing),
        }));
      setDraftRecipes(lines);
    } else {
      setMenuName('');
      setMenuPrice('55');
      setMenuActive(true);
      setColorTheme('butter');
      setImagePath(undefined);
      setDraftRecipes(
        ingredients[0] ? [{ ingredientId: ingredients[0].id, qty: '100' }] : []
      );
    }
    setError(null);
  }, [open, editingMenu, existingRecipes, ingredients]);

  const draftMenuCost = useMemo(() => {
    const ingMap = new Map(ingredients.map((i) => [i.id, i]));
    return draftRecipes.reduce((sum, line) => {
      const ing = ingMap.get(line.ingredientId);
      const q = Number(line.qty);
      if (!ing || !Number.isFinite(q) || q <= 0) return sum;
      return sum + ing.costPerUnit * q;
    }, 0);
  }, [draftRecipes, ingredients]);

  if (!open) return null;

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file);
      setImagePath(dataUrl);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(menuPrice);
    if (!menuName.trim()) {
      setError('กรุณากรอกชื่อเมนูอาหาร');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError('กรุณากรอกราคาขายให้มากกว่า 0');
      return;
    }

    const menuId = editingMenu ? editingMenu.id : `menu-${Date.now()}`;
    const menuItem: MenuItem = {
      id: menuId,
      name: menuName.trim(),
      price,
      imagePath,
      colorTheme,
      active: menuActive,
    };

    const mergedMap = new Map<string, number>();
    for (const line of draftRecipes) {
      const q = Number(line.qty);
      if (line.ingredientId && Number.isFinite(q) && q > 0) {
        mergedMap.set(line.ingredientId, (mergedMap.get(line.ingredientId) || 0) + q);
      }
    }

    const recipeLines: RecipeItem[] = Array.from(mergedMap.entries()).map(
      ([ingredientId, quantityPerServing]) => ({
        menuId,
        ingredientId,
        quantityPerServing,
      })
    );

    setError(null);
    await onSave(menuItem, recipeLines, !editingMenu);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white border border-[#E8DEC8] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#2F1D12]">
            {editingMenu ? `แก้ไขเมนู: ${editingMenu.name}` : 'เพิ่มเมนูอาหารใหม่'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6D5748] hover:bg-[#FAF4E6]"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold mb-1.5">ชื่อเมนูอาหาร</label>
            <input
              type="text"
              value={menuName}
              onChange={(e) => setMenuName(e.target.value)}
              placeholder="เช่น ข้าวไข่ข้นกุ้ง, ข้าวหมูกระเทียม"
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">ราคาขาย (บาท)</label>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={menuPrice}
              onChange={(e) => setMenuPrice(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[#E8DEC8] bg-[#FAF4E6] font-num focus:outline-none focus:border-[#2F7A4D]"
            />
          </div>
        </div>

        {/* Color Theme Picker */}
        <div>
          <label className="block text-sm font-semibold mb-2">สีธีมการ์ดเมนู</label>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(MENU_COLOR_THEMES) as MenuColorTheme[]).map((key) => {
              const t = MENU_COLOR_THEMES[key];
              const selected = colorTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColorTheme(key)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                    selected
                      ? 'border-[#2F1D12] bg-[#FAF4E6] text-[#2F1D12] ring-1 ring-[#2F1D12]'
                      : 'border-[#E8DEC8] bg-white text-[#6D5748]'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full ${t.swatch}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Photo Upload */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF4E6] border border-[#E8DEC8] p-3">
          <div className="flex items-center gap-3 min-w-0">
            {imagePath ? (
              <img
                src={imagePath}
                alt="ตัวอย่างรูปเมนู"
                className="w-14 h-11 rounded-xl object-cover shrink-0 border border-[#E8DEC8]"
              />
            ) : (
              <div className="w-14 h-11 rounded-xl bg-white border border-[#E8DEC8] flex items-center justify-center text-[#6D5748] shrink-0">
                <ImagePlus className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2F1D12]">รูปอาหาร (ไม่บังคับ)</p>
              <p className="text-xs text-[#6D5748] truncate">
                {imagePath ? 'อัปโหลดรูปแล้ว' : 'เลือกจากเครื่อง หรือใช้การ์ดสีน่ารักแทนได้'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {imagePath && (
              <button
                type="button"
                onClick={() => setImagePath(undefined)}
                className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                ลบรูป
              </button>
            )}
            <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E8DEC8] hover:bg-[#F3EAD6] text-xs font-semibold text-[#2F1D12] cursor-pointer flex items-center">
              <span>เลือกรูป</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={menuActive}
            onChange={(e) => setMenuActive(e.target.checked)}
            className="w-5 h-5 accent-[#2F7A4D]"
          />
          <span className="text-sm font-medium text-[#2F1D12]">เปิดขายในหน้ารับออเดอร์</span>
        </label>

        {/* Recipe Lines */}
        <div className="pt-2 border-t border-[#E8DEC8] space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#2F1D12]">สูตรวัตถุดิบต่อ 1 จาน</p>
            <button
              type="button"
              onClick={() => {
                if (ingredients[0]) {
                  setDraftRecipes((prev) => [
                    ...prev,
                    { ingredientId: ingredients[0].id, qty: '1' },
                  ]);
                }
              }}
              className="min-h-[38px] px-3 py-1 rounded-xl bg-[#EDF6EE] text-[#2F7A4D] text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มส่วนผสม</span>
            </button>
          </div>

          {draftRecipes.map((line, idx) => {
            const ing = ingredients.find((i) => i.id === line.ingredientId);
            return (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={line.ingredientId}
                  onChange={(e) =>
                    setDraftRecipes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, ingredientId: e.target.value } : item
                      )
                    )
                  }
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[#E8DEC8] bg-[#FAF4E6] text-sm"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={line.qty}
                  onChange={(e) =>
                    setDraftRecipes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, qty: e.target.value } : item
                      )
                    )
                  }
                  className="w-24 min-h-[44px] px-3 py-2 rounded-xl border border-[#E8DEC8] bg-[#FAF4E6] font-num text-sm"
                  placeholder="ปริมาณ"
                />
                <span className="text-xs text-[#6D5748] w-10 shrink-0">
                  {ing?.unit || ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftRecipes((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="min-h-[44px] min-w-[40px] rounded-xl text-red-700 hover:bg-red-50 flex items-center justify-center"
                  aria-label="ลบส่วนผสม"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}

          <div className="rounded-2xl bg-[#FAF4E6] border border-[#E8DEC8] p-3.5 flex items-center justify-between text-sm">
            <div>
              <span className="text-[#6D5748]">ต้นทุน/จาน: </span>
              <strong className="font-num text-[#2F1D12] tabular-nums">
                {formatBaht(draftMenuCost)}
              </strong>
            </div>
            <div>
              <span className="text-[#6D5748]">กำไร/จาน: </span>
              <strong
                className={`font-num tabular-nums ${
                  Number(menuPrice) - draftMenuCost >= 0
                    ? 'text-[#2F7A4D]'
                    : 'text-red-700'
                }`}
              >
                {formatBaht((Number(menuPrice) || 0) - draftMenuCost)}
              </strong>
            </div>
          </div>
        </div>

        {error && <p className="text-sm text-red-700 font-medium">{error}</p>}

        <button
          type="submit"
          disabled={isSaving}
          className="w-full min-h-[52px] rounded-2xl bg-[#2F7A4D] hover:bg-[#25623D] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {isSaving && <Loader2 className="w-5 h-5 animate-spin" />}
          <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกเมนูและสูตรอาหาร'}</span>
        </button>
      </form>
    </div>
  );
};
