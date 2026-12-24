import type { OrderItem, OrderLineItem } from '../mockData';
import type { Language } from '../context/LanguageContext';
import { localStamp } from './formatters';
import { calculateLineTotal, roundCurrency } from './pricing';

export interface InvoiceData {
  invoiceNumber: string;
  orderNumber: string;
  issueDate: string;
  paymentMethod: string;
  paymentStatus: OrderItem['paymentStatus'];
  orderStatus: OrderItem['orderStatus'];
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  items: OrderLineItem[];
  subtotal: number;
  shipping: number;
  discount: number;
  couponCode?: string;
  tax: number;
  grandTotal: number;
  notes?: string;
}

export function formatPaymentMethodLabel(method: string | undefined, language: Language): string {
  const bn = language === 'bn';
  switch (method) {
    case 'bkash_nagad':
      return bn ? 'বিকাশ বা নগদ' : 'bKash or Nagad';
    case 'cod':
      return bn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on delivery';
    default:
      return bn ? 'ব্যাংক ট্রান্সফার' : 'Bank transfer';
  }
}

export function formatPaymentStatusLabel(status: OrderItem['paymentStatus'] | string, language: Language): string {
  const bn = language === 'bn';
  switch (status) {
    case 'paid':
      return bn ? 'পরিশোধিত' : 'Paid';
    case 'escrow_held':
      return bn ? 'ডেলিভারি পর্যন্ত জমা' : 'Held until delivery';
    case 'refunded':
      return bn ? 'ফেরত দেওয়া হয়েছে' : 'Refunded';
    default:
      return bn ? 'বাকি' : 'Not paid yet';
  }
}

export function formatOrderStatusLabel(status: OrderItem['orderStatus'] | string, language: Language): string {
  const bn = language === 'bn';
  switch (status) {
    case 'placed':
      return bn ? 'অর্ডার হয়েছে' : 'Placed';
    case 'confirmed':
      return bn ? 'নিশ্চিত' : 'Confirmed';
    case 'processing':
      return bn ? 'প্রস্তুত হচ্ছে' : 'Being prepared';
    case 'shipped':
      return bn ? 'পথে আছে' : 'On the road';
    case 'delivered':
      return bn ? 'পৌঁছেছে' : 'Delivered';
    case 'cancelled':
      return bn ? 'বাতিল' : 'Cancelled';
    default:
      return String(status || (bn ? 'অর্ডার হয়েছে' : 'Placed'));
  }
}

