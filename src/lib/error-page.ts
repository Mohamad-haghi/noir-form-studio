export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fa-IR" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>بارگذاری صفحه انجام نشد</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <main>
      <h1>بارگذاری صفحه انجام نشد</h1>
      <p>در سمت سرور مشکلی رخ داده است. می‌توانید دوباره تلاش کنید یا به صفحه اصلی بازگردید.</p>
      <nav aria-label="اقدامات">
        <a href="">تلاش دوباره</a>
        <a href="/">بازگشت به صفحه اصلی</a>
      </nav>
    </main>
  </body>
</html>`;
}
