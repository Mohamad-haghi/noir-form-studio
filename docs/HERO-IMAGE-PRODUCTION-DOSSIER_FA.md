# HAGHI STUDIO — HERO-001 Image Production Dossier

- **شناسه پرونده:** HAGHI-HERO-001
- **عنوان:** هیروی اصلی وب‌سایت HAGHI STUDIO
- **وضعیت:** آماده‌سازی مستندات کامل؛ تولید تصویر مجاز نشده است
- **مخزن مرجع پروژه:** `Mohamad-haghi/noir-form-studio`
- **شاخه کاری:** `style/haghi-visual-foundation`
- **روش تولید مصوب:** GPT ImageGen در ChatGPT
- **تعداد تلاش برنامه‌ریزی‌شده برای شروع:** یک تصویر اصلی، بدون ساخت چند گزینه یا Variation
- **مجوز تولید:** فقط پس از دستور صریح و جداگانه مالک

> **محدودیت قطعی:** این پرونده، آماده‌سازی و برنامه‌ریزی را ثبت می‌کند. تا پیش از دستور صریح «تصویر را بساز»، هیچ تولید، ویرایش، Variation، کامپوزیت، آپلود یا Deploy انجام نمی‌شود.

---

## 1. هدف و تعریف خروجی

ساخت و تحویل **یک تصویر نهایی کامل، یکپارچه و آماده استفاده در Hero** وب‌سایت HAGHI STUDIO. تصویر نهایی باید هم لوگوی کامل و واقعی «حقی» را در خود داشته باشد و هم فضای معماری/هنری، نورپردازی و ترکیب‌بندی ممتاز متناسب با آن را. تحویل پس‌زمینه خالی، فایل ناقص یا موکول‌کردن قرار دادن لوگو به مرحله‌ای دیگر قابل قبول نیست.

روش تولید: GPT ImageGen برای ساخت فضای بصری و ترکیب نهایی استفاده می‌شود و فایل لوگوی اصلی به‌عنوان مرجع تصویری واقعی در فرایند قرار می‌گیرد. برای حفاظت از جزئیات لوگو، در صورت نیاز می‌توان در همان گردش‌کار نهایی از کامپوزیت دقیق و غیرمولدِ فایل اصلی روی فضای ساخته‌شده استفاده کرد؛ این مرحله فقط بخشی از آماده‌سازی همان یک خروجی نهایی است، نه تحویل پس‌زمینه خالی یا درخواست تلاش دوم از مالک.

خروجی مورد انتظار فقط یک تصویر نهایی است که لوگو و فضای هیرو را با هم دارد. تیترهای وب‌سایت و دکمه‌های HTML می‌توانند همچنان در لایه وب باقی بمانند، اما خود لوگو باید داخل تصویر نهایی تحویلی حضور داشته باشد.

## 2. راهبرد حفاظت از لوگوی اصلی — قفل هویت

### فایل‌های موجود در پروژه

- فایل اصلی بارگذاری‌شده: `public/brand/haghi-studio-logo.JPG`
- نسخه شفاف‌سازی‌شده مورد استفاده فعلی در Hero: `public/brand/haghi-studio-logo-clean.svg`
- راهنمای دارایی برند: `public/brand/README.md`

### قواعد غیرقابل‌تغییر

