# راهنمای آماده‌سازی Staging و استقرار — HAGHI STUDIO

> این راهنما وضعیت Staging واقعی HAGHI STUDIO و گام‌های کنترل‌شده بعدی را ثبت می‌کند. Render و Neon فقط برای آزمایش مستقل‌اند؛ هیچ دستور این سند مجوز انتشار Production یا فعال‌سازی رزرو عمومی نیست. هیچ دستور این سند نباید روی Worker قدیمی Cloudflare اجرا شود.

## 1. وضعیت و مرزهای ایمنی

- برنامه با خروجی مستقل Nitro از نوع node_server و Node.js اجرا می‌شود.
- Staging واقعی ایجاد شده است: Render Free service با نام haghi-studio-staging در Frankfurt، URL https://haghi-studio-staging.onrender.com؛ Neon Free project با نام haghi-studio-staging در aws-eu-central-1، PostgreSQL 17، database haghi_studio و role برنامه haghi_app.
- منابع فوق مستقل از پروژه‌های قبلی دموی نور هستند. از پروژه‌ها یا دیتابیس‌های قدیمی استفاده نکنید و آن‌ها را تغییر ندهید.
- هر پنج migration و seed تأییدشده روی Neon Staging اجرا شده‌اند. داده پایه: ۲ آرایشگر، ۷ خدمت، ۱۴ ردیف ساعات کاری و ۱۴ رابطه خدمات. هیچ حساب مدیریتی یا رزروی وجود ندارد.
- Render auto-deploy خاموش است؛ نسخه فعلی commit 2f8e785c9b6d3247c3de5bd7a4fb7ac8ec60a4d6 است. Deploy بعدی فقط پس از CI موفق و با اقدام کنترل‌شده انجام شود.
- PUBLIC_BOOKING_ENABLED=false و SEO_INDEXING_ENABLED=false باقی بمانند. رزرو عمومی باید بسته و ایندکس‌شدن موتورهای جست‌وجو تا زمان انتشار Production غیرفعال باشد.
- APP_PUBLIC_ORIGIN روی origin اختصاصی Staging تنظیم شده است. TLS از طریق URL عمومی Render برقرار است؛ مرز اعتماد proxy هنوز برای استفاده از IP forwarding headers تأیید نشده است.
- Render Free و Neon Free فقط برای Staging کم‌ترافیک‌اند؛ Render می‌خوابد و Neon سهمیه مصرف دارد. هیچ‌کدام مقصد Production نیستند.
- هاست ایرانی، دامنه، دیتابیس Production و سرویس پولی انتخاب یا ایجاد نشده‌اند.
- Worker قدیمی Cloudflare مستقل است و نباید تغییر کند.
- هیچ Deploy Production، DNS change، خرید یا فعال‌سازی سرویس پولی، ساخت حساب مدیریتی واقعی یا فعال‌سازی رزرو عمومی بدون مجوز جداگانه مالک انجام نشود.


## 2. متغیرهای محیطی

مقادیر واقعی باید در Secret Manager یا تنظیمات محرمانه میزبان ذخیره شوند؛ آن‌ها را در Git، فایل قابل انتشار، Issue، log یا پیام عمومی قرار ندهید.

| متغیر | کاربرد و قاعده |
|---|---|
| `DATABASE_URL` | اتصال PostgreSQL مخصوص همین محیط؛ Staging و Production باید دیتابیس و credential جدا داشته باشند. |
| `DB_POOL_MAX` | اختیاری؛ پیش‌فرض 5 و مقدار مجاز 1 تا 20 است. مقدار را با سقف اتصال دیتابیس و تعداد replicaها هماهنگ کنید. |
| `BOOKING_RATE_LIMIT_SECRET` | راز مستقل و تصادفی با حداقل 32 کاراکتر؛ برای rate limit رزرو. |
| `ADMIN_AUTH_RATE_LIMIT_SECRET` | راز مستقل و تصادفی با حداقل 32 کاراکتر؛ با راز رزرو یکی نباشد. |
| `ADMIN_MFA_ENCRYPTION_KEY` | کلید Base64 که پس از decode دقیقاً 32 بایت باشد؛ برای رمزنگاری MFA. |
| `APP_PUBLIC_ORIGIN` | origin دقیق همان محیط، شامل scheme و host و بدون مسیر؛ مثلاً origin اختصاصی Staging. |
| `PORT` یا `NITRO_PORT` | پورت listener؛ پیش‌فرض 3000. پورت عمومی باید فقط از reverse proxy امن ارائه شود. |
| `PUBLIC_BOOKING_ENABLED` | پیش‌فرض خاموش؛ مقدار `true` فقط برای آزمون رزرو کنترل‌شده و پس از تأیید مجاز است. در Staging فعلی `false` است. |
| `SEO_INDEXING_ENABLED` | فقط مقدار دقیق `true` اجازه ایندکس‌شدن می‌دهد؛ در غیر این صورت `X-Robots-Tag: noindex, nofollow` افزوده می‌شود. در Staging فعلی `false` است و پیش‌فرض امن نیز غیرفعال است. |

