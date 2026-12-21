import { useState } from "react";
import { Ban, Copy, KeyRound, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";

const money = (cents: number) => `$ ${(cents / 100).toFixed(2)}`;

export default function AdminResellerApi() {
  const keysQuery = trpc.admin.resellerApi.list.useQuery(undefined, { retry: false });
  const customersQuery = trpc.admin.customers.list.useQuery(undefined, { retry: false });
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const generate = trpc.admin.resellerApi.generate.useMutation({
    onSuccess: (result) => {
      setGeneratedKey(result.key);
      setName("");
      setError("");
      void keysQuery.refetch();
    },
    onError: (e) => setError(e.message),
  });
  const revoke = trpc.admin.resellerApi.revoke.useMutation({
    onSuccess: () => {
      setNotice("تم إلغاء المفتاح");
      void keysQuery.refetch();
    },
    onError: (e) => setError(e.message),
  });

  const keys = keysQuery.data ?? [];
  const customers = customersQuery.data ?? [];

  return (
    <section className="panel admin-api-panel">
      <div className="panel-head">
        <div>
          <h2>API الوكلاء</h2>
          <span>مفاتيح للوكلاء تخصم من رصيد حسابهم — وثائق الاستخدام على <a href="/api-docs" target="_blank" rel="noreferrer">/api-docs</a></span>
        </div>
        <div className="admin-heading-actions">
          <button className="secondary-btn" type="button" onClick={() => keysQuery.refetch()}>
            <RefreshCw size={15} /> تحديث
          </button>
          <span className="status-pill cyan">{keys.filter((k) => k.status === "active").length} مفتاح فعّال</span>
        </div>
      </div>

      {notice && <div className="admin-notice">{notice}</div>}
      {error && <div className="form-error">{error}</div>}

      <div className="admin-api-generate">
        <h3><KeyRound size={18} /> توليد مفتاح جديد</h3>
        <p>اختر حساب العميل/الوكيل، وسيُخصم ثمن طلباته عبر الـAPI من رصيد هذا الحساب. يظهر المفتاح مرة واحدة فقط — انسخه وسلّمه للوكيل فورًا.</p>
        <div className="admin-api-form">
          <label>
            حساب الوكيل
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} aria-label="حساب الوكيل">
              <option value="">اختر العميل...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName} — {c.email} — الرصيد {money(c.balanceCents)}
                </option>
              ))}
            </select>
          </label>
          <label>
            اسم المفتاح
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: متجر الوكيل أحمد"
              maxLength={120}
              aria-label="اسم المفتاح"
            />
          </label>
          <button
            className="primary-btn admin-api-generate-btn"
            type="button"
            disabled={generate.isPending || !customerId || !name.trim()}
            onClick={() => generate.mutate({ customerId: Number(customerId), name: name.trim() })}
          >
            {generate.isPending ? "جارٍ التوليد..." : "توليد المفتاح"}
          </button>
        </div>
        {generatedKey && (
          <div className="admin-api-generated" role="status">
            <strong>المفتاح الجديد — انسخه الآن، لن يظهر مرة أخرى:</strong>
            <code dir="ltr">{generatedKey}</code>
            <button
              className="secondary-btn"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(generatedKey);
                  setNotice("نُسخ المفتاح");
                } catch {
                  setError("تعذر النسخ التلقائي — انسخ المفتاح يدويًا");
                }
              }}
            >
              <Copy size={15} /> نسخ المفتاح
            </button>
          </div>
        )}
      </div>

      <h3 className="admin-cards-subtitle">المفاتيح</h3>
      {keysQuery.isLoading ? (
        <p className="admin-empty-recent">جارٍ تحميل المفاتيح...</p>
      ) : keys.length === 0 ? (
        <p className="admin-empty-recent">لا توجد مفاتيح API بعد — ولّد أول مفتاح لوكيل من الأعلى.</p>
      ) : (
        <div className="admin-api-list">
          {keys.map((k) => (
            <div className="admin-api-row" key={k.id}>
              <div className="admin-api-main">
                <b>{k.name}</b>
                <small>
                  {k.customerName} · {k.customerEmail} · الرصيد {money(k.balanceCents)}
                </small>
                <small>
                  أُنشئ {new Date(k.createdAt).toLocaleString("ar-SY")}
                  {k.lastUsedAt ? ` · آخر استخدام ${new Date(k.lastUsedAt).toLocaleString("ar-SY")}` : " · لم يُستخدم بعد"}
                </small>
              </div>
              <code className="admin-api-last4" dir="ltr">rsk_live_…{k.last4}</code>
              <span className={`admin-card-chip ${k.status === "active" ? "active" : "cancelled"}`}>
                {k.status === "active" ? "فعّال" : "ملغي"}
              </span>
              {k.status === "active" && (
                <button
                  className="text-btn admin-cards-cancel"
                  type="button"
                  disabled={revoke.isPending}
                  onClick={() => {
                    if (window.confirm(`إلغاء مفتاح «${k.name}»؟ سيتوقف الوكيل عن استخدام الـAPI فورًا.`)) {
                      revoke.mutate({ id: k.id });
                    }
                  }}
                >
                  <Ban size={15} /> إلغاء
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
