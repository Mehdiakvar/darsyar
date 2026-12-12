# درسیار 📚

**دستیار مطالعهٔ همهٔ رشته‌ها برای دانشجویان** — بدون هوش مصنوعی؛ فقط ریاضیات و روش‌های آموزشی اثبات‌شده.

> PWA فارسی (RTL، موبایل-اول) + Node.js + Express + PostgreSQL

## ماژول‌ها

| # | ماژول | روش |
|---|-------|-----|
| ۱ | زمان‌بند امتحان | `سهمیه = ⌈درس‌های باقی‌مانده ÷ (روزتاامتحان − بافر − تعطیلات)⌉` — بازتوازن خودکار (هر درخواست + نیمه‌شب) |
| ۲ | فضای مطالعهٔ فعال | سه‌پنلی: منبع (PDF/یادداشت) ۷۰٪ + یادداشت کرنل ۳۰٪ + جمع‌بندی ۳۰۰نویسه‌ای؛ پوشاندن اطلاعات روی PDF با جعبه‌های درصدی |
| ۳ | مرور فاصله‌دار | الگوریتم SM-2 (q: دوباره=۰، سخت=۳، خوب=۴، آسان=۵) |
| ۴ | چالش برگه سفید | روش فاینمن: منابع قفل، ۵ دقیقه، مقایسه، خودارزیابی چراغی 🔴🟡🟢 |
| ۵ | انگیزش | XP (۲/دقیقهٔ تمرکز، **۱۰/هر صفحهٔ PDF با جمع‌بندی**، ۳/مرور کارت، ۲۵/برگهٔ سفید)، استریک روزانه، یخِ نجات |

## ساختار

```
server/           بک‌اند (Express + PostgreSQL)
  lib/            auth، date (تهران)، planner (فرمول سهمیه)، sm2، xp، rollover (نیمه‌شب)، guard
  routes/         auth، courses(+chapters)، documents(+boxes+proxy)، flashcards، blanksheets، study، shop، dashboard
  schema.sql      اسکیمای ۸ جدول + ایندکس‌ها (+ مهاجرت ایمن)
client/           فرانت‌اند (React 18 + Vite + Tailwind + PWA)
scripts/
  midnight.js     اسکریپت Cron نیمه‌شب (۰۰:۰۰ تهران = ۲۰:۳۰ UTC)
  test-logic.js   ۱۳ تست منطق خالص (SM-2، زمان‌بند، تاریخ)
  integration-test.js  ۶۵ تست یکپارچگی API (احراز هویت تا حذف آبشاری)
  seed-demo.js    دادهٔ نمونه (demo@darsyar.app / demo1234)
  render-deploy.sh  استقرار کامل روی Render.com با API
```

## اجرای محلی

```bash
npm install && npm run build:client
DATABASE_URL=postgres://... npm start        # http://localhost:3000
npm test                                     # تست‌های منطق
BASE_URL=http://localhost:3000 npm run test:api
npm run seed                                 # حساب و دادهٔ نمونه
```

## متغیرهای محیطی

| کلید | توضیح |
|------|-------|
| `DATABASE_URL` | رشتهٔ اتصال PostgreSQL (داخلی رندر) |
| `SESSION_SECRET` | کلید امضای توکن (با generateValue رندر) |
| `NODE_VERSION` | ۲۰ |

## استقرار روی Render

سرویس وب (رایگان) + PostgreSQL (رایگان) با اسکریپت:

```bash
RENDER_API_KEY=rnd_...  REPO_URL=https://github.com/Mehdiakvar/darsyar  bash scripts/render-deploy.sh
```

- Build: `npm install && npm --prefix client install --include=dev && npm --prefix client run build`
- Start: `node server/index.js` — Health: `/api/health`
- منطق نیمه‌شب (استریک/فریز) علاوه بر Cron، به‌صورت تنبل در `GET /api/me` و `/api/dashboard` اجرا می‌شود؛ یعنی حتی بدون Cron هیچ‌چیز از دست نمی‌رود.
- Cron رندر (اختیاری، پلن استارتر ~۱$/ماه): `30 20 * * *` → `node scripts/midnight.js`

### نکته‌های پلن رایگان رندر
- سرویس وب رایگان پس از ۱۵ دقیقه بی‌کاری می‌خوابد (~۳۰-۶۰ثانیه بیدار شدن).
- دیتابیس رایگان رندر **۳۰ روز** پس از ساخت منقضی می‌شود (قابل ارتقا).
- هر workspace فقط **یک** دیتابیس رایگان دارد.