برای تولید هر راز 32 بایتی مستقل می‌توان در ترمینال امن از `openssl rand -base64 32` استفاده کرد. خروجی هر بار فقط برای یک متغیر استفاده شود. کلید MFA را پس از راه‌اندازی و ایجاد حساب‌ها گم نکنید؛ تعویض آن بدون برنامه مهاجرت/بازیابی می‌تواند دسترسی به secretهای MFA ذخیره‌شده را مختل کند. مقدار کلید یا خروجی دستور را در مخزن ثبت نکنید.

## 3. وضعیت Provisioning و ترتیب اجرای مجدد

منابع Staging موجودند؛ دوباره پروژه یا سرویس نسازید.
1. سرویس Render haghi-studio-staging و پروژه Neon haghi-studio-staging همان منابع اختصاصی این پروژه‌اند. منابع دموی نور جدا هستند و نباید به آن‌ها دست زده شود.
2. دیتابیس haghi_studio با role haghi_app متصل است. migrationهای 001 تا 005 و seed 001_verified_business.sql اجرا شده‌اند؛ اجرای مجدد migration باید از scripts/migrate.mjs استفاده کند تا نسخه‌های اعمال‌شده skip شوند.
3. Render با build command bun install --frozen-lockfile && bun run build و start command node .output/server/index.mjs اجرا می‌شود. auto-deploy خاموش است.
4. متغیرهای Staging در Render تنظیم شده‌اند: DATABASE_URL، BOOKING_RATE_LIMIT_SECRET، ADMIN_AUTH_RATE_LIMIT_SECRET، ADMIN_MFA_ENCRYPTION_KEY، APP_PUBLIC_ORIGIN، PUBLIC_BOOKING_ENABLED=false، SEO_INDEXING_ENABLED=false و NODE_ENV=production. مقادیر secretها را افشا یا در اسناد کپی نکنید.
5. برای هر تغییر کد، ابتدا CI روی commit موردنظر باید موفق شود؛ سپس فقط Staging Deploy شود. هیچ deploy یا تغییر Cloudflare Worker قدیمی انجام نشود.
6. provisioning حساب‌های مدیریتی هنوز اجرا نشده است. Render Free دسترسی SSH/TTY تعاملی ندارد؛ پیش از ساخت حساب مالک، مسیر امن از دستگاه مورد اعتماد با اتصال مستقیم امن به دیتابیس بررسی شود. حساب‌ها را در CI یا job غیرتعاملی نسازید.
7. PUBLIC_BOOKING_ENABLED و SEO_INDEXING_ENABLED تا زمان تصمیم جداگانه مالک برای Production به true تغییر نکنند.


## 4. آزمون‌های پس از استقرار Staging

### اجرای تست smoke مستقل

اسکریپت `scripts/staging-smoke.mjs` با فرمان زیر، origin محیط را بررسی می‌کند:

`STAGING_BASE_URL=https://<staging-origin> bun run staging:smoke`

- برای محیط واقعی HTTPS الزامی است؛ HTTP فقط برای localhost مجاز است.
- تست صفحه اصلی و `lang="fa-IR" dir="rtl"`، سلامت دیتابیس از `/api/health`، هدرهای امنیتی و بسته‌بودن APIهای `POST /api/bookings` و `POST /api/bookings/cancel` را بررسی می‌کند.
- پاسخ مورد انتظار برای دو endpoint رزرو: HTTP 503، کد `PUBLIC_BOOKING_DISABLED`، هدر `Cache-Control: no-store` و `Retry-After: 3600`.
- تست فقط GET و POST خالی می‌فرستد و رزرو یا داده مشتری ایجاد/تغییر نمی‌دهد. این تست در CI روی Node server مستقل با رزرو عمومی خاموش اجرا شده است. اجرای PR #110 با run `51154486935` (run #953)، اجرای main با run `51274086875` (run #958)، اجرای PR #111 با run `51274553913` (run #959) و اجرای main پس از ادغام PR #111 با run `51276522619` (run #960)، CI مربوط به PR #112 با run `51283726988` (run #961) و اجرای main پس از ادغام PR #112 با run `51284994937` (run #962) همگی موفق بوده‌اند. نتیجه CI جایگزین آزمون عملیاتی روی Staging واقعی نیست.



