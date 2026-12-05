import { Ingredient, MenuItem, RecipeItem, ShopData } from '../types';

export function createStarterShopData(): ShopData {
  const now = new Date();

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
    updatedAt: now.toISOString(),
    menus,
    ingredients,
    recipes,
    orders: [],
    transactions: [],
    stockPurchases: [],
    deletedItems: [],
  };
}