1. فایل JPG اصلی، منبع مرجع و غیرقابل‌جایگزینی است؛ هرگز روی آن ذخیره یا آن را بازنویسی نمی‌کنیم.
2. سه جزء لوگو باید به‌عنوان یک Lockup واحد حفظ شوند: خوشنویسی «حقی»، قاب مربعی ناپیوسته و شعار زیر آن.
3. هیچ بازطراحی، بازنویسی خوشنویسی، تغییر شکل حروف، تغییر ضخامت خطوط، تغییر نسبت‌ها، حذف یا جابه‌جایی اجزای لوگو مجاز نیست.
4. ImageGen اصلاً لوگو را تولید یا بازسازی نمی‌کند؛ در پرامپت صریحاً درج می‌شود که هیچ لوگو، نوشته یا شبه‌نوشته‌ای ساخته نشود.
5. لوگوی اصلی بعداً به‌عنوان یک لایه مستقل روی پس‌زمینه قرار می‌گیرد؛ درون پیکسل‌های تصویر تولیدی ادغام نمی‌شود. این جداسازی، وضوح لوگو و امکان کنترل اندازه و جایگاه آن در موبایل و دسکتاپ را حفظ می‌کند.
6. اگر برای حذف زمینه تیره فایل JPG به شفافیت نیاز باشد، فقط ماسک آلفا به‌صورت غیرمخرب و با حفظ کامل رنگ RGB و هندسه اثر آماده می‌شود. هیچ تغییر مولد یا بازطراحی روی خود لوگو انجام نمی‌شود.
7. نسخه SVG فعلی تا زمان کنترل لبه‌ها، هاله و مات‌شدگی، به‌طور خودکار «نسخه مرجع نهایی» تلقی نمی‌شود. کیفیت آن باید در کنار JPG اصلی بررسی شود؛ اگر نقصی داشته باشد، راه‌حل فقط اصلاح ماسک شفافیت است، نه دستکاری طرح لوگو.

**معیار پذیرش لوگو:** شکل، رنگ اصلی، نسبت‌ها، فاصله اجزا و نوشته شعار باید با فایل اصلی قابل تطبیق باشند. لبه‌ها نباید هاله، تیرگی، بریدگی یا مات‌شدگی قابل مشاهده داشته باشند.

## 3. جهت هنری پیشنهادی

### ایده مرکزی: معماری آرام و ممتاز که لوگو را قاب می‌گیرد

یک فضای هنری سه‌بعدی با زبان معماری معاصر؛ متشکل از حجم‌ها و صفحات هندسی نامتقارن، با عمق و لایه‌بندی کنترل‌شده. فرم‌ها در حاشیه‌ها و اطراف کادر حضور دارند و مرکز تصویر را برای دیده‌شدن لوگوی حقی و متن Hero باز می‌گذارند.

فضا باید رازآلود، دقیق، جذاب و لوکس باشد؛ اما نه سرد و صنعتی، نه شبیه نمایشگاه ماشین‌آلات و نه شبیه یک رندر عمومی CGI.

### متریال و رنگ

- زمینه غالب: مشکی زغالی، گرافیتی و خاکستری بسیار تیره.
- فرم‌های معماری: سنگ یا سرامیک مات با بافت بسیار ظریف و کیفیت سطح بالا.
- جزئیات نور: بازتاب‌های گرم برنزی/شامپاینی، محدود و کنترل‌شده.
- نور: سینمایی و نرم؛ با تفکیک روشنایی کافی برای دیده‌شدن حجم‌ها، بدون Glow شدید.
- بافت: ظریف، واقعی و کم‌نویز؛ بدون دانه‌بندی اغراق‌شده یا افکت‌های مصنوعی.

### ترکیب‌بندی

- یک صحنه پیوسته و تمام‌کادر؛ بدون قاب داخلی، کارت، پوستر یا کلاژ.
- مرکز و بخش میانی بالای تصویر باید خلوت و کم‌جزئیات بماند تا لوگو به‌وضوح روی آن قرار گیرد.
- فرم‌های معماری بیشتر در لبه‌ها، کناره‌ها و عمق پس‌زمینه نقش قاب بصری داشته باشند؛ هیچ عنصر پرکنتراست پشت خوشنویسی قرار نگیرد.
- کادر برای Hero عریض وب‌سایت طراحی شود؛ با ناحیه امن مرکزی که در برش موبایل نیز خوانایی و آرامش خود را حفظ کند.
- تصویر باید در دسکتاپ حس عمق و وسعت داشته باشد و در موبایل، حتی با برش کناره‌ها، پس‌زمینه‌ای تمیز و قابل استفاده باقی بماند.
- لوگو، تیتر، توضیح و CTA در مرحله وب‌سایت و به‌صورت HTML/تصویر مستقل اضافه می‌شوند.