- نتیجه Staging واقعی در ۲۴ دسامبر ۲۰۲۶: صفحه اصلی با عنوان فارسی HAGHI STUDIO و lang="fa-IR" dir="rtl" دریافت شد؛ GET /api/health پاسخ {"status":"ok","database":"connected"} داد؛ GET /api/booking/availability با پاسخ HTTP 503 رد شد که با خاموش‌بودن رزرو عمومی سازگار است. دیتابیس پس از seed شامل داده‌های پایه تأییدشده و صفر حساب مدیر/صفر رزرو است.
- POST خالی به /api/bookings و /api/bookings/cancel روی Staging واقعی هنوز اجرا نشده است. اسکریپت bun run staging:smoke در CI موفق است، اما نتیجه CI جایگزین آزمون روی Staging واقعی نیست. این دو POST باید با بدنه خالی و بدون داده شخصی اجرا شوند و انتظار HTTP 503، کد PUBLIC_BOOKING_DISABLED، Cache-Control: no-store و Retry-After: 3600 دارند.
- CI مربوط به PR #121 (run #1001 و #1002) و CI شاخه main پس از merge (run #1003) شامل تست policy ایندکس‌شدن‌اند و هر سه با نتیجه success پایان یافتند. Deploy Staging پس از merge PR #121 با وضعیت live پایان یافته است. بررسی مستقیم response header X-Robots-Tag پس از استقرار هنوز تکمیل نشده است.
- GET /api/health باید HTTP 200 و وضعیت اتصال دیتابیس را برگرداند؛ دسترسی آن را در سطح داده و اطلاعات افشاشده نیز بازبینی کنید.
- صفحه اصلی باید با `lang="fa-IR"` و `dir="rtl"` پاسخ دهد.
- هدرهای امنیتی شامل `X-Content-Type-Options`، `X-Frame-Options`، `Referrer-Policy` و `Permissions-Policy` بررسی شوند. HSTS فقط در origin عمومی HTTPS و پس از اطمینان از TLS صحیح فعال باشد.
- ورود ناموفق/موفق، MFA، خروج، انقضای نشست، لغو نشست و سطح دسترسی owner/operator آزموده شوند.
- دسترسی `barber_operator` به رزروها و تقویم مشترک بررسی شود؛ دسترسی به مدیریت حساب‌ها و سوابق امنیتی مالک باید رد شود.
- ثبت، مشاهده، لغو، آزادسازی slot، جلوگیری از double booking و idempotency با داده آزمایشی غیرواقعی آزموده شوند.
- Rate limiting و اعتماد به IP فقط پس از تعیین runtime، reverse proxy و مرز شبکه ارزیابی شوند. در حال حاضر availability فاقد rate limit مبتنی بر تعداد درخواست است؛ این محدودیت باید در گزارش Staging باقی بماند.
- تست Backup/Restore موجود در CI باید حفظ شود؛ این تست صرفاً round-trip فنی PostgreSQL را در محیط موقت CI بررسی می‌کند. بنا بر تصمیم مالک، تهیه و نگهداری backup عملیاتی خارج از میزبان جزو نیاز فعلی نیست و خرابی دیتابیس می‌تواند به از دست‌رفتن رزروهای جاری منجر شود. این ریسک پذیرفته‌شده باید شفاف بماند.
- هیچ داده آزمایشی یا رزرو ساختگی نباید در Production منتقل شود.

## 5. ساخت حساب‌های مدیریتی

این مرحله فقط بعد از آماده‌شدن محیط امن Staging انجام می‌شود و باید در ترمینال تعاملی و مورد اعتماد اجرا شود:

