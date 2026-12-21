const code = (s: string) => s.trim();

export default function ApiDocs() {
  return (
    <div className="api-docs" dir="rtl" lang="ar">
      <header className="api-docs-hero">
        <div className="api-docs-logo">
          <img src="/icons/raseed-logo.svg" alt="رصيد" />
          <div>
            <strong>رصيد RASEED</strong>
            <small>وثائق API الوكلاء</small>
          </div>
        </div>
        <h1>API الوكلاء</h1>
        <p>
          اربط متجرك أو نظامك بمتجر «رصيد» لعرض المنتجات والأسعار، ومعرفة رصيدك،
          وإنشاء طلبات شحن تُخصم من رصيد حسابك وتدخل نفس مسار تنفيذ طلبات الموقع.
        </p>
      </header>

      <main className="api-docs-main">
        <section>
          <h2>كيف تحصل على مفتاح؟</h2>
          <p>
            المفتاح يصدره صاحب المتجر من لوحة المالك ويربطه بحسابك، ويُسلَّم لك مرة
            واحدة. حافظ عليه سرّيًا ولا تشاركه — من يملكه يستطيع الصرف من رصيدك.
            اشحن رصيد حسابك أولًا، فكل طلب يُخصم من هذا الرصيد.
          </p>
          <h3>المصادقة</h3>
          <p>أرسل المفتاح مع كل طلب بإحدى الطريقتين:</p>
          <pre dir="ltr">{code(`
Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx
# أو
X-Api-Key: rsk_live_xxxxxxxxxxxxxxxx
          `)}</pre>
          <p>العنوان الأساسي: <code dir="ltr">/api/v1</code> — كل الردود JSON، والأسعار بالسنت الأمريكي (priceCents).</p>
        </section>

        <section>
          <h2>المنتجات والأسعار</h2>
          <pre dir="ltr">{code(`
curl https://technosell.cncabtan.prod.page/api/v1/products \\
  -H "Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx"
          `)}</pre>
          <pre dir="ltr">{code(`
{
  "data": [
    {
      "id": 42,
      "name": "3850 UC",
      "category": "شحن ألعاب",
      "section": "الألعاب",
      "priceCents": 4104,
      "originalPriceCents": 4320,
      "discountPercent": 5,
      "currency": "USD",
      "quantity": 3850,
      "quantityValues": null,
      "pricing": "quantity",
      "available": true
    }
  ]
}
          `)}</pre>
          <h3>خصم الوكيل</h3>
          <p>
            إذا حدّد صاحب المتجر نسبة خصم لحسابك، تظهر أسعارك الخاصة مباشرة:
            <code dir="ltr"> priceCents</code> هو ما تدفعه فعلًا بعد الخصم،
            و<code dir="ltr">originalPriceCents</code> سعر المتجر قبل الخصم،
            و<code dir="ltr">discountPercent</code> نسبتك. الخصم يُطبق تلقائيًا
            عند إنشاء الطلب ويُحسب في الخادم مع تقريب لأقرب سنت — لا ترسل أي سعر
            من عندك. نسبتك تظهر أيضًا في رد <code dir="ltr">/balance</code>،
            وكل طلب يعيد <code dir="ltr">originalTotalCents</code> و
            <code dir="ltr">discountCents</code> حتى تعرف كم وفّرت.
          </p>
          <p>
            منتجات قسم التطبيقات تُسعَّر بالنقاط (<code dir="ltr">pricing: "points"</code>) ويظهر
            عدد نقاطها الافتراضي في <code dir="ltr">points</code>. السعر النهائي يُحسب دائمًا في
            الخادم وقت إنشاء الطلب.
          </p>
        </section>

        <section>
          <h2>رصيدك</h2>
          <pre dir="ltr">{code(`
curl https://technosell.cncabtan.prod.page/api/v1/balance \\
  -H "Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx"
          `)}</pre>
          <pre dir="ltr">{code(`
{ "data": { "customerId": 7, "name": "اسم الوكيل", "balanceCents": 10000, "discountPercent": 5, "currency": "USD" } }
          `)}</pre>
        </section>

        <section>
          <h2>إنشاء طلب شحن</h2>
          <pre dir="ltr">{code(`
curl -X POST https://technosell.cncabtan.prod.page/api/v1/orders \\
  -H "Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: my-order-0001" \\
  -d '{"productId": 42, "targetId": "5123456789"}'
          `)}</pre>
          <ul>
            <li><code dir="ltr">productId</code>: رقم المنتج من قائمة المنتجات.</li>
            <li><code dir="ltr">targetId</code>: معرّف اللاعب/الحساب المراد شحنه (يمكن إرساله باسم <code dir="ltr">playerId</code> أيضًا).</li>
            <li><code dir="ltr">quantity</code>: اختياري — عدد النقاط لمنتجات التطبيقات، أو إحدى الكميات المتاحة لبقية المنتجات. بدونه تُستخدم الكمية الافتراضية.</li>
          </ul>
          <pre dir="ltr">{code(`
{
  "data": {
    "id": 123,
    "orderNumber": "TS-API-...",
    "status": "pending",
    "totalCents": 4104,
    "originalTotalCents": 4320,
    "discountPercent": 5,
    "discountCents": 216,
    "currency": "USD",
    "balanceCents": 5680
  },
  "replay": false
}
          `)}</pre>
          <h3>عدم التكرار (Idempotency)</h3>
          <p>
            أرسل ترويسة <code dir="ltr">Idempotency-Key</code> بقيمة فريدة لكل طلب. إذا أعدت إرسال
            نفس الطلب بنفس المفتاح (مثلًا بعد انقطاع اتصال) ستحصل على نفس الطلب دون
            خصم ثانٍ، ويكون <code dir="ltr">replay: true</code>. استخدام نفس المفتاح لطلب مختلف
            يعيد خطأ <code dir="ltr">409</code>.
          </p>
        </section>

        <section>
          <h2>متابعة الطلبات</h2>
          <pre dir="ltr">{code(`
# طلب واحد
curl https://technosell.cncabtan.prod.page/api/v1/orders/123 \\
  -H "Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx"

# قائمة طلباتك (limit حتى 100، و offset للتصفح)
curl "https://technosell.cncabtan.prod.page/api/v1/orders?limit=50&offset=0" \\
  -H "Authorization: Bearer rsk_live_xxxxxxxxxxxxxxxx"
          `)}</pre>
          <p>
            حالات التنفيذ: <code dir="ltr">pending</code> بانتظار التنفيذ،
            <code dir="ltr"> manual_processing</code> قيد المعالجة/المراجعة،
            <code dir="ltr"> completed</code> مكتمل، <code dir="ltr">failed</code> فاشل.
          </p>
        </section>

        <section>
          <h2>الأخطاء والحدود</h2>
          <pre dir="ltr">{code(`
{ "error": { "code": "insufficient_balance", "message": "Insufficient balance", "messageAr": "رصيدك غير كافٍ لهذه العملية" } }
          `)}</pre>
          <ul>
            <li><code dir="ltr">401 invalid_api_key</code> — مفتاح غير صالح أو ملغي.</li>
            <li><code dir="ltr">402 insufficient_balance</code> — الرصيد لا يكفي، ولم يُنشأ طلب.</li>
            <li><code dir="ltr">400 bad_request</code> — مدخلات غير صالحة (كمية غير متاحة مثلًا).</li>
            <li><code dir="ltr">404 not_found</code> — منتج غير متاح أو طلب غير موجود.</li>
            <li><code dir="ltr">409 idempotency_conflict</code> — مفتاح عدم تكرار مستخدم لطلب مختلف.</li>
            <li><code dir="ltr">429 rate_limited</code> — تجاوزت 120 طلبًا بالدقيقة لكل مفتاح؛ انتظر ثم أعد المحاولة.</li>
          </ul>
        </section>
      </main>

      <footer className="api-docs-footer">
        <span>متجر «رصيد» — API الوكلاء</span>
        <a href="/">عودة إلى المتجر</a>
      </footer>
    </div>
  );
}