## 4. موارد ممنوع در تصویر

- هر نوع لوگو، نوشته، حروف، عدد، شعار، تایپوگرافی، شبه‌نوشته یا واترمارک.
- هر نوع لوگوی ساختگی یا بازسازی‌شده از «حقی» یا HAGHI STUDIO.
- قیچی، تیغ، شانه، صندلی آرایشگاهی، میله آرایشگاهی یا کلیشه‌های تصویری آرایشگاه.
- انسان، چهره، دست، مدل مو یا پرتره ساختگی.
- ابزار و ماشین‌آلات صنعتی، چرخ‌دنده، سازه کارخانه‌ای یا حس طراحی صنعتی.
- نور نئونی آبی/بنفش، رنگ‌های اشباع، فلر شدید، جرقه، دود اغراق‌شده یا ذرات پراکنده.
- سطوح پلاستیکی ارزان، کروم آینه‌ای، انعکاس‌های آشفته و متریال‌های ناسازگار.
- راهرو، تونل، درگاه تکراری، قاب‌های تو در تو یا پرسپکتیو نقطه‌گریز که تصویر را به فضای عبوری تبدیل کند.
- چند صحنه، چند پنل، کلاژ، موکاپ مرورگر یا رابط کاربری.

## 5. تجربه‌های Aveltra که بررسی و تطبیق داده شدند

فقط مخزن مرجع `Mohamad-haghi/aveltra-media` بررسی شد. هیچ فایلی در Aveltra تغییر نمی‌کند و این پرونده نیز در مخزن HAGHI STUDIO نگهداری می‌شود.

### اسناد روش و کنترل کیفیت

- `content/production-dossiers/PROMPT_EXECUTION_PROTOCOL.md`
- `content/production-dossiers/visual-learning/VISUAL_QA_STANDARDS.md`
- `content/production-dossiers/visual-learning/VISUAL_LEARNING_LIBRARY.md`
- `content/production-dossiers/visual-learning/PRODUCTION_REVIEW_TEMPLATE.md`
- `brand/README.md`
- پرونده‌های مرجع GPT-008، GPT-009 و GPT-010

### درس‌های مرتبط و نحوه استفاده

| مرجع | میزان ارتباط | کاربرد در این پروژه |
|---|---|---|
| قفل هویت لوگو در `brand/README.md` | مستقیم و الزامی | لوگو بازطراحی یا توسط مدل تولید نمی‌شود؛ پس‌زمینه و چیدمان باید با لوگوی موجود سازگار شوند. |
| AVL-VIS-001 — هماهنگی متریال | جزئی | از ترکیب تصادفی سنگ، شیشه، فلز و سرامیک پرهیز می‌شود؛ هر تغییر متریال باید هدف روشن داشته باشد. این مشاهده ممنوعیت عمومی شیشه نیست. |
| AVL-VIS-002 — مرز تمیز و پیوسته متریال | کاربردی | لبه صفحات و اتصال حجم‌ها باید تمیز، پیوسته و دارای ضخامت قابل‌باور باشد. |
| AVL-VIS-003 — جلوگیری از برداشت راهرو/تونل | کاربردی به‌عنوان هشدار | هندسه، دوربین و عمق پس‌زمینه با هم بررسی می‌شوند تا قاب‌های تکراری یا محور گریز، برداشت ناخواسته تونل ایجاد نکنند. |
| روش GPT-010 — فرم یکپارچه و نور کنترل‌شده | جزئی | انسجام حجم، سایه طبیعی، نور نرم و خوانایی فرم به کار می‌رود؛ پوسته محافظ و استعاره امنیتی آن کپی نمی‌شود. |
| روش GPT-008 — کیفیت هنری سه‌بعدی و فضای منفی | جزئی | پرداخت ممتاز، نورپردازی کنترل‌شده و فضای منفی حفظ می‌شود؛ شیشه حلقه‌ای و فیلامنت نورانی آن پروژه تکرار نمی‌شود. |