1. ابتدا `bun run admin:bootstrap-owner` را برای ساخت اولین `owner_admin` اجرا کنید. رمز و MFA در ترمینال وارد می‌شوند؛ secret و recovery code فقط یک‌بار نمایش داده می‌شوند.
2. recovery codeها را خارج از سرور و در محل امن مورد توافق نگهداری کنید؛ آن‌ها را در چت، مخزن یا log قرار ندهید.
3. سپس با حساب مالک، `bun run admin:create-barber` را برای ساخت تنها حساب مشترک `barber_operator` اجرا کنید.
4. حساب مشترک باید با هر دو آرایشگر از مسیر امن هماهنگ شود. این مدل هویت فردی هر عملیات را تفکیک نمی‌کند؛ این محدودیت در audit trail باید شناخته‌شده باقی بماند.
5. این فرمان‌ها را در CI، job غیرتعاملی، shell history قابل اشتراک یا روی محیط Production اجرا نکنید مگر آنکه مالک صریحاً مرحله راه‌اندازی Production را تأیید کرده باشد.

## 6. ریسک داده، migration و عملیات

- بنا بر تصمیم مالک، سامانه backup عملیاتی، نسخه خارج از میزبان یا چرخه نگهداری backup برای رزروهای جاری پیاده نمی‌شود. مالک ریسک از دست‌رفتن رزروهای جاری در خرابی دیتابیس را پذیرفته است؛ این تصمیم را بی‌صدا تغییر ندهید.
- تست CI-only مربوط به PostgreSQL backup/restore حفظ می‌شود تا قابلیت فنی dump/restore در محیط موقت آزمایش شود؛ این تست به معنی backup عملیاتی یا تضمین بازیابی داده Staging/Production نیست.
- migrationهای فعلی اسکریپت rollback خودکار ندارند؛ rollback برنامه به نسخه قبلی به معنی rollback دیتابیس نیست. migrationها باید در Staging و روی commit دقیق بررسی شوند؛ خطر تغییر schema و احتمال نیاز به بازسازی دیتابیس را در گزارش فنی شفاف کنید. backup عملیاتی را شرطی فرض نکنید، چون مالک آن را نخواسته است.
- داده شخصی مشتری برای اجرای نوبت لازم است، نه ساخت تاریخچه. پس از تکمیل مراجعه و خروج مشتری، داده غیرضروری نباید برای تاریخچه‌سازی نگهداری شود. زمان‌بندی حذف را حدس نزنید؛ پیش از پیاده‌سازی سیاست عددی، نیاز عملیاتی و الزامات قانونی باید بررسی شود.
- مقصد و دوره نگهداری log/monitoring هنوز تعیین نشده است. پیش از انتخاب، داده شخصی یا اطلاعات احراز هویت را به سرویس ثالث ارسال نکنید.
- در صورت خطای سلامت، اتصال DB یا افزایش خطاها، رزرو را فعال نکنید؛ ابتدا سرویس را از دسترس رزرو خارج نگه دارید و علت را بررسی کنید.

## 7. معیار عبور از Staging به Production

عبور فقط وقتی قابل طرح است که همه موارد زیر مستند و تأیید شده باشند:

- میزبان Node.js، PostgreSQL، دامنه و TLS انتخاب و از نظر هزینه تأیید شده باشند.
- CI سبز روی commit دقیق مورد انتشار باشد و تست‌های پس از استقرار Staging موفق باشند.
- ریسک نبود backup عملیاتی برای رزروهای جاری در مستندات و تصمیم راه‌اندازی منعکس شده باشد؛ تست CI-only مربوط به backup/restore همچنان موفق باشد.
- حساب مالک و حساب مشترک آرایشگران با MFA ساخته و recovery codes امن نگهداری شده باشند.
- سیاست نگهداری داده‌ها، audit log و نشست‌ها تعیین شده باشد.
- راهکار rate limiting برای availability متناسب با مرز شبکه مشخص شده باشد.
- کاتالوگ خدمات، مدت‌ها، تصاویر واقعی و سیاست‌های نهایی رزرو توسط مجموعه تأیید شده باشند.
- SEO فنی با دامنه قطعی تنظیم شده باشد.
- مالک صریحاً استقرار Production و سپس فعال‌سازی رزرو عمومی را تأیید کرده باشد.

تا آن زمان سایت در وضعیت پیش از بهره‌برداری باقی می‌ماند. Worker قدیمی Cloudflare نیز موضوعی جداگانه است و نباید با نسخه Node یا Staging جایگزین، به‌روزرسانی یا خاموش شود مگر با تصمیم صریح مالک.
