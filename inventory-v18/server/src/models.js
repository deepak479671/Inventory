import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const hex = (def) => ({ type: String, default: def, match: /^#[0-9a-fA-F]{6}$/ });

export const Shop = model('Shop', new Schema({
  name: { type: String, default: 'My Shop', trim: true },
  address: String, phone: String, email: String, gstin: { type: String, uppercase: true, trim: true }, footer: String,
  pricesIncludeGst: { type: Boolean, default: false },
  // Bank / UPI details printed on bills so customers can pay
  accountHolder: { type: String, trim: true }, bankName: { type: String, trim: true }, accountNumber: { type: String, trim: true }, ifsc: { type: String, trim: true, uppercase: true },
  branch: { type: String, trim: true }, accountType: { type: String, trim: true }, upiId: { type: String, trim: true, lowercase: true }, bankOnlyWhenDue: { type: Boolean, default: false },
  invoicePrefix: { type: String, default: 'GST', trim: true, uppercase: true, match: /^[A-Z0-9-]{1,12}$/ }, // bill no. = PREFIX/FY/serial
  theme: { primary: hex('#0ea5e9'), secondary: hex('#6366f1'), background: hex('#f5f6fa'), text: hex('#0f172a') },
}, { timestamps: true }));

export const Gst = model('Gst', new Schema({
  name: { type: String, required: true, trim: true },
  rate: { type: Number, required: true, min: 0, max: 100 },
}));

export const Product = model('Product', new Schema({
  name: { type: String, required: true, trim: true },
  sku: { type: String, trim: true },
  hsnCode: { type: String, trim: true }, // HSN code for GST reports
  unit: { type: String, default: 'pcs', trim: true },
  costPrice: { type: Number, required: true, min: 0 }, // purchase price (excl. GST) — internal only, never shown to customers
  sellingPrice: { type: Number, required: true, min: 0 },
  stock: { type: Number, default: 0, min: 0 },
  lowStockAt: { type: Number, default: 5, min: 0 },
  gst: ref('Gst'),
}, { timestamps: true }));

export const Service = model('Service', new Schema({
  name: { type: String, required: true, trim: true }, sacCode: { type: String, trim: true }, description: { type: String, trim: true },
  unit: { type: String, default: 'job', trim: true }, price: { type: Number, required: true, min: 0 },
  costPrice: { type: Number, default: 0, min: 0 }, // optional: your own cost per unit (e.g. labour) — internal only
  gst: ref('Gst'),
}, { timestamps: true }));

export const StockEntry = model('StockEntry', new Schema({
  product: ref('Product'), qty: { type: Number, required: true }, type: { type: String, enum: ['in', 'out'], required: true }, note: String,
}, { timestamps: true }));
StockEntry.schema.index({ createdAt: -1 }); // history list is newest-first

export const Customer = model('Customer', new Schema({
  name: { type: String, required: true, trim: true }, phone: { type: String, trim: true }, email: { type: String, trim: true },
  gstin: { type: String, uppercase: true, trim: true }, address: { type: String, trim: true },
  // taken from the GSTIN / GST records when the details were fetched
  legalName: String, tradeName: String, gstStatus: String, taxpayerType: String, constitution: String, registeredOn: String, stateCode: String, state: String, pan: String,
}, { timestamps: true }));

/** Cached GSTIN lookups (a lookup can cost money, so the same GSTIN is fetched at most once a month). */
export const GstinCache = model('GstinCache', new Schema({ _id: String, data: Object, fetchedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 } }));

export const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));

const line = new Schema({
  kind: String, product: ref('Product'), service: ref('Service'), hsn: String, description: String, name: String, unit: String, qty: Number, // kind: 'product' (default) | 'service' (no stock)
  cost: Number, price: Number, gstRate: Number, gross: Number, discount: Number, taxable: Number, gstAmt: Number, total: Number, profit: Number, // cost = line total cost (internal)
}, { _id: false });

const billSchema = new Schema({
  invoiceNo: { type: Number, unique: true }, // internal running id
  invoiceNumber: { type: String, unique: true, sparse: true }, fy: String, serial: Number, // printed GST bill no., e.g. GST/2026-27/350 (older bills have none)
  token: { type: String, unique: true },
  // Snapshot at billing time: 'walkin' (anonymous) or 'registered' (permanent / GST customer)
  customer: { kind: { type: String, enum: ['walkin', 'registered'], default: 'walkin' }, customerId: ref('Customer'), name: String, phone: String, gstin: String, address: String },
  paymentMode: { type: String, enum: ['cash', 'upi', 'card'], default: 'cash' },
  pricesIncludeGst: Boolean,
  items: [line],
  subtotal: Number, gstTotal: Number, total: Number, costTotal: Number, profit: Number,
  discountType: String, discountValue: Number, discount: Number, grossTotal: Number, // bill-level discount (amount reduces what customer pays)
  // Payments: a bill can be paid in full, in part, or not yet. Older bills have no paymentStatus and count as fully paid.
  payments: [{ amount: Number, mode: { type: String, enum: ['cash', 'upi', 'card'] }, note: String, at: Date }],
  amountPaid: Number, balance: Number, paymentStatus: { type: String, enum: ['paid', 'partial', 'pending'] },
  editedAt: Date,
}, { timestamps: true });
// Reports, the Bills list and customer totals all read bills by date / balance / customer — keep them fast with many bills
billSchema.index({ createdAt: -1 });
billSchema.index({ balance: 1 }, { partialFilterExpression: { balance: { $gt: 0 } } });
billSchema.index({ 'customer.customerId': 1 });
export const Bill = model('Bill', billSchema);