export function normalizeApiOrderToOrderItem(raw: any): OrderItem {
  if (!raw) {
    throw new Error('Order record is empty');
  }

  const rawItems: any[] = Array.isArray(raw.items) ? raw.items : [];
  const firstItem = rawItems[0];

  const mappedItems: OrderLineItem[] =
    rawItems.length > 0
      ? rawItems.map((it: any) => {
          const qty = Math.max(0, Number(it.quantity ?? 0));
          const unitPrice = roundCurrency(
            Number(it.unit_price ?? it.unitPrice ?? 0) ||
              (qty > 0 && it.line_total ? Number(it.line_total) / qty : 0)
          );
          const lineTotal = roundCurrency(
            Number(it.line_total ?? it.lineTotal ?? it.subtotal ?? 0) || calculateLineTotal(unitPrice, qty)
          );
          return {
            productId: Number(it.product_id ?? it.productId ?? 0) || undefined,
            title: it.title || it.product_title || 'Produce',
            batchNumber: it.batch_number || it.batchNumber || '—',
            unitPrice,
            quantity: qty,
            unitType: it.unit_type || it.unitType || 'kg',
            lineTotal
          };
        })
      : [
          {
            title: raw.productTitle || raw.product_title || 'Produce',
            batchNumber: raw.batchNumber || raw.batch_number || '—',
            unitPrice:
              Number(raw.unitPrice ?? raw.unit_price ?? 0) ||
              (Number(raw.quantity) > 0
                ? roundCurrency(Number(raw.totalAmount ?? raw.total_amount ?? 0) / Number(raw.quantity))
                : 0),
            quantity: Number(raw.quantity || 1),
            unitType: raw.unitType || raw.unit_type || 'unit',
            lineTotal: roundCurrency(Number(raw.totalAmount ?? raw.total_amount ?? 0))
          }
        ];

  const computedSubtotal = roundCurrency(
    mappedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const rawTotal = roundCurrency(Number(raw.totalAmount ?? raw.total_amount ?? computedSubtotal));

  const hasBreakdown =
    [raw.subtotal, raw.shippingFee, raw.shipping_fee, raw.taxAmount, raw.tax_amount, raw.discountAmount, raw.discount_amount].some((v) => v !== undefined && v !== null);

  const subtotal = roundCurrency(Number(raw.subtotal ?? computedSubtotal));
  const shippingFee = roundCurrency(Number(raw.shippingFee ?? raw.shipping_fee ?? 0));
  const discountAmount = roundCurrency(Number(raw.discountAmount ?? raw.discount_amount ?? 0));
  const taxAmount = roundCurrency(Number(raw.taxAmount ?? raw.tax_amount ?? 0));

  const totalAmount = hasBreakdown
    ? roundCurrency(Math.max(0, subtotal - discountAmount + shippingFee + taxAmount))
    : rawTotal;

  const idNum = Number(raw.id || Date.now());
  const orderNumber = String(raw.orderNumber || raw.order_number || `AGRI-ORD-${idNum}`);
  const invoiceNumber =
    raw.invoiceNumber ||
    raw.invoice_number ||
    `INV-${orderNumber.replace(/[^0-9A-Z]/gi, '').slice(-8) || idNum}`;

  return {
    id: idNum,
    invoiceNumber,
    orderNumber,
    buyerName: raw.buyerName || raw.buyer?.business_name || raw.buyer?.name || '',
    buyerEmail: raw.buyerEmail || raw.buyer?.email || '',
    buyerPhone: raw.buyerPhone || raw.buyer?.phone || '',
    productTitle:
      raw.productTitle ||
      (mappedItems.length > 1
        ? `${mappedItems[0].title} (+${mappedItems.length - 1} more)`
        : mappedItems[0]?.title || 'Produce'),
    batchNumber: raw.batchNumber || mappedItems[0]?.batchNumber || '—',
    unitPrice: raw.unitPrice ?? mappedItems[0]?.unitPrice ?? 0,
    quantity: Number(raw.quantity ?? firstItem?.quantity ?? mappedItems[0]?.quantity ?? 0),
    unitType: raw.unitType || firstItem?.unit_type || mappedItems[0]?.unitType || 'kg',
    items: mappedItems,
    subtotal,
    shippingFee,
    discountAmount,
    couponCode: raw.couponCode || raw.coupon_code || undefined,
    taxAmount,
    totalAmount,
    paymentMethod: raw.paymentMethod || raw.payment_method || 'bank_escrow',
    paymentStatus: (raw.paymentStatus || raw.payment_status || 'pending') as OrderItem['paymentStatus'],
    orderStatus: (raw.orderStatus || raw.order_status || 'placed') as OrderItem['orderStatus'],
    deliveryAddress: raw.deliveryAddress || raw.delivery_address || '',
    notes: raw.notes || '',
    createdAt: raw.createdAt || raw.created_at || localStamp()
  };
}

export function buildInvoiceFromOrder(orderInput: OrderItem | any): InvoiceData {
  const order =
    orderInput && 'orderNumber' in orderInput && Array.isArray(orderInput.items)
      ? (orderInput as OrderItem)
      : normalizeApiOrderToOrderItem(orderInput);

  const items: OrderLineItem[] =
    order.items && order.items.length > 0
      ? order.items.map((item) => ({
          ...item,
          unitPrice: roundCurrency(item.unitPrice),
          lineTotal: calculateLineTotal(item.unitPrice, item.quantity)
        }))
      : [
          {
            title: order.productTitle,
            batchNumber: order.batchNumber,
            unitPrice:
              order.unitPrice && order.unitPrice > 0
                ? roundCurrency(order.unitPrice)
                : order.quantity > 0
                ? roundCurrency(order.totalAmount / order.quantity)
                : order.totalAmount,
            quantity: order.quantity || 1,
            unitType: order.unitType || 'kg',
            lineTotal:
              order.unitPrice && order.unitPrice > 0
                ? calculateLineTotal(order.unitPrice, order.quantity || 1)
                : roundCurrency(order.totalAmount)
          }
        ];

  const itemsSubtotal = roundCurrency(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const subtotal = order.subtotal !== undefined ? roundCurrency(order.subtotal) : itemsSubtotal;
  const shipping = order.shippingFee !== undefined ? roundCurrency(order.shippingFee) : 0;
  const discount = order.discountAmount !== undefined ? roundCurrency(order.discountAmount) : 0;
  const tax = order.taxAmount !== undefined ? roundCurrency(order.taxAmount) : 0;

  const computedTotal = roundCurrency(Math.max(0, subtotal - discount + shipping + tax));
  const grandTotal =
    order.subtotal !== undefined || order.taxAmount !== undefined || order.shippingFee !== undefined
      ? computedTotal
      : roundCurrency(order.totalAmount || computedTotal);

  return {
    invoiceNumber:
      order.invoiceNumber || `INV-${String(order.orderNumber).replace(/[^0-9A-Z]/gi, '').slice(-8)}`,
    orderNumber: order.orderNumber,
    issueDate: order.createdAt || localStamp(),
    paymentMethod: order.paymentMethod || 'bank_escrow',
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    customer: {
      name: order.buyerName || '',
      email: order.buyerEmail || '',
      phone: order.buyerPhone || '',
      address: order.deliveryAddress || ''
    },
    items,
    subtotal,
    shipping,
    discount,
    couponCode: order.couponCode,
    tax,
    grandTotal,
    notes: order.notes
  };
}
