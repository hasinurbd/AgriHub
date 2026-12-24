/* Writes everything on this device as one SQL file: the tables of database/schema.sql, then the rows. */
import schema from '../../database/schema.sql?raw';
import { listInquiries } from '../lib/inquiries';
import { ensureOfflineDbSeeded, offlineDb } from '../lib/offlineDb';
import { downloadFile, fileStamp } from './download';

type Value = string | number | null;

const text = (v: string | null | undefined): Value => (v === undefined || v === null || v === '' ? null : v);
const money = (v: number | null | undefined): Value => (v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const day = (v: string | undefined): Value => (/^\d{4}-\d{2}-\d{2}/.test(v ?? '') ? v!.slice(0, 10) : null);

/** Stamps are local wall-clock times already; ISO strings from the browser are turned into one. */
function stamp(v: string | undefined): Value {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(:\d{2})?)?(.*)$/.exec(v ?? '');
  if (!m) return null;
  if (/Z|[+-]\d\d:?\d\d/.test(m[4])) {
    const d = new Date(v!);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  return `${m[1]} ${m[2] ?? '00:00'}${m[3] ?? ':00'}`;
}

function literal(v: Value): string {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return String(v);
  return `'${v.replace(/\\/g, '\\\\').replace(/\0/g, '\\0').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/'/g, "''")}'`;
}

function insert(table: string, rows: Record<string, Value>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  return `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES\n${rows.map((r) => `(${cols.map((c) => literal(r[c])).join(', ')})`).join(',\n')};\n`;
}

/** Ids made in the browser do not fit the id column; those rows get the next free number. */
function numbering(ids: number[]): Map<number, number> {
  const fits = (id: number) => id > 0 && id < 2_000_000_000;
  const map = new Map(ids.filter(fits).map((id) => [id, id]));
  let next = Math.max(0, ...map.values());
  for (const id of ids) if (!map.has(id)) map.set(id, ++next);
  return map;
}

export interface SqlExportResult {
  filename: string;
  sql: string;
  counts: Record<'users' | 'categories' | 'products' | 'orders' | 'orderItems' | 'shipments' | 'warehouses' | 'inquiries', number>;
}

export async function generateUpdatedSqlDump(): Promise<SqlExportResult> {
  await ensureOfflineDbSeeded();
  const [users, categories, products, orders, shipments, warehouses] = await Promise.all([
    offlineDb.users.toArray(),
    offlineDb.categories.toArray(),
    offlineDb.products.toArray(),
    offlineDb.orders.toArray(),
    offlineDb.shipments.toArray(),
    offlineDb.warehouses.toArray()
  ]);
  const ids = {
    user: numbering(users.map((r) => r.id)),
    category: numbering(categories.map((r) => r.id)),
    product: numbering(products.map((r) => r.id)),
    order: numbering(orders.map((r) => r.id)),
    shipment: numbering(shipments.map((r) => r.id)),
    warehouse: numbering(warehouses.map((r) => r.id))
  };
  const fallback = (role: string) => ids.user.get((users.find((u) => u.role === role) ?? users[0])?.id) ?? 1;
  const same = (a: string | undefined, b: string | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  const memberNamed = (name: string, email?: string) => users.find((u) => same(u.email, email)) ?? users.find((u) => same(u.business_name, name) || same(u.full_name, name));

  const userRows = users.map((u) => ({
    id: ids.user.get(u.id)!,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    phone: text(u.phone),
    password_hash: '!',
    business_name: text(u.business_name),
    tax_or_nid_no: text(u.tax_or_nid_no),
    address: text(u.address),
    is_verified: u.is_verified ? 1 : 0,
    created_at: stamp(u.created_at) ?? stamp(new Date().toISOString())
  }));

  const categoryRows = categories.map((c) => ({ id: ids.category.get(c.id)!, name: c.name, slug: c.slug, description: text(c.description) }));

  const productRows = products.map((p) => ({
    id: ids.product.get(p.id)!,
    farmer_id: ids.user.get(Number(p.farmer_id)) ?? fallback('farmer'),
    category_id: ids.category.get(Number(p.category_id)) ?? categoryRows[0]?.id ?? 1,
    title: p.title,
    batch_number: p.batchNumber,
    harvest_date: day(p.harvestDate),
    expiry_date: day(p.expiryDate),
    unit_price: money(p.unitPrice),
    unit_type: p.unitType,
    quantity_available: money(p.quantityAvailable),
    storage_temp_celsius: money(p.storageTempCelsius),
    is_organic: p.isOrganic ? 1 : 0,
    image_url: text(p.imageUrl),
    status: p.status
  }));

  const orderRows = orders.map((o) => ({
    id: ids.order.get(o.id)!,
    order_number: o.orderNumber,
    invoice_number: text(o.invoiceNumber),
    buyer_id: ids.user.get(memberNamed(o.buyerName, o.buyerEmail)?.id ?? NaN) ?? fallback('buyer'),
    contact_name: text(o.buyerName),
    contact_phone: text(o.buyerPhone),
    subtotal: money(o.subtotal ?? o.totalAmount),
    discount_amount: money(o.discountAmount ?? 0),
    coupon_code: text(o.couponCode),
    shipping_fee: money(o.shippingFee ?? 0),
    tax_amount: money(o.taxAmount ?? 0),
    total_amount: money(o.totalAmount),
    payment_method: ['bkash_nagad', 'bank_escrow', 'cod'].includes(o.paymentMethod ?? '') ? o.paymentMethod! : 'cod',
    payment_status: o.paymentStatus,
    order_status: o.orderStatus,
    delivery_address: o.deliveryAddress || '-',
    notes: text(o.notes),
    created_at: stamp(o.createdAt) ?? stamp(new Date().toISOString())
  }));

  const itemRows = orders.flatMap((o) => {
    const lines = o.items?.length ? o.items : [{ productId: undefined, batchNumber: o.batchNumber, quantity: o.quantity, unitPrice: o.unitPrice ?? o.totalAmount / (o.quantity || 1), lineTotal: o.subtotal ?? o.totalAmount }];
    return lines.flatMap((line) => {
      const lot = products.find((p) => p.id === line.productId) ?? products.find((p) => same(p.batchNumber, line.batchNumber));
      return lot ? [{ order_id: ids.order.get(o.id)!, product_id: ids.product.get(lot.id)!, quantity: money(line.quantity), unit_price: money(line.unitPrice), subtotal: money(line.lineTotal) }] : [];
    });
  });

  const booked = new Set<number>(); // one shipment per order
  const shipmentRows = shipments.flatMap((s) => {
    const order = orders.find((o) => o.orderNumber === s.orderNumber);
    if (!order || booked.has(order.id)) return [];
    booked.add(order.id);
    return [{
      id: ids.shipment.get(s.id)!,
      tracking_code: s.trackingCode,
      order_id: ids.order.get(order.id)!,
      supplier_id: ids.user.get(memberNamed(s.supplierName)?.id ?? NaN) ?? fallback('supplier'),
      vehicle_number: text(s.vehicleNumber),
      driver_name: text(s.driverName),
      driver_phone: text(s.driverPhone),
      temperature_celsius: money(s.currentTempCelsius),
      target_temp_celsius: money(s.targetTempCelsius),
      origin_hub: s.originHub,
      destination_hub: s.destinationHub,
      status: s.status,
      estimated_delivery: stamp(s.etaAt)
    }];
  });

  // A sample stop has only a clock time: it counts from the day of the order, and an earlier hour means the next day.
  const checkpointRows = shipments.flatMap((s) => {
    const order = orders.find((o) => o.orderNumber === s.orderNumber);
    if (!shipmentRows.some((r) => r.tracking_code === s.trackingCode)) return [];
    let last = stamp(order?.createdAt) as string;
    return s.checkpoints.map((c: { time: string; location: string; note: string; at?: string; temp?: number | null }) => {
      if (c.at) last = stamp(c.at) as string;
      else {
        const day = new Date(`${last.slice(0, 10)}T12:00:00Z`);
        if (c.time < last.slice(11, 16)) day.setUTCDate(day.getUTCDate() + 1);
        last = `${day.toISOString().slice(0, 10)} ${/^\d\d:\d\d$/.test(c.time) ? c.time : '00:00'}:00`;
      }
      return { shipment_id: ids.shipment.get(s.id)!, recorded_at: last, location: c.location, note: text(c.note), temperature_celsius: c.temp === undefined || c.temp === null ? null : money(c.temp) };
    });
  });

  const warehouseRows = warehouses.map((w) => ({
    id: ids.warehouse.get(w.id)!,
    code: w.code,
    name: w.name,
    region: w.region,
    address: w.address,
    capacity_tons: money(w.capacityTons),
    occupied_tons: money(w.occupiedTons),
    temp_range_celsius: w.tempRangeCelsius,
    manager_name: text(w.managerName),
    status: w.status
  }));

  const inquiryRows = listInquiries().map((q) => ({
    id: q.id,
    reference: q.reference,
    name: q.name,
    organization: q.organization ?? '',
    email: q.email,
    phone: q.phone ?? '',
    role: ['farmer', 'buyer', 'supplier'].includes(q.role) ? q.role : 'other',
    message: q.message,
    status: q.status,
    created_at: stamp(q.createdAt)
  }));

  const sql = [
    '-- AgriHub: everything held on this device, as SQL.',
    `-- Written ${stamp(new Date().toISOString())}. Load it into a new, empty database.`,
    '--',
    '-- Passwords are not part of this file, so nobody can sign in at first. Set one for an administrator:',
    `--   php -r "echo password_hash('your-new-password', PASSWORD_DEFAULT);"`,
    `--   UPDATE users SET password_hash = '<the line it printed>' WHERE email = '<administrator e-mail>';`,
    '',
    schema.slice(schema.indexOf('SET NAMES')),
    insert('users', userRows),
    insert('categories', categoryRows),
    insert('products', productRows),
    insert('orders', orderRows),
    insert('order_items', itemRows),
    insert('logistics_shipments', shipmentRows),
    insert('shipment_checkpoints', checkpointRows),
    insert('warehouses', warehouseRows),
    insert('inquiries', inquiryRows)
  ].filter((part, i) => part || i < 6).join('\n');

  return {
    filename: `agrihub-${fileStamp()}.sql`,
    sql,
    counts: {
      users: userRows.length,
      categories: categoryRows.length,
      products: productRows.length,
      orders: orderRows.length,
      orderItems: itemRows.length,
      shipments: shipmentRows.length,
      warehouses: warehouseRows.length,
      inquiries: inquiryRows.length
    }
  };
}

export async function downloadUpdatedSqlFile(): Promise<SqlExportResult> {
  const result = await generateUpdatedSqlDump();
  downloadFile(result.filename, result.sql, 'application/sql;charset=utf-8');
  return result;
}
