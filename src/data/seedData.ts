import { calculateOrderBreakdown, type DeliveryZone } from '../utils/pricing';
import type {
  AuditLogItem,
  ProductItem,
  OrderItem,
  LogisticsShipment,
  UserItem,
  WarehouseItem
} from '../mockData';

export const SEED_WAREHOUSES: WarehouseItem[] = [
  {
    id: 1,
    code: 'WH-DHK-01',
    name: 'Dhaka Central Cold Hub',
    region: 'Dhaka',
    address: 'Plot 8B, Tejgaon Industrial Corridor, Dhaka',
    capacityTons: 1200,
    occupiedTons: 840,
    tempRangeCelsius: '2°C - 6°C',
    managerName: 'Mahmudul Hasan',
    status: 'operational'
  },
  {
    id: 2,
    code: 'WH-RAJ-02',
    name: 'Rajshahi Orchard Depot',
    region: 'Rajshahi',
    address: 'Godagari Agro Industrial Zone, Rajshahi',
    capacityTons: 850,
    occupiedTons: 690,
    tempRangeCelsius: '3°C - 8°C',
    managerName: 'Tariqul Islam',
    status: 'near_capacity'
  },
  {
    id: 3,
    code: 'WH-BOG-03',
    name: 'Bogura Northern Vegetable Vault',
    region: 'Bogura',
    address: 'Sherpur Highway Agro Park, Bogura',
    capacityTons: 950,
    occupiedTons: 520,
    tempRangeCelsius: '2°C - 5°C',
    managerName: 'Kamrul Chowdhury',
    status: 'operational'
  },
  {
    id: 4,
    code: 'WH-CTG-04',
    name: 'Chattogram Port Reefer Terminal',
    region: 'Chattogram',
    address: 'Halishahar Export Logistics Park, Chattogram',
    capacityTons: 1500,
    occupiedTons: 910,
    tempRangeCelsius: '0°C - 4°C',
    managerName: 'Nusrat Jahan',
    status: 'operational'
  },
  {
    id: 5,
    code: 'WH-SYL-05',
    name: 'Sylhet Citrus & Dairy Hub',
    region: 'Sylhet',
    address: 'Sreemangal Agro Collection Center, Sylhet',
    capacityTons: 600,
    occupiedTons: 310,
    tempRangeCelsius: '4°C - 12°C',
    managerName: 'Farhan Ahmed',
    status: 'operational'
  }
];

const FARMER_NAMES = [
  ['Tariq Rahman', 'Green Valley Organic Agro Ltd.', 'Rajshahi'],
  ['Abdul Karim', 'Padma Orchard Growers', 'Chapainawabganj'],
  ['Sadia Afrin', 'Dinajpur Golden Grain Co-op', 'Dinajpur'],
  ['Mizanur Rahman', 'Bogura Fresh Harvest Trust', 'Bogura'],
  ['Shariful Islam', 'Rangpur Root Crop Farmers', 'Rangpur'],
  ['Nasrin Akter', 'Jashore Fresh Produce Growers', 'Jashore'],
  ['Jahangir Alam', 'Munshiganj Potato Guild', 'Munshiganj'],
  ['Rezaul Karim', 'Tangail Mustard & Oil Farm', 'Tangail'],
  ['Farhana Yasmin', 'Sylhet Citrus Collective', 'Sylhet'],
  ['Monirul Haque', 'Mymensingh Dairy & Agro', 'Mymensingh'],
  ['Humayun Kabir', 'Natore Fruit Growers', 'Natore'],
  ['Shamsul Huda', 'Cumilla Vegetable Cooperative', 'Cumilla'],
  ['Laila Begum', 'Sirajganj Milk & Ghee Producers', 'Sirajganj'],
  ['Anisur Rahman', 'Khulna Coastal Oilseed Farms', 'Khulna'],
  ['Habibur Rahman', 'Naogaon Aromatic Paddy Mill', 'Naogaon'],
  ['Salma Khatun', 'Pabna Fresh Dairy Collective', 'Pabna'],
  ['Ashraful Alam', 'Kushtia Grain & Pulse Hub', 'Kushtia'],
  ['Kamal Hossain', 'Gazipur Hydroponic Greens', 'Gazipur'],
  ['Taslima Begum', 'Barishal River Delta Farms', 'Barishal'],
  ['Mahfuzur Rahman', 'Thakurgaon Orchard & Maize', 'Thakurgaon']
];

