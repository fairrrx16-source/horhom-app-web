import { Ingredient, MenuItem, Order, RecipeItem, ShopData, StockPurchase, Transaction } from '../types';
import { getBangkokDateString } from './shopCalculations';

export function createStarterShopData(): ShopData {
  const now = new Date();
  const todayStr = getBangkokDateString(now);
  const mmdd = todayStr.replace(/-/g, '').slice(4);

  const sampleTime1 = new Date(now.getTime() - 45 * 60 * 1000).toISOString();
  const sampleTime2 = new Date(now.getTime() - 20 * 60 * 1000).toISOString();
  const samplePurchaseTime = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString();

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
      stockQty: 2760,
      minThreshold: 800,
      costPerUnit: 0.21,
    },
    {
      id: 'ing-chicken',
      name: 'สะโพกไก่',
      category: 'เนื้อสัตว์',
      unit: 'กรัม',
      stockQty: 2850,
      minThreshold: 800,
      costPerUnit: 0.11,
    },
    {
      id: 'ing-rice',
      name: 'ข้าวหอมมะลิ',
      category: 'ข้าวและแป้ง',
      unit: 'กรัม',
      stockQty: 9460,
      minThreshold: 2000,
      costPerUnit: 0.045,
    },
    {
      id: 'ing-veggie',
      name: 'แตงกวาและผักชี',
      category: 'ผัก',
      unit: 'กรัม',
      stockQty: 910,
      minThreshold: 250,
      costPerUnit: 0.07,
    },
    {
      id: 'ing-seasoning',
      name: 'น้ำปลาและเครื่องปรุง',
      category: 'เครื่องปรุง',
      unit: 'หน่วย',
      stockQty: 97,
      minThreshold: 20,
      costPerUnit: 3.5,
    },
  ];

  const recipes: RecipeItem[] = [
    // ข้าวหมูสามชั้นทอด (ต้นทุนประมาณ 38.90 บาท/จาน)
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-pork-belly', quantityPerServing: 120 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-rice', quantityPerServing: 180 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-veggie', quantityPerServing: 30 },
    { menuId: 'menu-moo-sam-chan', ingredientId: 'ing-seasoning', quantityPerServing: 1 },
    // ข้าวไก่ต้มน้ำปลา (ต้นทุนประมาณ 30.20 บาท/จาน)
    { menuId: 'menu-kai-tom', ingredientId: 'ing-chicken', quantityPerServing: 150 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-rice', quantityPerServing: 180 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-veggie', quantityPerServing: 30 },
    { menuId: 'menu-kai-tom', ingredientId: 'ing-seasoning', quantityPerServing: 1 },
  ];

  const mooCost = 120 * 0.21 + 180 * 0.045 + 30 * 0.07 + 1 * 3.5;
  const kaiCost = 150 * 0.11 + 180 * 0.045 + 30 * 0.07 + 1 * 3.5;

  const orders: Order[] = [
    {
      id: 'sample-ord-1',
      orderNumber: `${mmdd}-001`,
      createdAt: sampleTime1,
      items: [
        {
          menuId: 'menu-kai-tom',
          menuName: 'ข้าวไก่ต้มน้ำปลา',
          qty: 1,
          unitPrice: 55,
          unitCost: kaiCost,
          lineTotal: 55,
          lineCost: kaiCost,
        },
      ],
      totalAmount: 55,
      totalCost: kaiCost,
      profit: 55 - kaiCost,
      status: 'เสร็จแล้ว',
      deliverySlot: '11:00-12:00',
      customerName: 'พี่ต้น',
      customerPhone: '081-234-5678',
      customerAddress: 'หอ A ห้อง 108',
    },
    {
      id: 'sample-ord-2',
      orderNumber: `${mmdd}-002`,
      createdAt: sampleTime2,
      items: [
        {
          menuId: 'menu-moo-sam-chan',
          menuName: 'ข้าวหมูสามชั้นทอด',
          qty: 2,
          unitPrice: 65,
          unitCost: mooCost,
          lineTotal: 130,
          lineCost: mooCost * 2,
        },
      ],
      totalAmount: 130,
      totalCost: mooCost * 2,
      profit: 130 - mooCost * 2,
      status: 'กำลังทำ',
      deliverySlot: '11:00-12:00',
      customerName: 'น้องมิ้นท์',
      customerPhone: '089-876-5432',
      customerAddress: 'หอ B ห้อง 204',
      note: 'ขอน้ำจิ้มแยกถุง',
    },
  ];

  const stockPurchases: StockPurchase[] = [
    {
      id: 'sample-pur-1',
      createdAt: samplePurchaseTime,
      ingredientId: 'ing-pork-belly',
      ingredientName: 'หมูสามชั้น',
      qtyAdded: 1000,
      unit: 'กรัม',
      totalCost: 210,
      unitCost: 0.21,
      supplierNote: 'ตลาดเช้า (ตัวอย่าง)',
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'sample-tx-pur-1',
      date: todayStr,
      createdAt: samplePurchaseTime,
      type: 'รายจ่าย',
      category: 'ค่าวัตถุดิบ',
      description: 'ซื้อหมูสามชั้น 1000 กรัม (ตลาดเช้า)',
      amount: 210,
      relatedId: 'sample-pur-1',
    },
    {
      id: 'sample-tx-ord-1',
      date: todayStr,
      createdAt: sampleTime1,
      type: 'รายรับ',
      category: 'รายได้จากการขาย',
      description: `ออเดอร์ #${mmdd}-001 (พี่ต้น · รอบ 11:00 - 12:00 น.): ข้าวไก่ต้มน้ำปลา×1`,
      amount: 55,
      relatedId: 'sample-ord-1',
    },
    {
      id: 'sample-tx-ord-2',
      date: todayStr,
      createdAt: sampleTime2,
      type: 'รายรับ',
      category: 'รายได้จากการขาย',
      description: `ออเดอร์ #${mmdd}-002 (น้องมิ้นท์ · รอบ 11:00 - 12:00 น.): ข้าวหมูสามชั้นทอด×2`,
      amount: 130,
      relatedId: 'sample-ord-2',
    },
  ];

  return {
    updatedAt: now.toISOString(),
    menus,
    ingredients,
    recipes,
    orders,
    transactions,
    stockPurchases,
  };
}
