import { offlineDb } from '../lib/offlineDb';
import { downloadFile, fileStamp } from './download';

export type CsvValue = string | number | boolean | null | undefined;

function cell(value: CsvValue): string {
  let text = value === null || value === undefined ? '' : String(value);
  // A spreadsheet runs a cell that starts with = + - @ as a formula. Plain numbers and phone numbers are safe.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV text with a byte-order mark, so spreadsheets read Bangla correctly. */
export function toCsv(columns: string[], rows: CsvValue[][]): string {
  return '\uFEFF' + [columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export type CsvReport = 'stock' | 'orders' | 'shipments' | 'members' | 'warehouses' | 'categories';

const byId = <T extends { id: number }>(rows: T[]) => [...rows].sort((a, b) => a.id - b.id);

async function build(kind: CsvReport): Promise<{ columns: string[]; rows: CsvValue[][] }> {
  switch (kind) {
    case 'stock':
      return {
        columns: ['batch', 'produce', 'category', 'grower', 'farm_location', 'harvested', 'use_by', 'price_bdt', 'unit', 'in_stock', 'stock_value_bdt', 'store_at_c', 'organic', 'status'],
        rows: byId(await offlineDb.products.toArray()).map((p) => [p.batchNumber, p.title, p.category, p.farmerName, p.farmLocation, p.harvestDate, p.expiryDate, p.unitPrice, p.unitType, p.quantityAvailable, Math.round(p.unitPrice * p.quantityAvailable * 100) / 100, p.storageTempCelsius, p.isOrganic ? 'yes' : 'no', p.status])
      };
    case 'orders':
      return {
        columns: ['order', 'invoice', 'placed_at', 'buyer', 'buyer_email', 'buyer_phone', 'produce', 'batch', 'quantity', 'unit', 'subtotal_bdt', 'discount_bdt', 'delivery_bdt', 'vat_bdt', 'total_bdt', 'payment', 'status', 'deliver_to'],
        rows: byId(await offlineDb.orders.toArray()).map((o) => [o.orderNumber, o.invoiceNumber, o.createdAt, o.buyerName, o.buyerEmail, o.buyerPhone, o.items?.length ? o.items.map((i) => i.title).join('; ') : o.productTitle, o.items?.length ? o.items.map((i) => i.batchNumber).join('; ') : o.batchNumber, o.quantity, o.unitType, o.subtotal, o.discountAmount, o.shippingFee, o.taxAmount, o.totalAmount, o.paymentStatus, o.orderStatus, o.deliveryAddress])
      };
    case 'shipments':
      return {
        columns: ['tracking_code', 'order', 'produce', 'carrier', 'truck', 'driver', 'driver_phone', 'from', 'to', 'reading_c', 'target_c', 'status', 'eta', 'stops_logged'],
        rows: byId(await offlineDb.shipments.toArray()).map((s) => [s.trackingCode, s.orderNumber, s.product, s.supplierName, s.vehicleNumber, s.driverName, s.driverPhone, s.originHub, s.destinationHub, s.currentTempCelsius, s.targetTempCelsius, s.status, s.eta, s.checkpoints.length])
      };
    case 'members':
      return {
        columns: ['name', 'role', 'business', 'email', 'phone', 'licence_or_nid', 'address', 'verified', 'joined'],
        rows: byId(await offlineDb.users.toArray()).map((u) => [u.full_name, u.role, u.business_name, u.email, u.phone, u.tax_or_nid_no, u.address, u.is_verified ? 'yes' : 'no', u.created_at])
      };
    case 'warehouses':
      return {
        columns: ['code', 'name', 'region', 'address', 'manager', 'temperature_range', 'stored_t', 'capacity_t', 'full_percent', 'status'],
        rows: byId(await offlineDb.warehouses.toArray()).map((w) => [w.code, w.name, w.region, w.address, w.managerName, w.tempRangeCelsius, w.occupiedTons, w.capacityTons, w.capacityTons > 0 ? Math.round((w.occupiedTons / w.capacityTons) * 100) : 0, w.status])
      };
    case 'categories': {
      const lots = await offlineDb.products.toArray();
      return {
        columns: ['name', 'address', 'description', 'temperature_range', 'lots'],
        rows: byId(await offlineDb.categories.toArray()).map((c) => [c.name, c.slug, c.description, c.tempRange, lots.filter((p) => p.category_id === c.id).length])
      };
    }
  }
}

/** Downloads one list as CSV and says what went into it. */
export async function downloadCsvReport(kind: CsvReport): Promise<{ filename: string; rows: number }> {
  const { columns, rows } = await build(kind);
  const filename = `agrihub-${kind}-${fileStamp()}.csv`;
  downloadFile(filename, toCsv(columns, rows), 'text/csv;charset=utf-8');
  return { filename, rows: rows.length };
}