const BUYER_NAMES = [
  ['David Chowdhury', 'FreshBasket Supermarkets Chain', 'Tejgaon, Dhaka'],
  ['Nabila Tabassum', 'Bengal Mart Wholesale', 'Gulshan, Dhaka'],
  ['Imran Hossain', 'Chattogram Fresh Grocers', 'Agrabad, Chattogram'],
  ['Sajjad Mahmud', 'Metro Kitchen Supply Co.', 'Dhanmondi, Dhaka'],
  ['Fariha Rahman', 'Sylhet Pantry Retailers', 'Zindabazar, Sylhet'],
  ['Tanvir Ahmed', 'Uttara Organic Grocers', 'Sector 7, Uttara, Dhaka'],
  ['Rashedul Islam', 'Khulna Port Distributors', 'Sonadanga, Khulna'],
  ['Mehedi Hasan', 'Delta Hotel & Catering Supply', 'Banani, Dhaka'],
  ['Nusrat Chowdhury', 'GreenLeaf Consumer Stores', 'Mirpur, Dhaka'],
  ['Asif Iqbal', 'Rajshahi City Provisioners', 'Shaheb Bazar, Rajshahi'],
  ['Sabina Yasmin', 'PureBite Retail Group', 'Bashundhara, Dhaka'],
  ['Arifuzzaman Khan', 'Narayanganj Wholesale Bazaar', 'Chashara, Narayanganj'],
  ['Tarek Aziz', 'Bogura Food Traders', 'Satmatha, Bogura'],
  ['Sumaiya Akter', 'Halal Fresh Supermarket', 'Motijheel, Dhaka'],
  ['Zahidul Islam', "Cox's Bazar Hospitality Supply", "Kolatoli, Cox's Bazar"],
  ['Rubaiya Islam', 'Savar Modern Mart', 'Savar, Dhaka'],
  ['Faisal Karim', 'Cumilla Metro Wholesale', 'Kandirpar, Cumilla'],
  ['Nadia Sultana', 'Mymensingh City Mart', 'Ganginarpar, Mymensingh'],
  ['Hasibul Hasan', 'Barishal Agro Distributors', 'Sadar Road, Barishal'],
  ['Shamim Reza', 'Gazipur Industrial Canteens', 'Tongi, Gazipur']
];

/* Sample records are dated relative to today, so the demo never looks stale. */
function stamp(daysAgo: number, time?: string): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return time ? `${day} ${time}` : day;
}