**مرزبندی یادگیری:** AVL-VIS-001 تا AVL-VIS-003 در کتابخانه Aveltra با سطح Observation ثبت شده‌اند، نه قانون قطعی. در این پرونده فقط در محدوده مرتبط و به‌عنوان چک‌پوینت استفاده می‌شوند؛ هیچ ترکیب‌بندی یا اثر قبلی عیناً کپی نمی‌شود.

## 6. روش اجرای GPT ImageGen

این پروژه از روش مصوب Aveltra برای GPT ImageGen استفاده می‌کند:

1. پرونده، پرامپت اصلی، فایل مرجع لوگو، محدودیت‌ها و درس‌های مرتبط پیش از تولید دوباره خوانده می‌شوند.
2. متن Master Prompt کامل و بدون خلاصه‌سازی، ترجمه یا بازنویسی حفظ می‌شود.
3. درست پیش از فراخوانی ImageGen، یک پیام مستقل شامل Master Prompt کامل و یادداشت کوتاه اولویت‌ها ارائه می‌شود.
4. پس از دستور صریح مالک، فقط یک تصویر نهایی کامل تولید می‌شود؛ چند گزینه یا Variation ساخته نمی‌شود.
5. تصویر مرجع لوگوی اصلی باید در ورودی فرایند در دسترس ImageGen باشد. اگر ورودی تصویری لوگو قابل ارائه نباشد، تولید متوقف می‌ماند و از روی حافظه یا توصیف متنی لوگو ساخته نمی‌شود.
6. نتیجه واقعی با معیارهای همین پرونده در وضوح کامل و اندازه نمایش کوچک بررسی می‌شود؛ به‌خصوص نوشته فارسی و شعار با فایل اصلی تطبیق داده می‌شوند.
7. تولید مجدد، Variation یا اصلاح مولد بعدی، مجوز جداگانه می‌خواهد. آماده‌سازی غیرمولد و دقیق لایه اصلی لوگو برای تکمیل همان خروجی، بخشی از تحویل نهایی است.

**محدودیت ثبت اجرا:** در رابط GPT ImageGen، متن داخلی دقیقی که مدل دریافت می‌کند لزوماً به‌صورت payload قابل‌راستی‌آزمایی نمایش داده نمی‌شود. بنابراین حفظ کامل پرامپت در پیام زمینه ثبت می‌شود، اما ادعای اثبات فنی payload داخلی نخواهیم کرد.

## 7. Master ImageGen Prompt — آماده، اما اجرا نشده

این متن، پرامپت اصلی پیشنهادی برای تولید پس‌زمینه است. تا زمان دستور صریح مالک، اجرا نمی‌شود.

