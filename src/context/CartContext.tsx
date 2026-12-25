import React, { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'motion/react';
import { AgriHubApi, ApiError, hasConfiguredBackend } from '../api';
import type { OrderItem, ProductItem } from '../mockData';
import { ensureOfflineDbSeeded, openRecords, offlineDb, type OfflineOrder } from '../lib/offlineDb';
import { isOldSample } from '../lib/oldSample';
import { StockError, nextOrderNumber, pastSellBy, placeOrder } from '../lib/orderFlow';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { useOfflineSync } from './OfflineSyncContext';
import { formatQuantity, localStamp } from '../utils/formatters';
import { calculateOrderBreakdown, normalizeCouponCode, roundCurrency, type CheckoutCartItem, type DeliveryZone, type PaymentMethod } from '../utils/pricing';
import { normalizeApiOrderToOrderItem } from '../utils/invoiceGenerator';
import { VISITOR_CART, cartKey, forget, getAccountVaultKey, loadAccountSnapshot, readPersistedSession, saveAccountSnapshot } from '../utils/accountVault';
import { isOwnOrder, ordersVisibleTo } from '../components/market/orderAccess';
import type { CheckoutInfo, CheckoutStep, LineNote } from '../components/market/CheckoutSheet';
import { lotTitle } from '../components/market/names';
import { districtOf } from '../components/market/places';
import { bdPhone } from '../components/portal/validate';
import { CropArt } from '../ui/CropArt';

const InvoiceModal = lazy(() => import('../components/common/InvoiceModal'));
const CheckoutSheet = lazy(() => import('../components/market/CheckoutSheet'));

export type PlacedOrder = OrderItem & { buyerAccountEmail?: string };

interface CartContextType {
  cartItems: CheckoutCartItem[];
  cartCount: number;
  drawerOpen: boolean;
  /** The orders this person may see, live from this device's records. */
  localOrders: OrderItem[];
  activeInvoiceOrder: OrderItem | null;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
  addToCart: (product: ProductItem, quantity?: number) => void;
  /** Puts the lot in the cart and goes straight to delivery and payment. */
  openOrderCheckout: (product: ProductItem, quantity?: number) => void;
  updateCartItemQuantity: (productId: number, quantity: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  openInvoice: (order: OrderItem | any) => void;
  closeInvoice: () => void;
  recordOrder: (order: OrderItem) => Promise<void>;
  /** Rejects when the order cannot take that step. */
  updateLocalOrderStatus: (orderId: number, status: OrderItem['orderStatus']) => Promise<void>;
  deliveryZone: DeliveryZone;
  setDeliveryZone: (zone: DeliveryZone) => void;
  checkoutInfo: CheckoutInfo;
  saveCheckoutInfo: (info: CheckoutInfo) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/* Earlier versions filled these in for everyone; they are nobody's real details. */
const OLD_DEFAULTS = ['+880 1711-000800', 'FreshBasket Central Distribution Hub, Tejgaon, Dhaka 1215'];
const real = (v: unknown) => (typeof v === 'string' && v.trim() && !OLD_DEFAULTS.includes(v) ? v : '');

/** Farmers and carriers trade from their own desks; the server refuses their orders too. */
export const mayOrder = (user: any) => !['farmer', 'supplier'].includes(user?.role);
const ONLY_BUYERS = (tr: (en: string, bn: string) => string) => tr('Sign in with a buyer account to place this order. Your cart will still be here.', 'এই অর্ডার দিতে ক্রেতা অ্যাকাউন্টে সাইন ইন করুন। কার্ট থেকে যাবে।');

const NOBODY: CheckoutInfo = { customerName: '', customerEmail: '', customerPhone: '', deliveryAddress: '' };

function infoFromProfile(user: any): CheckoutInfo {
  if (!user) return NOBODY;
  return {
    customerName: user.business_name || user.full_name || '',
    customerEmail: user.email || '',
    customerPhone: user.phone || '',
    deliveryAddress: user.address || ''
  };
}

function infoFor(user: any): CheckoutInfo {
  const profile = infoFromProfile(user), saved = loadAccountSnapshot(user)?.checkoutInfo;
  if (!saved) return profile;
  return {
    customerName: real(saved.customerName) || profile.customerName,
    customerEmail: real(saved.customerEmail) || profile.customerEmail,
    customerPhone: real(saved.customerPhone) || profile.customerPhone,
    deliveryAddress: real(saved.deliveryAddress) || profile.deliveryAddress
  };
}

const zoneFor = (address: string): DeliveryZone => {
  const d = districtOf(address);
  return !d || d === 'Dhaka' ? 'dhaka' : 'regional';
};

/** Only lines that can be drawn and priced: a damaged saved cart must not stop the site from opening. */
const cartLines = (saved: unknown[]): CheckoutCartItem[] =>
  (saved as CheckoutCartItem[]).filter((i) => i && Number.isFinite(i.productId) && typeof i.title === 'string' && typeof i.batchNumber === 'string' && Number.isFinite(i.unitPrice) && i.unitPrice >= 0 && Number.isFinite(i.quantity) && i.quantity >= 1);

function readCart(user: any): CheckoutCartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(cartKey(getAccountVaultKey(user))) || 'null');
    if (Array.isArray(parsed)) return cartLines(parsed);
  } catch {
    // Unreadable cart: fall through to the account's saved one.
  }
  const saved = loadAccountSnapshot(user)?.cartItems;
  return Array.isArray(saved) ? cartLines(saved) : [];
}

