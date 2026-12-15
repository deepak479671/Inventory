# Inventory & Billing (React + Node + MongoDB)

## Run (development)
1. `npm run install:all`
2. `server/.env` me MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD set karo (`.env.example` dekho).
3. Terminal 1: `cd server && npm run dev`   (API: 5000)
4. Terminal 2: `cd client && npm run dev`   (App: 5173)

## Production (single server)
`npm run build` -> `npm start`. Express built client serve karta hai, aur `/b/<token>` customer links bina extra config ke chalte hain.

## Flow
Admin (shop details, GST rates, "prices include GST", theme colour) -> Products (MRP + selling price + GST) -> Stock -> New Bill -> Bills (print / WhatsApp / link) -> Dashboard (daily / monthly).

## Structure
server/src: config, middleware (auth, errors), models, calc (GST maths), routes/{auth,settings,inventory,billing,reports}
client/src: pages/, components/ (ui, Invoice), context/ (settings + toasts), lib/ (calc, format, theme)

## Theme
- Admin -> Global theme: Standard, Secondary, Background, Text colour (ya ready palette, Midnight = dark). Baaki shades (hover, soft, muted, border) apne aap nikalte hain.

## Customers
- Walk-in: koi registration nahi, New Bill me sirf (optional) naam/phone.
- Registered (GST): Customers page se (ya New Bill me "New registered customer") banao — name, GSTIN (validated), phone, address. Bill par "TAX INVOICE" + customer GSTIN/address aata hai. Customers page par har customer ke bills aur total billed dikhte hain.

## Cost price & profit
- Product me "Purchase price (cost)" aur "Selling price" — selling price cost se zyada ya kam kuch bhi ho sakta hai. Cost sirf admin ko dikhta hai, bill/public link par kabhi nahi.
- New Bill me har item ka Rate edit kar sakte ho (discount ke liye); profit aur "max discount" live dikhta hai, cost se neeche jaaye to red warning.
- Dashboard (daily/monthly): Sales, Invested (cost of items sold), Net profit, Margin, aur Stock in hand ki value. Cost price ko GST ke bina maana gaya hai.

## Edit / delete
- Bills: list ya bill page se Edit (items, rate, customer, payment) aur Delete. Edit me stock sirf difference se adjust hota hai; delete par items wapas stock me jaate hain. Purane bill ka GST rate aur cost jaisa tha waisa hi rehta hai.
- GST slabs: Admin me edit (naam/rate) aur delete. Rate badalne se purane bills nahi badalte. Product me use ho raha ho to delete karte waqt confirm poochta hai aur un products ko "No GST" kar deta hai.

## Discount & mobile
- New Bill me Discount (₹ ya %) — customer ke payable amount se kam hota hai; GST aur profit lines ke hisaab se apne aap adjust hote hain. Invoice par Sub-total, Discount, Taxable value, CGST/SGST, Grand Total dikhte hain.
- Mobile: menu drawer, 2-column product tiles, sticky "Review bill" bar, cart rows touch-friendly, tables card-style me.

## GST Reports
- Sidebar -> GST Reports: period chuno (this/last month, quarter, financial year, custom) -> summary, rate-wise, B2B, B2C, HSN.
- "Download Excel" (7 sheets: Summary, Rate-wise, B2B Invoices, B2C Summary, HSN Summary, All Invoices, Invoice Lines), "Share with CA" (phone par share sheet), "Print / PDF".
- Customer ka GSTIN dusre state ka ho to bill/report me IGST, warna CGST+SGST. Shop GSTIN Admin me daalna zaroori hai.
- Products me HSN code, services me SAC code bharo (HSN summary ke liye).

## Bill numbering & item description
- Bill number GST format me: `PREFIX/2026-27/350`. Admin -> "Bill numbering" me prefix aur "Next bill number" set karo (jaise paper par 349 tak bill bane the to 350 daalo). Series har 1 April ko 1 se shuru hoti hai; number aage badh sakta hai, peeche nahi (duplicate se bachne ke liye).
- New Bill me har item ke neeche "Description" box hai (serial no., warranty…) — wo bill par item ke neeche chhapta hai.
- Product images ab software me nahi hain. Purane database se image data hatana ho: `db.products.updateMany({}, {$unset: {imageData: "", imageType: "", imageV: ""}})`

## Payments (Paid / Partial / Pending)
- New Bill me Paid, Partial (abhi kitna mila) ya Pending (udhaar). Pending/partial me customer ka naam ya phone (ya registered customer) zaroori hai.
- Bill page ke "Payments" card se baad me payment receive karo (instalments), "Mark fully paid", ya galat entry hatao.
- Bills list me Status filter aur Due column; Customers me Due column/filter; Dashboard me "Pending payments" (customer-wise).
- GST bill ki date par lagta hai, payment ki date par nahi — isliye GST report pending bills ko bhi gino.
- Purane bills (payment tracking se pehle ke) fully paid maane jaate hain.

## Bank & UPI details on the bill
- Admin -> "Bank & UPI details": account holder, bank, account no., IFSC, branch, account type, UPI ID. Ye har bill par chhapta hai (aur customer ke public link par bhi).
- UPI ID bhara ho aur bill me balance due ho to bill par us **exact due amount ka UPI QR** chhapta hai (scan karte hi amount bhar jata hai). Part payment hone par QR sirf bacha hua amount maangta hai.
- "Print only when a balance is due" on karo to details sirf udhaar wale bills par aayengi.
- Naya package: `qrcode` (client) — `npm install` dobara chalana.

## v17 — kya naya hai
- GST report ab kitne bhi bills par sahi chalti hai (pehle 20,000 par kat jati thi): bills ek-ek karke padhe jaate hain, Excel stream hota hai (poore saal ke 1.8 lakh bills par bhi ~220 MB memory). Bills/StockEntry par zaroori indexes lage.
- Har page ka apna address (#products, #bills/<id>): refresh karne par usi page par rehte ho, Back/Forward chalta hai.
- Adhoora New Bill refresh/tab band hone par bhi bacha rehta hai ("Clear bill" se hatao). Logout par hat jata hai.
- GSTIN daalte hi check-digit, state aur PAN dikhta hai. Name/address/status apne aap bhar jaye iske liye server/.env me GST_LOOKUP_* bharo (server/.env.example dekho) — koi bhi JSON GST lookup service jud sakti hai. Bina uske bhi sab chalta hai.

## Test data (seed)
`cd server && npm run seed -- --dry-run` — 1000 products / 1000 customers / 1000 bills ka consistent test data. Atlas par kaise daalna hai: `server/scripts/SEED.md`.
