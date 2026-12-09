# Angular API Handler

**پاسخ API را یک‌بار تفسیر کن؛ در کامپوننت فقط با داده یا یک خطای مشخص کار کن.**

`Angular standalone` · `HttpInterceptorFn` · `Signals` · `RxJS 7` · `Reactive Forms`

فرض کنید کیف پول موجودی کافی ندارد، اما سرور پاسخ **HTTP 200** می‌دهد. از دید `HttpClient` درخواست موفق است؛ از دید کاربر، پرداخت انجام نشده. این کتابخانه تصمیم را به یک **Adapter** می‌سپارد: پاسخ موفق را باز می‌کند، شکست کسب‌وکار را به خطا تبدیل می‌کند و خطای فیلدها را برای فرم نگه می‌دارد.

[شروع سریع](#start) · [قرارداد پاسخ](#contract) · [فرم‌ها](#forms) · [Result](#result) · [سفارشی‌سازی](#custom) · [آزمایشگاه](#demo) · [عیب‌یابی](#faq)

<a id="start"></a>

## ۱. شروع سریع

**برای امتحان در همین مخزن** به Angular CLI سراسری یا سرور API نیاز ندارید:

```bash
git clone https://github.com/Hasan-Akbari/angular-api-Handler.git
cd angular-api-Handler
npm ci
npm run demo
```

آدرس چاپ‌شده در ترمینال را باز کنید (معمولاً `http://localhost:4200`). برای نصب در **پروژه‌ای دیگر**، ابتدا در ریشهٔ همین مخزن بستهٔ قابل‌نصب بسازید:

```bash
npm run build
npm pack ./dist
```

سپس در پروژهٔ مصرف‌کننده، مسیر واقعی فایل خروجی را به npm بدهید:

```bash
npm install /path/to/hasan-akbari-api-handler-0.1.0.tgz
```

نام پکیج و مسیر import برابر `@hasan-akbari/api-handler` است. اگر نسخه در رجیستری شما موجود باشد، می‌توانید مستقیم با `npm install @hasan-akbari/api-handler` نصب کنید. وابستگی‌های همتا: `@angular/core`، `@angular/common` و `@angular/forms` از نسخهٔ ۱۸ به بالا و `rxjs ^7.4.0`. این مخزن با Angular 18.2 بیلد شده است.

### ثبت در اپلیکیشن

در `app.config.ts` هم providerها را ثبت کنید و هم interceptor را در زنجیرهٔ HTTP قرار دهید. اگر از قبل `provideHttpClient` دارید، interceptor را به **همان** زنجیره اضافه کنید.

```ts
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { apiHandlerInterceptor, provideApiHandler } from '@hasan-akbari/api-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideApiHandler({ autoUnwrap: true, enableGlobalNotifications: true }),
    provideHttpClient(withInterceptors([apiHandlerInterceptor()])),
  ],
};
```

`provideApiHandler()` بدون آرگومان نیز همین تنظیمات و `DefaultJSendAdapter` را فعال می‌کند. حالا اگر سرور چنین پاسخی دهد:

```json
{"status":"success","message":"Users loaded successfully","error":null,"errors":null,"data":[{"id":1,"name":"Hassan","role":"Architect"}]}
```

نوع خروجی را با **دادهٔ داخلی** بنویسید: `http.get<User[]>('/api/users')`. مقدار دریافتی آرایه است و دیگر نیازی به `response.data` ندارید. نوع generic در زمان اجرا ساختار پاسخ را اعتبارسنجی نمی‌کند. [نمونهٔ کامل کامپوننت با Signal](examples/main.ts)

<a id="contract"></a>

## ۲. از پاسخ سرور تا کامپوننت

| لایه | مثال | نتیجهٔ قابل مشاهده |
| --- | --- | --- |
| زیرساخت | HTTP 500 یا اختلال ارتباط با وضعیت ۰ | خطای نرمال با وضعیت HTTP؛ وضعیت ۰ نشانگر دسترس‌ناپذیری است |
| منطق برنامه | HTTP 200 با `status: "error"` یا `"fail"` | ورود به مسیر خطا، حتی وقتی HTTP موفق بوده است |
| اعتبارسنجی دامنه | پاسخ ناموفق با `errors.email` | پیام‌ها در `fieldErrors` می‌مانند تا فرم تصمیم بگیرد کجا نمایش داده شوند |

**رفتار آداپتور پیش‌فرض:** در پاسخ موفق با `status: "success"`، مقدار `data` استخراج می‌شود. بدنه‌های موفقی که این قرارداد را ندارند (مانند آرایهٔ ساده، فایل یا پاسخ خالی) بدون باز کردن عبور می‌کنند. در حالت `observe: 'response'` خود `HttpResponse`، هدرها و وضعیت باقی می‌مانند؛ فقط `body` تغییر می‌کند. رویدادهای پیشرفت نیز عبور می‌کنند.

**هنگام شکست:** interceptor یک `AppNormalizedError` در کانال خطای RxJS می‌فرستد. شیء استاندارد در `error.error` است و dispatcher نیز همان شیء را دریافت می‌کند:

```ts
interface NormalizedApiError {
  message: string;
  fieldErrors?: Record<string, string[]>;
  code?: string | number;
  status?: number;
  raw?: unknown;
}
```

آداپتور پیش‌فرض پیام غیرخالی `message` را ترجیح می‌دهد، سپس `error` متنی و بعد بدنهٔ متنی یا پیام جایگزین را بررسی می‌کند. فیلد `code` از **کلید code** خوانده می‌شود؛ رشته‌ای مثل `error: "INSUFFICIENT_FUNDS"` خودبه‌خود به `code` منتقل نمی‌شود. `raw` برای بررسی پاسخ اصلی است؛ برای گزارش‌گیری عمومی، فیلدهای لازم را انتخاب کنید.

<a id="forms"></a>

## ۳. نمایش خطای سرور کنار فیلد فرم

مثال زیر در متد یک کامپوننت است؛ `this.http` از نوع `HttpClient` و `this.form` یک `FormGroup` با کنترل‌های `email` و `age` است. اگر قرار است خطا کنار فیلد دیده شود، می‌توانید اعلان سراسری همان درخواست را خاموش کنید:

```ts
import { bindFormErrors, skipGlobalErrors, toApiResult } from '@hasan-akbari/api-handler';

// داخل متد submit
this.http.post('/api/users', this.form.getRawValue(), { context: skipGlobalErrors() })
  .pipe(toApiResult())
  .subscribe(result => {
    if (!result.success) bindFormErrors(this.form)(result.error);
  });
```

```html
@if (form.controls.email.getError('serverError'); as message) {
  <small role="alert">{{ message }}</small>
}
```

برای `errors: { email: ["Invalid email address format"] }` اولین پیام در `serverError` قرار می‌گیرد. خطاهای فعلی کنترل، مثل `required`، در همان فراخوانی حفظ می‌شوند. نام دقیق فیلد اولویت دارد؛ مسیر نقطه‌ای مثل `users.0.email` نیز پشتیبانی می‌شود. فیلد ناشناس نادیده گرفته می‌شود. این helper خطاهای قدیمیِ فیلدهایی را که در پاسخ جدید نیستند پاک نمی‌کند.

<a id="result"></a>

## ۴. انتخاب بین Exception و Result

رفتار پیش‌فرض برای کدی که از `catchError` یا callback خطای `subscribe` استفاده می‌کند مناسب است. با `instanceof AppNormalizedError` نوع خطا را محدود کنید و سپس `error.error.message` را بخوانید. اگر ترجیح می‌دهید شکست نیز یک مقدار باشد، از `toApiResult()` استفاده کنید:

```ts
import { switchMap } from 'rxjs';
import { toApiResult } from '@hasan-akbari/api-handler';

// reload$ جریان کلیک‌ها است؛ هر کلیک یک درخواست جدید ایجاد می‌کند.
const result$ = reload$.pipe(
  switchMap(() => http.get<User[]>('/api/users').pipe(toApiResult())),
);
```

| مقدار `result.success` | فیلد در دسترس |
| --- | --- |
| `true` | `result.data` با همان نوع درخواست |
| `false` | `result.error` از نوع `NormalizedApiError` |

جای operator مهم است: داخل `switchMap`، فقط درخواست شکست‌خورده یک مقدار خطا می‌دهد و تمام می‌شود؛ کلیک بعدی همچنان کار می‌کند. اگر به retry نیاز دارید، آن را **پیش از** `toApiResult()` قرار دهید. تبدیل به Result به‌تنهایی اعلان سراسری را خاموش نمی‌کند.

<a id="custom"></a>

## ۵. تنظیمات، اعلان‌ها و Adapter اختصاصی

| تنظیم | پیش‌فرض | کاربرد |
| --- | --- | --- |
| `adapter` | `DefaultJSendAdapter` | کلاس آداپتور یا `InjectionToken` دارای provider |
| `autoUnwrap` | `true` | باز کردن بدنهٔ موفق در کل کلاینت |
| `enableGlobalNotifications` | `true` | فراخوانی سرویس اعلان در خطا |
| `logger` | تعریف نشده | callback مستقل برای ثبت خطای نرمال |

**استثنا برای یک درخواست.** helperها یک `HttpContext` برمی‌گردانند و می‌توانند همان context را با هم تکمیل کنند:

```ts
import { skipAutoUnwrap, skipGlobalErrors } from '@hasan-akbari/api-handler';

const context = skipAutoUnwrap(skipGlobalErrors());
http.get('/api/users', { context }); // نوع پاسخ را مطابق envelope انتخاب کنید
```

`skipAutoUnwrap()` فقط استخراج داده را خاموش می‌کند؛ پاسخ HTTP 200 با وضعیت `fail` همچنان خطاست. `skipGlobalErrors()` فقط اعلان را حذف می‌کند؛ logger، سیگنال‌ها و مسیر خطای درخواست فعال می‌مانند. برای استفادهٔ مستقیم، توکن‌های `SKIP_AUTO_UNWRAP` و `SKIP_GLOBAL_ERROR_NOTIFICATION` نیز صادر شده‌اند.

**اعلان سفارشی.** پیش‌فرض `ConsoleApiNotificationService` پیام را با `console.warn` نمایش می‌دهد. برای نمایش در UI، provider خود را **بعد از** provider کتابخانه ثبت کنید. این نمونه یک پیام قابل خواندن در قالب UI نگه می‌دارد:

```ts
import { Injectable, signal } from '@angular/core';
import { ApiNotificationService, NormalizedApiError } from '@hasan-akbari/api-handler';

@Injectable({ providedIn: 'root' })
export class UiNotifications extends ApiNotificationService {
  readonly message = signal('');
  notify(error: NormalizedApiError): void { this.message.set(error.message); }
}

// داخل providers، پس از provideApiHandler():
// { provide: ApiNotificationService, useExisting: UiNotifications }
```

**آداپتور اختصاصی.** فرض کنید پاسخ موفق به‌جای `data`، آرایهٔ رشته‌ها را در `items` دارد. پیاده‌سازی زیر پاسخ نامعتبر را هم از مسیر خطا عبور می‌دهد و برای خطاهای انتقال از آداپتور پیش‌فرض کمک می‌گیرد:

```ts
import { HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiResponseAdapter, DefaultJSendAdapter, NormalizedApiError } from '@hasan-akbari/api-handler';

interface ListEnvelope { ok: boolean; items?: string[]; reason?: string }

@Injectable()
export class ListAdapter implements ApiResponseAdapter<ListEnvelope, string[]> {
  private readonly fallback = new DefaultJSendAdapter();

  isSuccess(response: HttpResponse<ListEnvelope>): boolean {
    const body = response.body;
    return response.ok && body?.ok === true && Array.isArray(body.items)
      && body.items.every(item => typeof item === 'string');
  }

  extractData(response: HttpResponse<ListEnvelope>): string[] {
    return response.body?.items ?? [];
  }

  extractError(raw: unknown): NormalizedApiError {
    if (raw instanceof HttpResponse) {
      const body: unknown = raw.body;
      const message = body && typeof body === 'object' && 'reason' in body
        && typeof body.reason === 'string' ? body.reason : 'Invalid list response';
      return { message, status: raw.status, raw };
    }
    return this.fallback.extractError(raw);
  }
}
```

آداپتور را با `provideApiHandler({ adapter: ListAdapter })` ثبت کنید. برای استفاده از نمونهٔ موجود در DI، یک `InjectionToken<ApiResponseAdapter>` با provider خودش بدهید. `API_RESPONSE_ADAPTER` و `API_HANDLER_CONFIG` نیز برای تزریق آداپتور و خواندن تنظیمات در دسترس‌اند.

<a id="demo"></a>

## ۶. آزمایشگاه تعاملی

[کد UI](src/demo/playground.component.ts) · [پیکربندی واقعی providerها](src/demo/app.config.ts) · [پاسخ‌های mock](src/demo/mock-api.interceptor.ts)

همهٔ مسیرهای زیر در مرورگر و با تأخیر **۴۰۰ میلی‌ثانیه** اجرا می‌شوند:

| کنترل یا مسیر | چه چیزی را بررسی کنیم؟ |
| --- | --- |
| **Fetch Users** → `GET /api/mock/success` | آرایهٔ کاربران مستقیم نمایش داده می‌شود. **Show original envelope** همان پاسخ را با پوشش اولیه نشان می‌دهد. |
| **Submit Invalid Form** → `POST /api/mock/validation-error` | پاسخ ۴۰۰ همیشه دو پیام کنار فیلدهای ایمیل و سن می‌گذارد؛ تغییر ورودی سناریو را عوض نمی‌کند. |
| **Business error** → `GET /api/mock/business-error-200` | پیام کمبود موجودی نمایش داده می‌شود؛ وضعیت در خطای نرمال همچنان ۲۰۰ است. |
| **Safe Fetch** | ابتدا شکست و سپس موفقیت را انتخاب کنید؛ هر دو روی همان اشتراک کلیک به شکل Result نمایش داده می‌شوند. |
| **Server error** → `GET /api/mock/server-500` | خطای متنی سرور بدون نیاز به envelope نرمال می‌شود. |
| **Drop connection** → `GET /api/mock/network-error` | نشانگر آفلاین فعال می‌شود. با **Fetch Users** دوباره خاموش می‌شود. |
| **Silent Request** | تعداد اعلان‌ها ثابت می‌ماند، اما پیام شکست در پنل dispatcher و logger دیده می‌شود. |

در کامپوننت خودتان نیز با `inject(ApiErrorDispatcher)` به `lastError()` و `isOffline()` دسترسی دارید. اولین مقدار خطا `null` است. **موفقیت بعدی آخرین خطا را پاک نمی‌کند.** نشانگر آفلاین بر اساس وضعیت انتقال است؛ status صفر به‌تنهایی اثبات نمی‌کند اینترنت دستگاه قطع است.

<a id="faq"></a>

## ۷. رفع اشکال و دستورات توسعه

| نشانه | چه چیزی را بررسی کنیم؟ |
| --- | --- |
| کامپوننت هنوز envelope می‌گیرد | ثبت `apiHandlerInterceptor()`، تنظیم `autoUnwrap`، context درخواست و مقدار `status` در پاسخ را بررسی کنید. |
| mock پاسخ می‌دهد اما handler اجرا نمی‌شود | ترتیب ثبت باید `[apiHandlerInterceptor(), mockApiInterceptor]` باشد؛ mock زنجیره را خاتمه می‌دهد. |
| خطا روی فرم نمی‌نشیند | نام کنترل باید با کلید `errors` یکی باشد و پیام هر فیلد باید آرایه‌ای از رشته‌ها باشد. |
| برای API دوم با قرارداد متفاوت خطا می‌گیرم | آداپتور روی کل زنجیرهٔ HTTP ثبت‌شده اعمال می‌شود. برای چند قرارداد، آداپتور انتخاب‌کننده بنویسید یا کلاینت‌ها را جدا پیکربندی کنید. |
| برنامه در اجرای مجدد کلیک واکنش ندارد | `toApiResult()` را داخل جریان هر درخواست بگذارید؛ [مثال Result](#result) را ببینید. |

```bash
npm run build          # Library → dist/
npm run check:example  # Compile consumer example against dist/
npm run build:demo     # Static playground → dist-demo/browser/
npm run demo           # Local development server
```

[نقطهٔ ورود عمومی](src/public-api.ts) · [مدل‌ها و توکن‌ها](src/lib/models/api-handler.ts) · [آداپتور پیش‌فرض](src/lib/adapters/default-jsend.adapter.ts) · [dispatcher](src/lib/services/api-error-dispatcher.ts)