```text
Create ONE finished, complete, premium cinematic hero artwork for the HAGHI STUDIO website. The supplied original HAGHI STUDIO logo image is the authoritative visual reference and MUST appear fully integrated in the final composition as the exact brand lockup: the Persian calligraphic word «حقی», its interrupted square outline, and the original tagline beneath it. Preserve the logo's original letterforms, wording, layout, proportions, stroke character and all three components. Do not reinterpret, redraw, stylize, translate, replace, omit, crop, distort or invent any part of the logo. Do not create a second logo.

The deliverable is NOT a background-only image. The logo and the art-directed environment must be present together in the same finished image, with the logo clearly readable and visually dominant. Use the supplied logo as a reference and keep it faithful. If the generative process cannot guarantee exact calligraphic fidelity, preserve the original artwork as an unchanged source layer in the final composition rather than allowing AI to approximate it. The owner must receive one complete hero image, never an empty background with instructions to add the logo later.

Build a refined architectural art direction, not a literal salon photograph and not a product advertisement. Create a single continuous, atmospheric three-dimensional environment using a small number of asymmetrical architectural volumes and broad geometric planes. The forms should feel carefully designed, sculptural, balanced and physically plausible, with elegant depth and precise construction.

Use deep charcoal, near-black graphite and subtle dark mineral surfaces. Favor matte stone and refined ceramic textures with delicate, believable surface detail. Introduce only restrained warm bronze and champagne reflections along a few selected edges. Use soft cinematic studio lighting with enough ambient fill to preserve detail in the shadows. The overall mood is sophisticated, calm, mysterious, confident and visually memorable.

COMPOSITION IS CRITICAL:
Place the complete original logo as the unmistakable central focal point, with generous clear space around every part, including the interrupted square outline and tagline. The background behind the logo must be quiet, dark and low-detail. Do not let any architectural edge, reflection, highlight or texture cross the logo or reduce the readability of its tagline. Architectural forms should frame the logo subtly from the outer sides and deeper background. Maintain balanced visual weight and a strong sense of depth without turning the scene into a corridor or tunnel.

The composition must remain useful when responsively cropped from a wide desktop hero to a narrow mobile viewport. Keep the entire logo lockup inside a central mobile-safe region with sufficient margins; never place any part of the logo near an edge where it could be cropped. The finished artwork should feel like premium contemporary architectural editorial photography blended with restrained conceptual 3D art direction, not generic CGI, a game environment or an industrial product render.

ABSOLUTE EXCLUSIONS:
No additional logo, no substitute logo, no fake calligraphy, no invented tagline, no altered Persian glyphs, no text, letters, numbers, pseudo-text, signage, labels, watermarks or interface elements anywhere else in the scene. No people, faces, hands or portraits. No barber tools, scissors, razors, combs, barber poles, salon chairs or literal barbershop clichés. No industrial machinery, gears, factory details or mechanical product design. No neon lighting, cyberpunk colors, strong lens flares, excessive bloom, sparks, smoke, floating particles, glossy plastic, mirror chrome, repeated portals, nested frames, corridors, tunnels, hallways or vanishing-point passageways.

Create exactly ONE complete, finished, wide landscape hero image with the original HAGHI STUDIO logo fully present and faithfully preserved within the designed scene. Do not output a logo-free background.
```

## 8. پیش‌بررسی طراحی پیش از تولید

| موضوع | ریسک اصلی | کنترل در طرح |
|---|---|---|
| برجستگی لوگو | پس‌زمینه با لوگو رقابت کند | ناحیه امن مرکزی، نور و کنتراست کم پشت لوگو |
| برداشت فضایی | فرم‌ها شبیه تونل یا راهرو شوند | حجم‌های نامتقارن، بدون قاب‌های تکراری و محور گریز |
| متریال | تصویر به رندر صنعتی یا پلاستیکی تبدیل شود | سنگ/سرامیک مات و پالت محدود |
| نور | هاله و درخشش، لوگو را کم‌وضوح کند | نور محیطی نرم و بازتاب برنزی محدود |
| موبایل | برش کناره‌ها ترکیب را خراب کند | حفظ مرکز خلوت و تمرکز جزئیات در نواحی امن |
| هویت برند | مدل لوگو یا نوشته جعلی بسازد | منع صریح هر نوع متن و لوگو؛ لوگو فقط لایه مستقل واقعی |

## 9. معیارهای پذیرش خروجی

پس از تولید مجاز، تصویر در این معیارها ارزیابی می‌شود:

