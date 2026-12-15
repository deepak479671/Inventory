# Deploy guide — GitHub + MongoDB Atlas + Render (server) + Vercel (client)

Order matters: Atlas -> Render -> Vercel -> wapas Render me CLIENT_ORIGIN.

## 0. Secret banao (ek baar)
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
Output ko JWT_SECRET me use karna. ADMIN_PASSWORD bhi strong rakho (ye hi login password hai).

## 1. GitHub
    cd inventory            # project root (jisme client/ aur server/ hain)
    git init
    git add .
    git status              # CHECK: .env file list me nahi honi chahiye
    git commit -m "Inventory & billing app"
    git branch -M main
    git remote add origin https://github.com/<username>/<repo>.git
    git push -u origin main
GitHub par pehle empty repo banao (Private rakhna better hai).

## 2. MongoDB Atlas (database)
1. cloud.mongodb.com -> New Project -> Create cluster -> **Free** tier -> region India/Singapore (Mumbai/Singapore jo free me mile).
2. Security -> Database Access -> Add user (username + strong password). Password me special character (@ : / ?) ho to URL-encode karna padega, isliye letters+digits rakhna aasan hai.
3. Security -> Network Access -> Add IP Address -> **Allow access from anywhere (0.0.0.0/0)**. Render free ka fixed IP nahi hota, isliye ye zaroori hai.
4. Cluster -> Connect -> Drivers -> connection string copy karo aur database ka naam daalo:
       mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/inventory?retryWrites=true&w=majority

## 3. Render (server)
1. render.com -> New -> **Web Service** -> GitHub repo chuno.
2. Settings:  Root Directory = `server`   |  Build Command = `npm install`  |  Start Command = `npm start`  |  Instance Type = **Free**
3. Environment Variables:
       MONGO_URI       = (Atlas connection string)
       JWT_SECRET      = (step 0 wali value)
       ADMIN_EMAIL     = tumhara login email
       ADMIN_PASSWORD  = strong password
       CLIENT_ORIGIN   = (abhi khaali ya https://placeholder.vercel.app, Vercel ke baad update karenge)
4. Advanced -> Health Check Path = `/api/health`
5. Deploy. URL milega: https://<name>.onrender.com  -> browser me `/api/health` kholo, `{"ok":true}` aana chahiye.

## 4. Vercel (client)
1. vercel.com -> Add New Project -> same GitHub repo import.
2. Root Directory = `client`  (Framework Vite apne aap detect hoga; build `npm run build`, output `dist`).
3. Environment Variables:  `VITE_API_URL` = https://<name>.onrender.com   (aakhir me slash nahi)
4. Deploy. URL milega: https://<project>.vercel.app
   (VITE_API_URL build ke time bakes hota hai — badalne par Redeploy karna padega.)

## 5. Dono ko jodo
Render -> Environment -> `CLIENT_ORIGIN` = https://<project>.vercel.app  (multiple ho to comma se: a.vercel.app,shop.mydomain.com; slash nahi). Save -> Render redeploy karega.

## 6. Test
- Vercel URL kholo -> login (ADMIN_EMAIL / ADMIN_PASSWORD) -> Admin me shop details bharo.
- Product, bill, aur bill ka WhatsApp/public link (`/b/...`) kholkar dekho.

## Free plan ki baatein
- Render free server 15 min idle rehne par so jata hai; pehli request par ~1 minute lag sakta hai (login "slow" lagega). Pehle se 1-2 baar kholkar jaga do ya paid plan lo.
- Atlas free: 512 MB storage, 100 operations/sec. Apna backup khud lete raho (Atlas -> export ya `mongodump`).
- Update karna: code badlo -> `git push` -> Render aur Vercel apne aap redeploy karte hain.

## Problems
- Browser console me "CORS error": Render me CLIENT_ORIGIN galat/slash ke saath. Exact Vercel URL daalo.
- Login "Network Error": Render so raha hai (30-60 sec ruko) ya VITE_API_URL galat; badalne ke baad Vercel redeploy.
- `/b/<token>` link par 404: client/vercel.json repo me hona chahiye (SPA rewrite).
- Render logs me Mongo connect fail: Atlas Network Access me 0.0.0.0/0, ya password me special character.