/* Today's orders came in a little while ago, whatever the hour is. */
function minutesAgo(n: number): string {
  const d = new Date(Date.now() - n * 60_000);
  const two = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const SEED_FARMERS: UserItem[] = FARMER_NAMES.map(([name, org, region], i) => ({
  // The first grower is the demo farmer account, so that portal opens on its own lots.
  id: i === 0 ? 2 : 200 + i + 1,
  role: 'farmer',
  full_name: name,
  email: i === 0 ? 'farmer@agrihub.local' : `farmer${i + 1}@agrihub.bd`,
  phone: i === 0 ? '+880 1711-111111' : `+880 1711-${String(100001 + i).slice(0, 6)}`,
  business_name: org,
  tax_or_nid_no: `FARM-BD-${4401 + i}`,
  address: `${region}, Bangladesh`,
  is_verified: i < 18,
  created_at: stamp(80 - i, '09:15:00')
}));

export const SEED_BUYERS: UserItem[] = BUYER_NAMES.map(([name, org, addr], i) => ({
  id: i === 0 ? 4 : 300 + i + 1,
  role: 'buyer',
  full_name: name,
  email: i === 0 ? 'buyer@agrihub.local' : `buyer${i + 1}@agrihub.bd`,
  phone: i === 0 ? '+880 1733-333333' : `+880 1812-${String(200001 + i).slice(0, 6)}`,
  business_name: org,
  tax_or_nid_no: `TRD-BD-${8101 + i}`,
  address: addr,
  is_verified: i < 19,
  created_at: stamp(78 - i, '11:30:00')
}));

interface ProductTemplate {
  title: string;
  category: string;
  categoryId: number;
  price: number;
  unit: string;
  temp: number;
  organic: boolean;
  /** Index into FARMER_NAMES: the grower's district matches the crop. */
  farmer: number;
  shelfDays: number;
}

const t = (title: string, categoryId: number, price: number, unit: string, temp: number, organic: boolean, farmer: number, shelfDays: number): ProductTemplate => ({
  title,
  category: ['Fruits & Berries', 'Grains & Cereals', 'Dairy & Cold Chain', 'Oils & Seeds', 'Vegetables'][categoryId - 1],
  categoryId, price, unit, temp, organic, farmer, shelfDays
});

const PRODUCT_TEMPLATES: ProductTemplate[] = [
  t('Rajshahi Thai Guava (Peyara)', 1, 90, 'kg', 8, true, 0, 21),
  t('Dinajpur Chinigura Aromatic Rice', 2, 165, 'kg', 18, true, 2, 270),
  t('Sirajganj Chilled Whole Milk', 3, 95, 'liter', 3.2, false, 12, 7),
  t('Tangail Cold-Pressed Mustard Oil', 4, 320, 'liter', 20, true, 7, 240),
  t('Bogura Red Tomatoes', 5, 85, 'kg', 11, true, 3, 14),
  t('Natore Shabri Bananas', 1, 70, 'kg', 14, true, 10, 12),
  t('Munshiganj Diamond Potatoes', 5, 45, 'kg', 4, false, 6, 120),
  t('Sylhet Kamala Oranges', 1, 190, 'kg', 6, true, 8, 40),
  t('Naogaon Miniket Parboiled Rice', 2, 78, 'kg', 20, false, 14, 270),
  t('Pabna Cow Ghee', 3, 1150, 'liter', 12, true, 15, 180),
  t('Bogura Green Chillies', 5, 140, 'kg', 8, false, 3, 18),
  t('Khulna Sun-Dried Sesame (Til)', 4, 225, 'kg', 19, true, 13, 240),
  t('Natore Ripe Papaya', 1, 60, 'kg', 10, true, 10, 14),
  t('Thakurgaon Dried Maize Grain', 2, 42, 'kg', 16, false, 19, 240),
  t('Gazipur Hydroponic Baby Spinach', 5, 175, 'kg', 2.5, true, 17, 10),
  t('Pabna Fresh Paneer', 3, 540, 'kg', 3, false, 15, 14),
  t('Tangail Black Mustard Seeds', 4, 165, 'kg', 21, true, 7, 300),
  t('Barishal Green Coconuts (Daab)', 1, 1200, 'crate', 12, false, 18, 28),
  t('Dinajpur Kataribhog Rice', 2, 155, 'kg', 18, true, 2, 270),
  t('Jashore Flat Beans (Shim)', 5, 72, 'kg', 7, true, 5, 14),
  t('Chapainawabganj Malta Oranges', 1, 160, 'kg', 6, true, 1, 45),
  t('Kushtia Red Lentils (Moshur Dal)', 2, 148, 'kg', 19, false, 16, 300),
  t('Cumilla Green Cabbage', 5, 52, 'kg', 4, false, 11, 45),
  t('Mymensingh Sour Yogurt (Tok Doi)', 3, 180, 'liter', 3.8, true, 9, 14),
  t('Khulna Refined Sunflower Oil', 4, 285, 'liter', 20, false, 13, 270)
];

/* [product index, buyer index, quantity, status, payment method, coupon, days ago] */
const ORDER_PLAN: Array<[number, number, number, OrderItem['orderStatus'], string, string, number]> = [
  [4, 0, 650, 'shipped', 'bank_escrow', '', 1],
  [1, 7, 2500, 'processing', 'bank_escrow', 'AGRI10', 2],
  [2, 3, 150, 'delivered', 'bkash_nagad', '', 4],
  [14, 5, 300, 'placed', 'cod', 'FRESH500', 0],
  [0, 0, 420, 'delivered', 'bkash_nagad', '', 9],
  [6, 11, 1800, 'shipped', 'bank_escrow', '', 2],
  [7, 4, 260, 'confirmed', 'bkash_nagad', 'FREESHIP', 1],
  [22, 9, 900, 'delivered', 'cod', '', 12],
  [9, 7, 40, 'confirmed', 'bank_escrow', '', 1],
  [10, 2, 220, 'cancelled', 'cod', '', 6],
  [0, 6, 380, 'placed', 'bkash_nagad', '', 0],
  [21, 12, 700, 'delivered', 'bank_escrow', 'AGRI10', 15]
];

export const SEED_PRODUCTS: ProductItem[] = Array.from({ length: 50 }, (_, idx) => {
  const tpl = PRODUCT_TEMPLATES[idx % PRODUCT_TEMPLATES.length];
  const farmer = SEED_FARMERS[tpl.farmer];
  const secondLot = idx >= 25;
  const qty = secondLot ? 900 + (idx % 12) * 350 : 1400 + (idx % 10) * 480;
  const status: ProductItem['status'] =
    idx === 49 ? 'out_of_stock' : idx > 0 && idx % 17 === 0 ? 'low_stock' : 'active';
  // Nothing is sold before it is picked, so a lot is at least as old as its first order.
  const firstOrder = Math.max(0, ...ORDER_PLAN.filter(([p]) => p === idx).map((o) => o[6]));
  const harvestedDaysAgo = Math.max(firstOrder, tpl.shelfDays <= 21 ? 1 + (idx % 3) : 4 + (idx % 16));

  return {
    id: 1001 + idx,
    farmer_id: farmer.id,
    farmerName: `${farmer.full_name} (${farmer.business_name})`,
    farmLocation: farmer.address,
    category: tpl.category,
    category_id: tpl.categoryId,
    title: secondLot ? `${tpl.title} — Lot 2` : tpl.title,
    batchNumber: `BATCH-2026-${tpl.category.slice(0, 3).toUpperCase()}-${101 + idx}`,
    harvestDate: stamp(harvestedDaysAgo),
    expiryDate: stamp(harvestedDaysAgo - tpl.shelfDays),
    unitPrice: tpl.price + (secondLot ? Math.max(2, Math.round(tpl.price * 0.04)) : 0),
    unitType: tpl.unit,
    quantityAvailable: status === 'out_of_stock' ? 0 : status === 'low_stock' ? 180 : qty,
    storageTempCelsius: tpl.temp,
    isOrganic: tpl.organic,
    status
  };
});

export const SEED_ORDERS: OrderItem[] = ORDER_PLAN.map(([p, b, quantity, orderStatus, paymentMethod, coupon, daysAgo], idx) => {
  const product = SEED_PRODUCTS[p];
  const buyer = SEED_BUYERS[b];
  const zone: DeliveryZone = /dhaka/i.test(buyer.address) ? 'dhaka' : 'regional';
  const line = {
    productId: product.id,
    title: product.title,
    batchNumber: product.batchNumber,
    unitPrice: product.unitPrice,
    unitType: product.unitType,
    quantity
  };
  const priced = calculateOrderBreakdown({ items: [line], couponCode: coupon, deliveryZone: zone });
  const paymentStatus: OrderItem['paymentStatus'] =
    orderStatus === 'delivered' ? 'paid'
      : orderStatus === 'cancelled' ? (paymentMethod === 'cod' ? 'pending' : 'refunded')
      : paymentMethod === 'cod' ? 'pending'
      : orderStatus === 'placed' ? 'pending'
      : 'escrow_held';
  return {
    id: 501 + idx,
    invoiceNumber: `INV-2026-${String(501 + idx).padStart(4, '0')}`,
    orderNumber: `AGRI-ORD-2026-${String(81 + idx).padStart(3, '0')}`,
    buyerName: buyer.business_name,
    buyerEmail: buyer.email,
    buyerPhone: buyer.phone,
    productTitle: product.title,
    batchNumber: product.batchNumber,
    unitPrice: product.unitPrice,
    quantity,
    unitType: product.unitType,
    items: [{ ...line, lineTotal: priced.items[0].lineTotal }],
    subtotal: priced.subtotal,
    shippingFee: priced.shipping,
    discountAmount: priced.discount,
    couponCode: priced.couponApplied ? priced.couponCode : undefined,
    taxAmount: priced.tax,
    totalAmount: priced.grandTotal,
    paymentMethod,
    paymentStatus,
    orderStatus,
    deliveryAddress: `${buyer.business_name}, ${buyer.address}`,
    notes: `Keep at ${product.storageTempCelsius}°C in transit`,
    createdAt: daysAgo ? stamp(daysAgo, `${String(8 + (idx % 9)).padStart(2, '0')}:${String((idx * 13) % 60).padStart(2, '0')}`) : minutesAgo(20 + idx * 7)
  };
});

const CARRIER = { name: 'AgroCold Logistics Fleet #7', driver: 'Rafiqul Islam', phone: '+880 1722-222222' };
const hub = (i: number) => `${SEED_WAREHOUSES[i].name}`;

/** Sample shipments, one per order that has left the farm or is about to. */
export const SEED_SHIPMENTS: LogisticsShipment[] = [
  {
    id: 901,
    trackingCode: 'TRK-COLD-2026-8812',
    orderNumber: SEED_ORDERS[0].orderNumber,
    product: `${SEED_ORDERS[0].productTitle} (650 kg)`,
    supplierName: CARRIER.name,
    vehicleNumber: 'REEFER-BD-4402',
    driverName: CARRIER.driver,
    driverPhone: CARRIER.phone,
    currentTempCelsius: 10.8,
    targetTempCelsius: 11,
    originHub: hub(2),
    destinationHub: hub(0),
    status: 'in_transit',
    eta: 'Today, 18:30',
    checkpoints: [
      { time: '06:10', location: 'Farm gate, Bogura', note: 'Graded and loaded into the pre-cooled truck' },
      { time: '08:00', location: 'Bogura Northern Vegetable Vault', note: 'Seal SL-9941 checked, 10.6°C recorded' },
      { time: '11:45', location: 'Jamuna Bridge checkpoint', note: 'On schedule, steady at 10.8°C' }
    ]
  },
  {
    id: 902,
    trackingCode: 'TRK-DRY-2026-7731',
    orderNumber: SEED_ORDERS[1].orderNumber,
    product: `${SEED_ORDERS[1].productTitle} (2,500 kg)`,
    supplierName: 'National Freight Logistics',
    vehicleNumber: 'TRUCK-BD-8910',
    driverName: 'Abdul Karim',
    driverPhone: '+880 1819-204899',
    currentTempCelsius: 19.1,
    targetTempCelsius: 20,
    originHub: hub(2),
    destinationHub: hub(0),
    status: 'assigned',
    eta: 'Tomorrow, 10:00',
    checkpoints: [{ time: '09:00', location: 'Dinajpur mill', note: 'Sacks palletised and wrapped' }]
  },
  {
    id: 903,
    trackingCode: 'TRK-COLD-2026-8813',
    orderNumber: SEED_ORDERS[5].orderNumber,
    product: `${SEED_ORDERS[5].productTitle} (1,800 kg)`,
    supplierName: CARRIER.name,
    vehicleNumber: 'REEFER-BD-4405',
    driverName: 'Sohag Mia',
    driverPhone: '+880 1712-394852',
    currentTempCelsius: 7.9,
    targetTempCelsius: 4,
    originHub: 'Munshiganj Collection Point',
    destinationHub: hub(0),
    status: 'delayed',
    eta: 'Today, 21:00',
    checkpoints: [
      { time: '07:20', location: 'Munshiganj Collection Point', note: 'Loaded at 4.2°C' },
      { time: '10:05', location: 'Postogola Bridge', note: 'Held in traffic, reading up to 7.9°C' }
    ]
  },
  {
    id: 904,
    trackingCode: 'TRK-COLD-2026-8806',
    orderNumber: SEED_ORDERS[2].orderNumber,
    product: `${SEED_ORDERS[2].productTitle} (150 liter)`,
    supplierName: CARRIER.name,
    vehicleNumber: 'REEFER-BD-4402',
    driverName: CARRIER.driver,
    driverPhone: CARRIER.phone,
    currentTempCelsius: 3.1,
    targetTempCelsius: 3.2,
    originHub: hub(2),
    destinationHub: hub(0),
    status: 'delivered',
    eta: 'Delivered',
    checkpoints: [
      { time: '02:30', location: 'Sirajganj chilling centre', note: 'Loaded at 3.0°C' },
      { time: '06:40', location: 'Dhanmondi, Dhaka', note: 'Signed for by the kitchen, 3.1°C' }
    ]
  }
];

export const SEED_AUDIT_LOGS: AuditLogItem[] = [
  { id: 1, action: 'BATCH_REGISTERED', actor: 'Mizanur Rahman', role: 'farmer', ip_address: '—', target: SEED_PRODUCTS[4].batchNumber, created_at: stamp(2, '14:22:10'), details: { title: SEED_PRODUCTS[4].title, quantity: `${SEED_PRODUCTS[4].quantityAvailable + 650} kg`, temp: '11°C' } },
  { id: 2, action: 'ORDER_PAYMENT_SECURED', actor: 'David Chowdhury', role: 'buyer', ip_address: '—', target: SEED_ORDERS[0].orderNumber, created_at: stamp(1, '08:05:45'), details: { order_number: SEED_ORDERS[0].orderNumber, amount: `BDT ${SEED_ORDERS[0].totalAmount.toLocaleString('en-US')}`, status: 'held' } },
  { id: 3, action: 'STOCK_UPDATED', actor: 'Warehouse dispatch', role: 'system', ip_address: '—', target: SEED_PRODUCTS[4].batchNumber, created_at: stamp(1, '08:05:46'), details: { deducted: '650 kg', remaining: `${SEED_PRODUCTS[4].quantityAvailable} kg` } },
  { id: 4, action: 'REEFER_DISPATCHED', actor: CARRIER.driver, role: 'supplier', ip_address: '—', target: 'TRK-COLD-2026-8812', created_at: stamp(0, '06:10:00'), details: { truck: 'REEFER-BD-4402', temp: '10.6°C' } },
  { id: 5, action: 'TEMP_CHECK_RECORDED', actor: 'Cold-chain monitor', role: 'system', ip_address: '—', target: 'TRK-COLD-2026-8812', created_at: stamp(0, '11:45:00'), details: { recorded_temp: '10.8°C', target: '11°C', status: 'In range' } }
];