- **هویت و هدف:** تصویر حس ممتاز، معاصر و رازآلود HAGHI STUDIO را منتقل کند.
- **نقش لوگو:** لوگو باید نقطه کانونی باقی بماند؛ پس‌زمینه نقش قاب و بستر را داشته باشد.
- **فضای منفی:** مرکز تصویر به‌اندازه کافی آرام و کم‌جزئیات باشد.
- **ساختار:** حجم‌ها و صفحات از نظر هندسه، اتصال و ضخامت منسجم باشند.
- **متریال:** سنگ/سرامیک مات طبیعی و باکیفیت دیده شود؛ بدون ظاهر پلاستیکی یا صنعتی.
- **نور:** جزئیات در سایه حفظ شود؛ برنز فقط تأکید ظریف باشد.
- **برداشت فضایی:** تصویر راهرو، تونل، اتاق یا فضای عبوری ناخواسته نسازد.
- **موبایل و دسکتاپ:** در برش عریض و باریک، ناحیه امن مرکزی و حس کلی حفظ شود.
- **ممنوعیت‌ها:** هیچ متن، لوگوی جعلی، انسان یا ابزار آرایشگاهی ظاهر نشود.
- **کیفیت فنی:** خروجی PNG با بیشترین کیفیت در دسترس و ابعاد واقعی ثبت‌شده تحویل شود.

### شدت ایرادها

- **بحرانی:** لوگوی جعلی/متن ناخواسته، نقض محدودیت قطعی یا ترکیب‌بندی غیرقابل‌استفاده.
- **عمده:** رقابت پس‌زمینه با لوگو، شلوغی مرکز، هندسه نامنسجم یا خراب‌شدن ترکیب در موبایل.
- **متوسط:** ضعف محسوس در نور، متریال یا پرداخت.
- **جزئی:** اصلاح کوچک با اثر محدود.

هیچ ایرادی به‌صورت خودکار باعث تولید مجدد نمی‌شود.

## 10. برنامه تحویل و استفاده در وب‌سایت

پس از تولید و پذیرش:

- یک فایل نهایی کامل شامل لوگوی حقی و فضای معماری/نورپردازی طراحی‌شده تحویل می‌شود؛ فایل پس‌زمینه خالی، خروجی اصلی محسوب نمی‌شود.
- فایل نهایی برای استفاده در Hero آماده می‌شود و لوگو در خود تصویر وجود دارد.
- تیتر فارسی، توضیح و دکمه‌های سایت می‌توانند HTML واقعی و قابل‌دسترسی باقی بمانند.
- اگر برای خوانایی متن وب نیاز باشد، فقط لایه گرادیان یا تنظیم CSS روی صحنه اعمال می‌شود؛ لوگوی نهایی نباید مات یا کم‌رنگ شود.
- نمایش دسکتاپ و موبایل باید با همان ناحیه امن مرکزی طراحی شود.
- مسیر پیشنهادی فایل نهایی پس از پذیرش: `public/hero/haghi-studio-hero-final-v1.png`؛ این مسیر هنوز ساخته نشده است.

## 11. ثبت تلاش و وضعیت نهایی

| کنترل | وضعیت |
|---|---|
| بررسی روش Aveltra | انجام شد |
| بررسی Visual QA Standards و Visual Learning | انجام شد |
| بررسی پرونده‌های نمونه GPT-008، GPT-009 و GPT-010 | انجام شد |
| حفاظت از لوگوی اصلی | تعریف و قفل شد؛ حضور لوگو در خود تصویر نهایی الزامی است |
| جهت هنری و Master Prompt | آماده شد |
| معیارهای پذیرش | آماده شد |
| تولید تصویر | **انجام نشده؛ مجاز نیست تا دستور صریح مالک** |
| ویرایش/کامپوزیت لوگو | انجام نشده |
| تغییر کد سایت یا Deploy | انجام نشده |
| بازبینی بصری خروجی | پس از تولید مجاز و دریافت تصویر |

**اصلاح الزام‌آور مالک:** خروجی باید یک تصویر کامل شامل لوگو و پس‌زمینه باشد؛ تحویل پس‌زمینه خالی ممنوع است. این الزام در نسخه جاری پرونده اعمال شده است.

**دستور بعدی مورد انتظار:** مالک پس از بررسی این پرونده، در صورت آمادگی صریحاً دستور تولید اولین تصویر نهایی را صادر می‌کند. تا آن زمان این پرونده در وضعیت آماده‌سازی باقی می‌ماند.
