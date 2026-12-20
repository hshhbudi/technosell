import { useState } from "react";
import { Ban, Copy, Download, RefreshCw, TicketPercent } from "lucide-react";
import { trpc } from "@/lib/trpc";

const money = (cents: number) => `$ ${(cents / 100).toFixed(2)}`;
const DENOMINATIONS = [100, 500, 1000, 2500, 5000] as const;
const STATUS_LABEL: Record<string, string> = {
  active: "فعّالة",
  redeemed: "مستخدمة",
  cancelled: "ملغاة",
};

type GeneratedBatch = {
  batchId: number;
  amountCents: number;
  quantity: number;
  codes: string[];
};

export default function AdminBalanceCards() {
  const utils = trpc.useUtils();
  const stats = trpc.admin.balanceCards.stats.useQuery();
  const batches = trpc.admin.balanceCards.batches.useQuery();
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "redeemed" | "cancelled"
  >("all");
  const [search, setSearch] = useState("");
  const cards = trpc.admin.balanceCards.list.useQuery({
    status: statusFilter === "all" ? undefined : statusFilter,
    search: search.trim() || undefined,
  });

  const [amountCents, setAmountCents] = useState<number>(1000);
  const [quantity, setQuantity] = useState("20");
  const [label, setLabel] = useState("");
  const [generated, setGenerated] = useState<GeneratedBatch | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const invalidate = async () => {
    await Promise.all([
      utils.admin.balanceCards.stats.invalidate(),
      utils.admin.balanceCards.batches.invalidate(),
      utils.admin.balanceCards.list.invalidate(),
    ]);
  };

  const generate = trpc.admin.balanceCards.generate.useMutation({
    onSuccess: async (result) => {
      setGenerated(result);
      setError("");
      setMessage(
        "تم توليد البطاقات. انسخ الأكواد أو نزّلها الآن — لن تظهر مرة أخرى."
      );
      await invalidate();
    },
    onError: (err) => setError(err.message || "تعذر توليد البطاقات"),
  });

  const cancel = trpc.admin.balanceCards.cancel.useMutation({
    onSuccess: async () => {
      setMessage("تم إلغاء البطاقة");
      await invalidate();
    },
    onError: (err) => setError(err.message || "تعذر إلغاء البطاقة"),
  });

  const copyCodes = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.codes.join("\n"));
      setMessage("تم نسخ الأكواد");
    } catch {
      setError("تعذر النسخ، نزّل ملف CSV بدلًا من ذلك");
    }
  };

  const downloadCsv = () => {
    if (!generated) return;
    const rows = [
      "code,amount_usd,batch",
      ...generated.codes.map(
        (code) =>
          `${code},${(generated.amountCents / 100).toFixed(2)},${generated.batchId}`
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `raseed-cards-${generated.amountCents / 100}usd-batch${generated.batchId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = stats.data;

  return (
    <section className="panel admin-cards-panel">
      <div className="panel-head">
        <div>
          <h2>
            <TicketPercent size={20} /> بطاقات الرصيد
          </h2>
          <span>ولّد أكواد بطاقات للطباعة، وتابع استخدامها وإلغاءها</span>
        </div>
        <button
          className="secondary-btn"
          type="button"
          onClick={() => invalidate()}
        >
          <RefreshCw size={15} /> تحديث
        </button>
      </div>

      {message && <div className="admin-notice">{message}</div>}
      {error && <div className="form-error">{error}</div>}

      <form
        id="admin-cards-generate"
        className="admin-cards-generate"
        tabIndex={-1}
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          generate.mutate({
            amountCents,
            quantity: Math.trunc(Number(quantity) || 0),
            label: label.trim(),
          });
        }}
      >
        <div className="admin-cards-generate-head">
          <h3>توليد بطاقات جديدة</h3>
          <span>اختر الفئة والعدد، وستظهر الأكواد مرة واحدة للنسخ أو تنزيل CSV للطباعة</span>
        </div>
        <span className="admin-cards-field-label">فئة البطاقة</span>
        <div className="admin-cards-denoms" role="group" aria-label="فئة البطاقة">
          {DENOMINATIONS.map((value) => (
            <button
              key={value}
              type="button"
              className={amountCents === value ? "active" : ""}
              onClick={() => setAmountCents(value)}
            >
              ${value / 100}
            </button>
          ))}
        </div>
        <label>
          العدد (حتى 500)
          <input
            type="number"
            min="1"
            max="500"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
        <label>
          اسم الدفعة
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="مثال: دفعة محلات حمص"
            maxLength={120}
          />
        </label>
        <button
          className="primary-btn admin-cards-generate-btn"
          type="submit"
          disabled={generate.isPending}
        >
          {generate.isPending ? "جارٍ التوليد..." : "توليد البطاقات"}
        </button>
      </form>

      {generated && (
        <div className="admin-cards-generated">
          <div className="admin-cards-generated-head">
            <b>
              أكواد دفعة #{generated.batchId} — {generated.quantity} بطاقة ×{" "}
              {money(generated.amountCents)}
            </b>
            <span>تظهر مرة واحدة فقط</span>
          </div>
          <textarea
            readOnly
            dir="ltr"
            rows={Math.min(10, generated.codes.length)}
            value={generated.codes.join("\n")}
            aria-label="أكواد البطاقات المولدة"
          />
          <div className="admin-cards-generated-actions">
            <button className="secondary-btn" type="button" onClick={copyCodes}>
              <Copy size={15} /> نسخ الأكواد
            </button>
            <button className="primary-btn" type="button" onClick={downloadCsv}>
              <Download size={15} /> تنزيل CSV للطباعة
            </button>
            <button
              className="secondary-btn"
              type="button"
              onClick={() => setGenerated(null)}
            >
              إخفاء الأكواد
            </button>
          </div>
        </div>
      )}

      <div className="admin-cards-stats">
        <div>
          <b>{s?.activeCount ?? 0}</b>
          <span>بطاقة فعّالة<br/><bdi dir="ltr">{money(s?.activeValueCents ?? 0)}</bdi></span>
        </div>
        <div>
          <b>{s?.redeemedCount ?? 0}</b>
          <span>مستخدمة<br/><bdi dir="ltr">{money(s?.redeemedValueCents ?? 0)}</bdi></span>
        </div>
        <div>
          <b>{s?.cancelledCount ?? 0}</b>
          <span>ملغاة</span>
        </div>
      </div>

      <h3 className="admin-cards-subtitle">الدفعات</h3>
      {(batches.data ?? []).length === 0 ? (
        <p className="admin-empty-recent">لا توجد دفعات بطاقات بعد</p>
      ) : (
        <div className="admin-cards-batches">
          {(batches.data ?? []).map((batch) => (
            <div className="admin-cards-batch" key={batch.id}>
              <div>
                <b>{batch.label}</b>
                <small>
                  #{batch.id} · {money(batch.amountCents)} × {batch.quantity} ·{" "}
                  {new Date(batch.createdAt).toLocaleDateString("ar-SY")}
                </small>
              </div>
              <span className="admin-card-chip active">{batch.active} فعّالة</span>
              <span className="admin-card-chip redeemed">
                {batch.redeemed} مستخدمة
              </span>
              <span className="admin-card-chip cancelled">
                {batch.cancelled} ملغاة
              </span>
            </div>
          ))}
        </div>
      )}

      <h3 className="admin-cards-subtitle">البطاقات</h3>
      <div className="admin-cards-filters">
        <div
          className="admin-order-filter-chips"
          role="group"
          aria-label="تصفية البطاقات حسب الحالة"
        >
          {(
            [
              ["الكل", "all"],
              ["فعّالة", "active"],
              ["مستخدمة", "redeemed"],
              ["ملغاة", "cancelled"],
            ] as const
          ).map(([labelText, value]) => (
            <button
              type="button"
              key={value}
              className={statusFilter === value ? "active" : ""}
              onClick={() => setStatusFilter(value)}
            >
              {labelText}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث بآخر 4 أحرف من الكود"
          maxLength={32}
          aria-label="بحث البطاقات بآخر أربعة أحرف"
        />
      </div>

      {cards.isLoading ? (
        <p className="admin-empty-recent">جارٍ تحميل البطاقات...</p>
      ) : (cards.data ?? []).length === 0 ? (
        <p className="admin-empty-recent">لا توجد بطاقات مطابقة</p>
      ) : (
        <div className="admin-cards-list">
          {(cards.data ?? []).map((card) => (
            <div className="admin-cards-row" key={card.id}>
              <span className="admin-cards-code" dir="ltr">
                ••••-••••-{card.last4}
              </span>
              <strong>{money(card.amountCents)}</strong>
              <span className={`admin-card-chip ${card.status}`}>
                {STATUS_LABEL[card.status]}
              </span>
              <small>
                {card.batchLabel ?? `دفعة #${card.batchId}`}
                {card.status === "redeemed" &&
                  card.redeemedByName &&
                  ` · استردها ${card.redeemedByName}`}
                {card.redeemedAt &&
                  ` · ${new Date(card.redeemedAt).toLocaleDateString("ar-SY")}`}
              </small>
              {card.status === "active" && (
                <button
                  className="secondary-btn admin-cards-cancel"
                  type="button"
                  disabled={cancel.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `إلغاء البطاقة المنتهية بـ ${card.last4}؟ لن تعمل بعدها.`
                      )
                    ) {
                      cancel.mutate({ id: card.id });
                    }
                  }}
                >
                  <Ban size={14} /> إلغاء
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
