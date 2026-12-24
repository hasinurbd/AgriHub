/**
 * AgriHub Enterprise SaaS - Initial State & Domain Model
 */

export interface ProductItem {
  id: number;
  farmer_id?: number;
  farmerName: string;
  farmLocation: string;
  category: string;
  category_id?: number;
  title: string;
  batchNumber: string;
  harvestDate: string;
  expiryDate?: string;
  unitPrice: number;
  unitType: string;
  quantityAvailable: number;
  storageTempCelsius: number;
  isOrganic: boolean;
  status: 'active' | 'low_stock' | 'out_of_stock' | 'archived';
  imageUrl?: string;
}

export interface OrderLineItem {
  productId?: number;
  title: string;
  batchNumber: string;
  unitPrice: number;
  quantity: number;
  unitType: string;
  lineTotal: number;
}

export interface OrderItem {
  id: number;
  invoiceNumber?: string;
  orderNumber: string;
  buyerName: string;
  buyerEmail?: string;
  buyerPhone?: string;
  productTitle: string;
  batchNumber: string;
  unitPrice?: number;
  quantity: number;
  unitType: string;
  items?: OrderLineItem[];
  subtotal?: number;
  shippingFee?: number;
  discountAmount?: number;
  couponCode?: string;
  taxAmount?: number;
  totalAmount: number;
  paymentMethod?: 'bkash_nagad' | 'bank_escrow' | 'cod' | string;
  paymentStatus: 'paid' | 'escrow_held' | 'pending' | 'refunded';
  orderStatus: 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  deliveryAddress?: string;
  notes?: string;
  createdAt: string;
}

export interface LogisticsShipment {
  id: number;
  trackingCode: string;
  orderNumber: string;
  product: string;
  supplierName: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  currentTempCelsius: number;
  targetTempCelsius: number;
  originHub: string;
  destinationHub: string;
  status: 'assigned' | 'dispatched' | 'in_transit' | 'customs_inspection' | 'arrived' | 'delivered' | 'delayed';
  eta: string;
  checkpoints: { time: string; location: string; note: string }[];
}

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  skuCount: number;
  tempRange: string;
  iconName: string;
}

export interface UserItem {
  id: number;
  role: 'admin' | 'farmer' | 'supplier' | 'buyer';
  full_name: string;
  email: string;
  phone: string;
  business_name: string;
  tax_or_nid_no: string;
  address: string;
  is_verified: boolean;
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  action: string;
  actor: string;
  role: string;
  ip_address: string;
  target: string;
  created_at: string;
  details: Record<string, any>;
}

export interface WarehouseItem {
  id: number;
  code: string;
  name: string;
  region: string;
  address: string;
  capacityTons: number;
  occupiedTons: number;
  tempRangeCelsius: string;
  managerName: string;
  status: 'operational' | 'near_capacity' | 'maintenance';
}

import {
  SEED_AUDIT_LOGS,
  SEED_BUYERS,
  SEED_FARMERS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_SHIPMENTS,
  SEED_WAREHOUSES
} from './data/seedData';

export const INITIAL_WAREHOUSES: WarehouseItem[] = SEED_WAREHOUSES;
export const INITIAL_PRODUCTS: ProductItem[] = SEED_PRODUCTS;

const CATEGORY_BASE: CategoryItem[] = [
  {
    id: 1,
    name: 'Fruits & Berries',
    slug: 'fruits-berries',
    description: 'Guava, oranges, banana and papaya from named orchards, kept chilled to the buyer.',
    skuCount: 0,
    tempRange: '2.0°C – 6.0°C',
    iconName: 'Apple'
  },
  {
    id: 2,
    name: 'Grains & Cereals',
    slug: 'grains-cereals',
    description: 'Aromatic and parboiled rice, maize and lentils from dry, ventilated stores.',
    skuCount: 0,
    tempRange: '15.0°C – 20.0°C',
    iconName: 'Wheat'
  },
  {
    id: 3,
    name: 'Dairy & Cold Chain',
    slug: 'dairy-cold-chain',
    description: 'Milk, yogurt, paneer and ghee that never leave the cold chain.',
    skuCount: 0,
    tempRange: '2.0°C – 4.0°C',
    iconName: 'Milk'
  },
  {
    id: 4,
    name: 'Oils & Seeds',
    slug: 'oils-seeds',
    description: 'Mustard, sesame and sunflower, as seed or pressed oil.',
    skuCount: 0,
    tempRange: '18.0°C – 24.0°C',
    iconName: 'Droplet'
  },
  {
    id: 5,
    name: 'Vegetables',
    slug: 'vegetables',
    description: 'Winter tomatoes, potatoes, beans, cabbage and leafy greens.',
    skuCount: 0,
    tempRange: '4.0°C – 8.0°C',
    iconName: 'Carrot'
  }
];

export const INITIAL_CATEGORIES: CategoryItem[] = CATEGORY_BASE.map((c) => ({
  ...c,
  skuCount: SEED_PRODUCTS.filter((p) => p.category_id === c.id).length
}));

export const INITIAL_ORDERS: OrderItem[] = SEED_ORDERS;
export const INITIAL_LOGISTICS: LogisticsShipment[] = SEED_SHIPMENTS;

export const INITIAL_USERS: UserItem[] = [
  {
    id: 1,
    role: 'admin',
    full_name: 'System Administrator',
    email: 'admin@agrihub.local',
    phone: '+880 1700-000001',
    business_name: 'AgriHub Central Operations',
    tax_or_nid_no: 'GOV-TAX-90001',
    address: 'Tejgaon, Dhaka',
    is_verified: true,
    created_at: '2026-01-10 08:00:00'
  },
  {
    id: 3,
    role: 'supplier',
    full_name: 'Rafiqul Islam',
    email: 'supplier@agrihub.local',
    phone: '+880 1722-222222',
    business_name: 'AgroCold Logistics Fleet #7',
    tax_or_nid_no: 'LOG-REG-8812',
    address: 'Tongi, Gazipur',
    is_verified: true,
    created_at: '2026-02-01 14:15:00'
  },
  ...SEED_FARMERS,
  ...SEED_BUYERS
];

export const INITIAL_AUDIT_LOGS: AuditLogItem[] = SEED_AUDIT_LOGS;
