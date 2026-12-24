// Writes database/seed_demo_data.sql from src/data/seedData.ts, so the site and the
// database hold the same sample records.   npx tsx scripts/build-seed-sql.mjs
import { writeFileSync } from 'node:fs';
import {
  INITIAL_CATEGORIES,
  INITIAL_USERS,
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_LOGISTICS,
  INITIAL_WAREHOUSES,
  INITIAL_AUDIT_LOGS
} from '../src/mockData.ts';

// bcrypt of the published sample password, Password123!
const SAMPLE_HASH = '$2y$10$rKDNvsP//gHkaZ4PZ5jELeEfC/mK6lKEo6ivxraBxueJkumfnlEHm';

const raw = (sql) => ({ sql });
const lit = (v) => {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'object') return v.sql;
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
};

// Dates in the sample are relative to today; keep them relative in SQL.
const today = new Date();
today.setHours(0, 0, 0, 0);
const at = (text) => {
  const [day, time] = text.split(' ');
  const [y, m, d] = day.split('-').map(Number);
  const ago = Math.round((today - new Date(y, m - 1, d)) / 86400000);
  const date = ago === 0 ? 'CURDATE()' : `CURDATE() ${ago > 0 ? '-' : '+'} INTERVAL ${Math.abs(ago)} DAY`;
  return raw(time ? `TIMESTAMP(${date}, '${time.length === 5 ? `${time}:00` : time}')` : date);
};

const insert = (table, rows) => {
  const cols = Object.keys(rows[0]);
  const lines = rows.map((r) => `(${cols.map((c) => lit(r[c])).join(', ')})`);
  return `INSERT IGNORE INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES\n${lines.join(',\n')};\n`;
};

const userByBusiness = new Map(INITIAL_USERS.map((u) => [u.business_name, u]));
const userByName = new Map(INITIAL_USERS.map((u) => [u.full_name, u]));
const orderByNumber = new Map(INITIAL_ORDERS.map((o) => [o.orderNumber, o]));

// The second carrier in the sample has no account on the site; its trips belong to the sample carrier.
const carrierFor = (s) => (userByBusiness.get(s.supplierName) ?? INITIAL_USERS.find((u) => u.role === 'supplier')).id;

const shipmentDay = (s) => (s.status === 'delivered' ? 'CURDATE() - INTERVAL 1 DAY' : 'CURDATE()');
const checkpointReading = (note) => note.match(/(-?\d+(?:\.\d+)?)°C/)?.[1];