function toCartItem(product: ProductItem, quantity: number): CheckoutCartItem {
  return {
    productId: product.id,
    title: product.title,
    batchNumber: product.batchNumber,
    farmerName: product.farmerName,
    category: product.category,
    unitPrice: roundCurrency(Number(product.unitPrice)),
    unitType: product.unitType || 'kg',
    quantity,
    maxAvailable: Math.max(0, Number(product.quantityAvailable) || 0),
    storageTempCelsius: Number(product.storageTempCelsius ?? 4.5),
    isOrganic: Boolean(product.isOrganic)
  };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, backendConnected } = useAuth();
  const { saveOrderStatusOfflineFirst } = useOfflineSync();
  const { language, tr } = useLanguage();

  const [cartItems, setCartItems] = useState<CheckoutCartItem[]>(() => readCart(readPersistedSession()));
  const [localOrders, setLocalOrders] = useState<OrderItem[]>([]);
  const [checkoutInfo, setCheckoutInfo] = useState<CheckoutInfo>(() => infoFor(readPersistedSession()));
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>(() => zoneFor(infoFor(readPersistedSession()).deliveryAddress));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash_nagad');
  const [coupon, setCoupon] = useState('');
  const [orderNote, setOrderNote] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sheetUsed, setSheetUsed] = useState(false);
  const [step, setStep] = useState<CheckoutStep>('cart');
  const [lineNotes, setLineNotes] = useState<Record<number, LineNote>>({});
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<OrderItem | null>(null);
  const [toast, setToast] = useState<{ title: string; category: string; text: string; key: number } | null>(null);

  const cartRef = useRef(cartItems);
  cartRef.current = cartItems;

  /* ---------- Whose cart this is ---------- */

  const accountKey = getAccountVaultKey(currentUser);
  // The account the state above belongs to. Nothing is saved to an account until its state is loaded.
  const [owner, setOwner] = useState<string | null>(() => getAccountVaultKey(readPersistedSession()));
  const prevUser = useRef<any>(currentUser);

  useEffect(() => {
    const before = prevUser.current;
    prevUser.current = currentUser;
    if (accountKey === owner) {
      // Same person with an edited profile: fields they had not overridden follow it.
      if (currentUser && before && before !== currentUser) {
        const was = infoFromProfile(before), is = infoFromProfile(currentUser);
        setCheckoutInfo((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, !x || x === was[k as keyof CheckoutInfo] ? is[k as keyof CheckoutInfo] : x])) as unknown as CheckoutInfo);
      }
      return;
    }
    if (!accountKey) {
      setCartItems(readCart(null));
      setLocalOrders([]);
      setCheckoutInfo(NOBODY);
      setDeliveryZone('dhaka');
      setCoupon('');
      setOrderNote('');
      setPlaced(null);
      setActiveInvoiceOrder(null);
      setDrawerOpen(false);
      setStep('cart');
      setLineNotes({});
    } else {
      const snapshot = loadAccountSnapshot(currentUser), saved = readCart(currentUser);
      // Lots picked before signing in join the account's saved cart. Another account's cart never does.
      setCartItems((now) => (owner === null ? [...saved, ...now.filter((i) => !saved.some((s) => s.productId === i.productId))] : saved));
      const info = infoFor(currentUser);
      setCheckoutInfo(info);
      setDeliveryZone(zoneFor(info.deliveryAddress));
      void restoreOrders(currentUser, snapshot?.orders ?? []);
    }
    // What a visitor picked now belongs to the account.
    if (accountKey && owner === null) forget(VISITOR_CART);
    setOwner(accountKey);
  }, [currentUser, accountKey, owner]);

  useEffect(() => {
    if (accountKey !== owner) return;
    try {
      // Before accounts had their own, a signed-in cart was kept where a visitor's is now.
      if (accountKey && localStorage.getItem(cartKey(accountKey)) === null) localStorage.removeItem(VISITOR_CART);
      if (cartItems.length || accountKey) localStorage.setItem(cartKey(accountKey), JSON.stringify(cartItems));
      else localStorage.removeItem(VISITOR_CART);
      localStorage.removeItem('agrihub_orders_v1'); // earlier versions copied every order here
    } catch {
      // Storage is full or blocked: the cart lasts for this visit.
    }
    if (currentUser) saveAccountSnapshot(currentUser, { cartItems, orders: localOrders.filter((o) => isOwnOrder(currentUser, o)), checkoutInfo });
  }, [cartItems, localOrders, checkoutInfo, currentUser, accountKey, owner]);

  // Another tab changed the cart: show the same one here, or the next save would undo it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== cartKey(accountKey) || accountKey !== owner) return;
      try {
        const items = JSON.parse(e.newValue || '[]');
        if (Array.isArray(items)) setCartItems(cartLines(items));
      } catch {
        // Not a cart: keep what is here.
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [accountKey, owner]);

  /* ---------- Orders ---------- */

  const viewer = useRef(currentUser);
  viewer.current = currentUser;
  const role = currentUser?.role;

  useEffect(() => {
    if (!accountKey) {
      setLocalOrders([]);
      return;
    }
    let sub: { unsubscribe(): void } | undefined, stopped = false;
    openRecords()
      .then(() => {
        if (stopped) return;
        sub = liveQuery(async () => {
          const [orders, products, shipments] = await Promise.all([offlineDb.orders.toArray(), role === 'farmer' ? offlineDb.products.toArray() : [], role === 'supplier' ? offlineDb.shipments.toArray() : []]);
          return ordersVisibleTo(viewer.current, orders, products, shipments).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }).subscribe({ next: setLocalOrders, error: () => setLocalOrders((loadAccountSnapshot(viewer.current)?.orders ?? []).filter((o) => isOwnOrder(viewer.current, o))) });
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      sub?.unsubscribe();
    };
  }, [accountKey, role]);

  const recordOrder = useCallback(async (order: OrderItem) => {
    await placeOrder(order);
  }, []);

  const updateLocalOrderStatus = useCallback(
    async (orderId: number, status: OrderItem['orderStatus']) => {
      const order = await offlineDb.orders.get(orderId);
      if (order) await saveOrderStatusOfflineFirst(order, status);
    },
    [saveOrderStatusOfflineFirst]
  );

  /* ---------- Cart ---------- */

  const showToast = useCallback((product: ProductItem, text: string) => setToast({ title: product.title, category: product.category, text, key: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  /** Adds to the line for this lot, up to what is in stock. Returns the quantity now in the cart. */
  const put = useCallback((product: ProductItem, wanted: number, mode: 'add' | 'set'): number => {
    const max = Math.max(0, Number(product.quantityAvailable) || 0);
    if (max < 1 || product.status === 'archived' || pastSellBy(product)) return 0;
    const had = cartRef.current.find((i) => i.productId === product.id)?.quantity ?? 0;
    const quantity = Math.min(max, Math.max(1, Math.round(mode === 'add' ? had + wanted : wanted)));
    const line = toCartItem(product, quantity);
    const next = had ? cartRef.current.map((i) => (i.productId === product.id ? line : i)) : [...cartRef.current, line];
    cartRef.current = next;
    setCartItems(next);
    setLineNotes(({ [product.id]: _, ...rest }) => rest);
    return quantity;
  }, []);

  const addToCart = useCallback(
    (product: ProductItem, quantity = 50) => {
      const had = cartRef.current.find((i) => i.productId === product.id)?.quantity ?? 0;
      const now = put(product, quantity, 'add'), name = lotTitle(product.title, language), unit = product.unitType || 'kg';
      showToast(
        product,
        now === 0
          ? tr(`${name} has sold out.`, `${name} বিক্রি হয়ে গেছে।`)
          : now < had + quantity
          ? tr(`${name}: the whole lot, ${formatQuantity(now, unit, 'en')}, is in your cart.`, `${name}: পুরো লট, ${formatQuantity(now, unit, 'bn')}, আপনার কার্টে।`)
          : tr(`${name}: ${formatQuantity(now, unit, 'en')} in your cart.`, `${name}: কার্টে ${formatQuantity(now, unit, 'bn')}।`)
      );
    },
    [put, showToast, language, tr]
  );

  const openSheet = useCallback((at: CheckoutStep) => {
    setStep(at);
    setPlaced(null);
    setCheckoutError(null);
    setSheetUsed(true);
    setToast(null);
    setDrawerOpen(true);
    void reviseCart();
    // reviseCart only reads refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openOrderCheckout = useCallback(
    (product: ProductItem, quantity = 50) => {
      if (put(product, quantity, 'set') === 0) return addToCart(product, quantity);
      openSheet('details');
    },
    [put, addToCart, openSheet]
  );

  const updateCartItemQuantity = useCallback((productId: number, quantity: number) => {
    setCartItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(i.maxAvailable, Math.max(1, Math.round(quantity) || 1)) } : i)));
    setLineNotes(({ [productId]: _, ...rest }) => rest);
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setCartItems((prev) => prev.filter((i) => i.productId !== productId));
    setLineNotes(({ [productId]: _, ...rest }) => rest);
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setCoupon('');
    setLineNotes({});
  }, []);

  /** Brings each line in step with the lot as it is now. True when something changed. */
  async function reviseCart(): Promise<boolean> {
    try {
      await ensureOfflineDbSeeded();
      const lots = new Map((await offlineDb.products.bulkGet(cartRef.current.map((i) => i.productId))).flatMap((p) => (p ? [[p.id, p] as const] : [])));
      const notes: Record<number, LineNote> = {};
      const next = cartRef.current.map((i) => {
        const lot = lots.get(i.productId), left = lot && lot.status !== 'archived' && !pastSellBy(lot) ? Number(lot.quantityAvailable) || 0 : 0;
        // The number was given to another lot since: selling that one under the old name would be wrong.
        const other = lot && lot.batchNumber !== i.batchNumber && lot.title !== i.title;
        if (!lot || other || left < 1) {
          notes[i.productId] = { kind: 'gone' };
          return i;
        }
        const price = roundCurrency(Number(lot.unitPrice));
        if (price !== i.unitPrice) notes[i.productId] = { kind: 'price', was: i.unitPrice };
        if (i.quantity > left) notes[i.productId] = { kind: 'less', available: left };
        return { ...i, title: lot.title, batchNumber: lot.batchNumber, farmerName: lot.farmerName, unitType: lot.unitType, unitPrice: price, maxAvailable: left, quantity: Math.min(i.quantity, left) };
      });
      const changed = Object.keys(notes).length > 0;
      if (changed || JSON.stringify(next) !== JSON.stringify(cartRef.current)) setCartItems(next);
      setLineNotes((old) => (changed ? { ...old, ...notes } : old));
      return changed;
    } catch {
      return false; // Records cannot be read; the order step checks stock again.
    }
  }

  const breakdown = useMemo(
    () => calculateOrderBreakdown({ items: cartItems.filter((i) => lineNotes[i.productId]?.kind !== 'gone'), couponCode: coupon, deliveryZone }),
    [cartItems, lineNotes, coupon, deliveryZone]
  );

  /* ---------- Placing the order ---------- */

  const busy = useRef(false);
  // Trying the same order again after a dropped connection sends the same key, so it is not placed twice.
  const attempt = useRef({ order: '', key: '' });

  const submitOrder = async () => {
    if (busy.current || cartItems.length === 0) return;
    busy.current = true;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      if (await reviseCart()) {
        setStep('cart');
        return;
      }
      if (!mayOrder(currentUser)) throw new Error(ONLY_BUYERS(tr));
      const online = hasConfiguredBackend() && !currentUser?.is_demo;
      if (online && !backendConnected) {
        throw new Error(tr('We can’t reach the order desk right now. Your cart is saved, so try again in a moment.', 'এই মুহূর্তে অর্ডার ডেস্কে পৌঁছানো যাচ্ছে না। কার্ট রাখা আছে, একটু পর আবার চেষ্টা করুন।'));
      }

      const phone = bdPhone(checkoutInfo.customerPhone) ?? checkoutInfo.customerPhone.trim();
      const address = checkoutInfo.deliveryAddress.trim(), first = cartItems[0];
      const local: PlacedOrder = {
        id: Date.now(),
        orderNumber: '',
        buyerName: checkoutInfo.customerName.trim(),
        buyerEmail: checkoutInfo.customerEmail.trim(),
        ...(currentUser?.email ? { buyerAccountEmail: currentUser.email } : {}),
        buyerPhone: phone,
        productTitle: cartItems.length > 1 ? `${first.title} (+${cartItems.length - 1} more)` : first.title,
        batchNumber: first.batchNumber,
        unitPrice: first.unitPrice,
        quantity: breakdown.totalUnits,
        unitType: new Set(cartItems.map((i) => i.unitType)).size === 1 ? first.unitType : 'units',
        items: breakdown.items,
        subtotal: breakdown.subtotal,
        shippingFee: breakdown.shipping,
        discountAmount: breakdown.discount,
        couponCode: breakdown.couponApplied ? breakdown.couponCode : undefined,
        taxAmount: breakdown.tax,
        totalAmount: breakdown.grandTotal,
        paymentMethod,
        paymentStatus: 'pending', // nothing has been paid yet
        orderStatus: 'placed',
        deliveryAddress: address,
        notes: orderNote.trim(),
        createdAt: localStamp()
      };

      let order: PlacedOrder;
      if (online) {
        const request = {
          items: cartItems.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
          delivery_address: address,
          notes: local.notes,
          coupon_code: local.couponCode,
          delivery_zone: deliveryZone,
          payment_method: paymentMethod,
          contact_name: local.buyerName,
          contact_phone: phone
        };
        const signature = JSON.stringify(request);
        if (attempt.current.order !== signature) attempt.current = { order: signature, key: `order-${Date.now()}-${Math.random().toString(36).slice(2, 12)}` };
        const res = await AgriHubApi.createOrder(request, attempt.current.key);
        attempt.current = { order: '', key: '' };
        if (!res.success || !res.data?.order_number) throw new Error(res.message);
        const d = res.data;
        // The server's figures are the ones on record.
        order = {
          ...local,
          id: Number(d.order_id) || local.id,
          orderNumber: d.order_number,
          invoiceNumber: d.invoice_number || invoiceNumberFor(d.order_number),
          subtotal: Number(d.subtotal ?? local.subtotal),
          shippingFee: Number(d.shipping_fee ?? local.shippingFee),
          discountAmount: Number(d.discount_amount ?? local.discountAmount),
          couponCode: d.coupon_code === undefined ? local.couponCode : d.coupon_code || undefined,
          taxAmount: Number(d.tax_amount ?? local.taxAmount),
          totalAmount: Number(d.total_amount),
          paymentMethod: d.payment_method || local.paymentMethod,
          paymentStatus: (d.payment_status as OrderItem['paymentStatus']) || local.paymentStatus,
          orderStatus: (d.order_status as OrderItem['orderStatus']) || local.orderStatus,
          items: d.items?.length ? normalizeApiOrderToOrderItem({ ...d, items: d.items }).items?.map((l) => ({ ...local.items?.find((x) => x.productId === l.productId), ...l, title: l.title, batchNumber: l.batchNumber === '—' ? local.items?.find((x) => x.productId === l.productId)?.batchNumber ?? l.batchNumber : l.batchNumber })) : local.items
        };
      } else {
        const orderNumber = await nextOrderNumber();
        order = { ...local, orderNumber, invoiceNumber: invoiceNumberFor(orderNumber) };
      }

      const actor = currentUser ? { name: currentUser.full_name, role: currentUser.role } : undefined;
      if (online) await placeOrder(order, { checked: true, actor }).catch(() => undefined); // the server has it; this device's copy can wait
      else {
        const { orderNumber, invoiceNumber, id } = await placeOrder(order, { actor }); // another tab may have taken the number
        order = { ...order, id, orderNumber, invoiceNumber };
      }
      setPlaced(order);
      clearCart();
      setOrderNote('');
      setStep('done');
    } catch (e: any) {
      if (e instanceof StockError) {
        await reviseCart();
        setStep('cart');
      } else if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setCheckoutError(ONLY_BUYERS(tr));
      } else {
        setCheckoutError(e?.message || tr('The order did not go through. Nothing was ordered; please try again.', 'অর্ডারটি হয়নি। কিছুই অর্ডার হয়নি, আবার চেষ্টা করুন।'));
      }
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  /* ---------- Shared value ---------- */

  const openInvoice = useCallback((order: OrderItem | any) => {
    if (order) setActiveInvoiceOrder('orderNumber' in order && Array.isArray(order.items) ? order : normalizeApiOrderToOrderItem(order));
  }, []);
  const closeInvoice = useCallback(() => setActiveInvoiceOrder(null), []);
  const openCartDrawer = useCallback(() => openSheet('cart'), [openSheet]);
  const closeCartDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo<CartContextType>(
    () => ({
      cartItems, cartCount: cartItems.length, drawerOpen, localOrders, activeInvoiceOrder, openCartDrawer, closeCartDrawer, addToCart, openOrderCheckout,
      updateCartItemQuantity, removeFromCart, clearCart, openInvoice, closeInvoice, recordOrder, updateLocalOrderStatus, deliveryZone, setDeliveryZone,
      checkoutInfo, saveCheckoutInfo: setCheckoutInfo
    }),
    [cartItems, drawerOpen, localOrders, activeInvoiceOrder, openCartDrawer, closeCartDrawer, addToCart, openOrderCheckout, updateCartItemQuantity, removeFromCart, clearCart, openInvoice, closeInvoice, recordOrder, updateLocalOrderStatus, deliveryZone, checkoutInfo]
  );

  return (
    <CartContext.Provider value={value}>
      {children}

      <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-4 bottom-4 z-[90] sm:right-auto sm:w-[25rem]">
        <AnimatePresence>
          {toast && !drawerOpen && (
            <motion.div key={toast.key} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12, position: 'absolute' }} transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }} data-theme="dark" className="rounded-xl pointer-events-auto flex w-full items-center gap-3 border border-line bg-canvas pr-1 text-ink shadow-xl">
              <span className="size-16 shrink-0 overflow-hidden rounded-lg"><CropArt title={toast.title} category={toast.category} /></span>
              <p className="min-w-0 flex-1 py-2 text-sm leading-snug">{toast.text}</p>
              <button type="button" onClick={openCartDrawer} className="min-h-11 shrink-0 px-3 text-sm font-semibold text-leaf hover:underline">{tr('View cart', 'কার্ট দেখুন')}</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {sheetUsed && (
        <Suspense fallback={null}>
          <CheckoutSheet
            open={drawerOpen}
            onClose={() => activeInvoiceOrder || closeCartDrawer() /* Escape closes the invoice on top first */}
            step={step}
            setStep={setStep}
            items={cartItems}
            notes={lineNotes}
            setQuantity={updateCartItemQuantity}
            remove={removeFromCart}
            clear={clearCart}
            breakdown={breakdown}
            coupon={coupon}
            applyCoupon={(c) => setCoupon(normalizeCouponCode(c))}
            zone={deliveryZone}
            setZone={setDeliveryZone}
            payment={paymentMethod}
            setPayment={setPaymentMethod}
            info={checkoutInfo}
            setInfo={setCheckoutInfo}
            orderNote={orderNote}
            setOrderNote={setOrderNote}
            signedInEmail={currentUser?.email}
            mayOrder={mayOrder(currentUser)}
            submitting={submitting}
            error={checkoutError}
            placeOrder={submitOrder}
            placed={placed}
            openInvoice={openInvoice}
          />
        </Suspense>
      )}

      {activeInvoiceOrder && (
        <Suspense fallback={null}>
          <InvoiceModal order={activeInvoiceOrder} onClose={closeInvoice} />
        </Suspense>
      )}
    </CartContext.Provider>
  );
}

/** "AGRI-ORD-2026-093" is invoiced as "INV-2026-093". */
function invoiceNumberFor(orderNumber: string): string {
  return /-ORD-/.test(orderNumber) ? orderNumber.replace(/^.*-ORD-/, 'INV-') : `INV-${orderNumber}`;
}

/** Puts back orders this account placed that the device no longer holds. What the device holds is newer, so it wins. */
async function restoreOrders(user: any, saved: OrderItem[]): Promise<void> {
  const own = saved.filter((o) => isOwnOrder(user, o) && !isOldSample(o));
  if (!own.length) return;
  try {
    await ensureOfflineDbSeeded();
    const known = await offlineDb.orders.toArray(), ids = new Set(known.map((o) => o.id)), numbers = new Set(known.map((o) => o.orderNumber));
    const missing = own.filter((o) => !ids.has(o.id) && !numbers.has(o.orderNumber));
    await offlineDb.orders.bulkPut(missing.map((o) => ({ syncStatus: 'pending', localUpdatedAt: new Date().toISOString(), ...o }) as OfflineOrder));
  } catch {
    // The saved copy stays with the account for next time.
  }
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
