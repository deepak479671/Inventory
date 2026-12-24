import { Router } from "express";
import { Shop, Gst, Product, Service, Counter } from "../models.js";
import { fyCounter, fyOf, invoiceLabel, PREFIX_RE } from "../invoiceNo.js";
import { HttpError, pick, wrap } from "../middleware.js";

export const getShop = () =>
  Shop.findOneAndUpdate(
    {},
    { $setOnInsert: { name: "My Shop" } },
    { upsert: true, new: true },
  );
const router = Router();

router.get(
  "/shop",
  wrap(async (_req, res) => res.json(await getShop())),
);
const BANK_KEYS = [
  "accountHolder",
  "bankName",
  "accountNumber",
  "ifsc",
  "branch",
  "accountType",
  "upiId",
];
/** Trims and checks the bank / UPI details that get printed on bills. Every field is optional. */
export function cleanBank(b = {}) {
  const out = {};
  for (const k of BANK_KEYS)
    if (b[k] !== undefined) out[k] = String(b[k]).trim().slice(0, 80);
  if (out.accountNumber !== undefined)
    out.accountNumber = out.accountNumber.replace(/[\s-]/g, "");
  if (out.ifsc !== undefined) out.ifsc = out.ifsc.toUpperCase();
  if (out.upiId !== undefined) out.upiId = out.upiId.toLowerCase();
  if (out.accountNumber && !/^\d{6,20}$/.test(out.accountNumber))
    throw new HttpError(400, "Account number should be 6 to 20 digits");
  if (out.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(out.ifsc))
    throw new HttpError(
      400,
      "IFSC should look like HDFC0001234 (4 letters, a zero, then 6 letters or digits)",
    );
  if (out.upiId && !/^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,63}$/.test(out.upiId))
    throw new HttpError(400, "UPI ID should look like name@bank");
  return out;
}

router.put(
  "/shop",
  wrap(async (req, res) => {
    const data = {
      ...pick(req.body, [
        "name",
        "address",
        "phone",
        "email",
        "gstin",
        "footer",
        "pricesIncludeGst",
      ]),
      ...cleanBank(req.body),
    };
    if (req.body.bankOnlyWhenDue !== undefined)
      data.bankOnlyWhenDue = !!req.body.bankOnlyWhenDue;
    for (const k of ["primary", "secondary", "background", "text"])
      if (req.body.theme?.[k]) data[`theme.${k}`] = req.body.theme[k];
    await getShop();
    res.json(
      await Shop.findOneAndUpdate(
        {},
        { $set: data },
        { new: true, runValidators: true },
      ),
    );
  }),
);

// Bill numbering: PREFIX/FY/serial. The serial restarts at 1 every financial year; the admin can move it forward
// (e.g. to continue from bills written by hand before using this software) but never back, so numbers can't repeat.
async function numbering() {
  const shop = await getShop(),
    fy = fyOf(),
    last = (await Counter.findById(fyCounter(fy)))?.seq || 0,
    prefix = shop.invoicePrefix || "GST";
  return {
    prefix,
    fy,
    lastIssued: last,
    next: last + 1,
    lastBill: last ? invoiceLabel(prefix, last) : "",
    nextBill: invoiceLabel(prefix, last + 1),
  };
}
router.get(
  "/numbering",
  wrap(async (_req, res) => res.json(await numbering())),
);
router.put(
  "/numbering",
  wrap(async (req, res) => {
    const prefix = String(req.body.prefix ?? "")
        .trim()
        .toUpperCase(),
      next = Math.floor(Number(req.body.next));
    if (!PREFIX_RE.test(prefix))
      throw new HttpError(
        400,
        'Prefix can use letters, numbers and "-" only (max 12 characters, no "/")',
      );
    if (!(next >= 1))
      throw new HttpError(400, "Next bill number must be 1 or more");
    const cur = await numbering();
    if (next < cur.next)
      throw new HttpError(
        400,
        `Next bill number cannot be lower than ${cur.next} — ${cur.lastBill} has already been issued`,
      );
    await Counter.updateOne(
      { _id: fyCounter(cur.fy) },
      { $set: { seq: next - 1 } },
      { upsert: true },
    );
    await Shop.updateOne({}, { $set: { invoicePrefix: prefix } });
    res.json(await numbering());
  }),
);

function parseGst(b) {
  const name = b.name?.trim(),
    rate = Number(b.rate);
  if (!name || !(rate >= 0 && rate <= 100))
    throw new HttpError(400, "Valid name and rate (0-100) required");
  return { name, rate };
}
router.get(
  "/gst",
  wrap(async (_req, res) => res.json(await Gst.find().sort("rate"))),
);
router.post(
  "/gst",
  wrap(async (req, res) =>
    res.status(201).json(await Gst.create(parseGst(req.body))),
  ),
);
// Past bills keep the GST rate they were created with, so editing a slab only affects future billing.
router.put(
  "/gst/:id",
  wrap(async (req, res) => {
    const g = await Gst.findByIdAndUpdate(req.params.id, parseGst(req.body), {
      new: true,
    });
    if (!g) throw new HttpError(404, "GST rate not found");
    res.json(g);
  }),
);
router.delete(
  "/gst/:id",
  wrap(async (req, res) => {
    const used =
      (await Product.countDocuments({ gst: req.params.id })) +
      (await Service.countDocuments({ gst: req.params.id }));
    if (used && req.query.force !== "1")
      throw new HttpError(
        409,
        `This GST rate is used by ${used} product${used > 1 ? "s" : ""}/service${used > 1 ? "s" : ""}`,
      );
    if (used)
      await Promise.all(
        [Product, Service].map((M) =>
          M.updateMany({ gst: req.params.id }, { $set: { gst: null } }),
        ),
      );
    await Gst.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  }),
);
export default router;