const parts = [
  `-- Generated from src/data/seedData.ts by scripts/build-seed-sql.mjs. Do not edit by hand.
-- Sample records only. Every sample account signs in with: Password123!
-- Do not load this file into a live system.

SET NAMES utf8mb4;
`,
  insert('categories', INITIAL_CATEGORIES.map((c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description }))),
  insert('users', [...INITIAL_USERS].sort((a, b) => a.id - b.id).map((u) => ({
    id: u.id,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    password_hash: SAMPLE_HASH,
    business_name: u.business_name,
    tax_or_nid_no: u.tax_or_nid_no,
    address: u.address,
    is_verified: u.is_verified,
    created_at: u.role === 'admin' || u.role === 'supplier' ? u.created_at : at(u.created_at)
  }))),
  insert('warehouses', INITIAL_WAREHOUSES.map((w) => ({
    id: w.id,
    code: w.code,
    name: w.name,
    region: w.region,
    address: w.address,
    capacity_tons: w.capacityTons,
    occupied_tons: w.occupiedTons,
    temp_range_celsius: w.tempRangeCelsius,
    manager_name: w.managerName,
    status: w.status
  }))),
  insert('products', INITIAL_PRODUCTS.map((p) => ({
    id: p.id,
    farmer_id: p.farmer_id,
    category_id: p.category_id,
    title: p.title,
    batch_number: p.batchNumber,
    harvest_date: at(p.harvestDate),
    expiry_date: at(p.expiryDate),
    unit_price: p.unitPrice,
    unit_type: p.unitType,
    quantity_available: p.quantityAvailable,
    storage_temp_celsius: p.storageTempCelsius,
    is_organic: p.isOrganic,
    status: p.status
  }))),
  insert('orders', INITIAL_ORDERS.map((o) => {
    const buyer = userByBusiness.get(o.buyerName);
    return {
      id: o.id,
      order_number: o.orderNumber,
      invoice_number: o.invoiceNumber,
      buyer_id: buyer.id,
      contact_name: buyer.full_name,
      contact_phone: o.buyerPhone,
      delivery_zone: /dhaka/i.test(buyer.address) ? 'dhaka' : 'regional',
      subtotal: o.subtotal,
      discount_amount: o.discountAmount,
      coupon_code: o.couponCode,
      shipping_fee: o.shippingFee,
      tax_amount: o.taxAmount,
      total_amount: o.totalAmount,
      payment_method: o.paymentMethod,
      payment_status: o.paymentStatus,
      order_status: o.orderStatus,
      delivery_address: o.deliveryAddress,
      notes: o.notes,
      created_at: at(o.createdAt)
    };
  })),
  insert('order_items', INITIAL_ORDERS.flatMap((o) => o.items.map((i) => ({
    id: o.id,
    order_id: o.id,
    product_id: i.productId,
    quantity: i.quantity,
    unit_price: i.unitPrice,
    subtotal: i.lineTotal
  })))),
  insert('logistics_shipments', INITIAL_LOGISTICS.map((s) => {
    const day = shipmentDay(s);
    const first = s.checkpoints[0];
    const last = s.checkpoints.at(-1);
    return {
      id: s.id,
      tracking_code: s.trackingCode,
      order_id: orderByNumber.get(s.orderNumber).id,
      supplier_id: carrierFor(s),
      vehicle_number: s.vehicleNumber,
      driver_name: s.driverName,
      driver_phone: s.driverPhone,
      temperature_celsius: s.currentTempCelsius,
      target_temp_celsius: s.targetTempCelsius,
      origin_hub: s.originHub,
      destination_hub: s.destinationHub,
      status: s.status,
      dispatched_at: s.status === 'assigned' ? null : raw(`TIMESTAMP(${day}, '${first.time}:00')`),
      estimated_delivery: s.eta.includes(', ')
        ? raw(`TIMESTAMP(CURDATE()${s.eta.startsWith('Tomorrow') ? ' + INTERVAL 1 DAY' : ''}, '${s.eta.split(', ')[1]}:00')`)
        : null,
      delivered_at: s.status === 'delivered' ? raw(`TIMESTAMP(${day}, '${last.time}:00')`) : null
    };
  })),
  insert('shipment_checkpoints', INITIAL_LOGISTICS.flatMap((s) => s.checkpoints.map((c, i) => ({
    id: s.id * 10 + i,
    shipment_id: s.id,
    recorded_at: raw(`TIMESTAMP(${shipmentDay(s)}, '${c.time}:00')`),
    location: c.location,
    note: c.note,
    temperature_celsius: raw(checkpointReading(c.note) ?? 'NULL')
  })))),
  insert('audit_logs', INITIAL_AUDIT_LOGS.map((a) => ({
    id: a.id,
    user_id: userByName.get(a.actor)?.id ?? null,
    action: a.action,
    ip_address: '-',
    user_agent: 'sample data',
    details: JSON.stringify({ target: a.target, actor: a.actor, ...a.details }),
    created_at: at(a.created_at)
  })))
];

const out = new URL('../database/seed_demo_data.sql', import.meta.url);
writeFileSync(out, parts.join('\n'));
console.log(`Wrote ${out.pathname}: ${INITIAL_USERS.length} accounts, ${INITIAL_PRODUCTS.length} lots, ${INITIAL_ORDERS.length} orders, ${INITIAL_LOGISTICS.length} shipments.`);
