#!/usr/bin/env bash
# درسیار — استقرار کامل روی Render.com (وب‌سرویس رایگان + PostgreSQL)
# پیش‌نیاز: RENDER_API_KEY و REPO_URL (ریپوی عمومی گیت‌هاب)
# امنیت: هیچ مقدار محرمانه‌ای چاپ نمی‌شود.
set -euo pipefail

: "${RENDER_API_KEY:?متغیر RENDER_API_KEY تنظیم نشده}"
: "${REPO_URL:?متغیر REPO_URL تنظیم نشده (مثلاً https://github.com/Mehdiakvar/darsyar)}"
OWNER_ID="${OWNER_ID:-tea-da9gnoss728c73dnkle0}"
REGION="${REGION:-frankfurt}"
API="https://api.render.com/v1"
NAME="${SERVICE_NAME:-darsyar}"
DB_NAME="${DB_NAME:-darsyar-db}"

auth() { echo "-H"; echo "Authorization: Bearer $RENDER_API_KEY"; }

echo "==> ۱/۴ ساخت دیتابیس PostgreSQL (رایگان، $REGION)…"
PG_RESP=$(curl -s -w '\n%{http_code}' -X POST "$API/postgres" -H "Authorization: Bearer $RENDER_API_KEY" -H 'Content-Type: application/json' -H 'Accept: application/json' -d @- <<EOF
{"name":"$DB_NAME","ownerId":"$OWNER_ID","plan":"free","region":"$REGION","version":"16","databaseName":"darsyar","databaseUser":"darsyar_user"}
EOF
)
PG_CODE=$(echo "$PG_RESP" | tail -1)
PG_BODY=$(echo "$PG_RESP" | sed '$d')
if [ "$PG_CODE" != "201" ] && [ "$PG_CODE" != "200" ]; then
  echo "خطا در ساخت دیتابیس (HTTP $PG_CODE):"
  echo "$PG_BODY" | head -c 400; echo
  if echo "$PG_BODY" | grep -q "free tier database"; then
    echo ""
    echo ">> سهمیهٔ دیتابیس رایگان این workspace پر است (فقط یکی مجاز است)."
    echo ">> گزینه‌ها: (۱) آزادسازی سهمیه از داشبورد رندر  (۲) پذیرش پلن استارتر (~۶\$/ماه)  (۳) دیتابیس خارجی (Neon/Supabase) و پاس DATABASE_URL به‌صورت env سرویس."
  fi
  exit 1
fi
DB_ID=$(echo "$PG_BODY" | jq -r '.id')
echo "دیتابیس ساخته شد: $DB_ID — در انتظار آماده‌شدن…"
for i in $(seq 1 60); do
  ST=$(curl -s -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$API/postgres/$DB_ID" | jq -r '.status // empty')
  [ "$ST" = "available" ] && break
  sleep 10
done
[ "$ST" = "available" ] || { echo "دیتابیس آماده نشد (آخرین وضعیت: $ST)"; exit 1; }
echo "دیتابیس آماده است."

echo "==> ۲/۴ دریافت رشتهٔ اتصال داخلی…"
DBURL=$(curl -s -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$API/postgres/$DB_ID/connection-info" | jq -r '.. | .internalConnectionString? // empty' | head -1)
[ -n "$DBURL" ] || { echo "رشتهٔ اتصال داخلی پیدا نشد"; exit 1; }
echo "رشتهٔ اتصال دریافت شد (نمایش داده نمی‌شود)."

echo "==> ۳/۴ ساخت سرویس وب…"
for SUFFIX in "" "-app" "-study" "-pwa" "-1"; do
  SVC_NAME="$NAME$SUFFIX"
  SVC_PAYLOAD=$(jq -n --arg name "$SVC_NAME" --arg owner "$OWNER_ID" --arg repo "$REPO_URL" --arg db "$DBURL" '{
    type: "web_service", name: $name, ownerId: $owner, repo: $repo, branch: "main",
    autoDeployTrigger: "commit",
    serviceDetails: {
      runtime: "node", plan: "free", region: "frankfurt",
      buildCommand: "npm install && npm --prefix client install --include=dev && npm --prefix client run build",
      startCommand: "node server/index.js", healthCheckPath: "/api/health"
    },
    envVars: [
      {key: "DATABASE_URL", value: $db},
      {key: "SESSION_SECRET", generateValue: true},
      {key: "NODE_VERSION", value: "20"}
    ]
  }')
  SVC_RESP=$(curl -s -w '\n%{http_code}' -X POST "$API/services" -H "Authorization: Bearer $RENDER_API_KEY" -H 'Content-Type: application/json' -H 'Accept: application/json' -d "$SVC_PAYLOAD")
  SVC_CODE=$(echo "$SVC_RESP" | tail -1)
  SVC_BODY=$(echo "$SVC_RESP" | sed '$d')
  if [ "$SVC_CODE" = "201" ] || [ "$SVC_CODE" = "200" ]; then break; fi
  echo "نام $SVC_NAME رد شد ($SVC_CODE) — تلاش با نام بعدی…"
done
[ "$SVC_CODE" = "201" ] || [ "$SVC_CODE" = "200" ] || { echo "خطا در ساخت سرویس: $(echo "$SVC_BODY" | head -c 400)"; exit 1; }
SVC_ID=$(echo "$SVC_BODY" | jq -r '.id')
echo "سرویس ساخته شد: $SVC_ID"

echo "==> ۴/۴ انتظار برای دیپلوی…"
for i in $(seq 1 60); do
  sleep 15
  DST=$(curl -s -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$API/services/$SVC_ID/deploys" | jq -r '.[0].status // empty')
  echo "  وضعیت: $DST"
  [ "$DST" = "live" ] && break
  [ "$DST" = "build_failed" ] && { echo "بیلد ناموفق! لاگ‌ها را در داشبورد ببینید."; exit 1; }
done
[ "$DST" = "live" ] || { echo "مهلت انتظار تمام شد (آخرین وضعیت: $DST)"; exit 1; }

URL=$(curl -s -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$API/services/$SVC_ID" | jq -r '.serviceDetails.url // empty')
echo ""
echo "=============================================="
echo "✅ درسیار زنده است: $URL"
echo "   سلامت: $URL/api/health"
echo "=============================================="
