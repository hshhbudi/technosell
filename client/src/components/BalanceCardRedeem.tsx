import { useState } from "react";
import { TicketPercent } from "lucide-react";
import { trpc } from "@/lib/trpc";

/** «عندي بطاقة رصيد» — redeem a balance card into the customer wallet. */
export default function BalanceCardRedeem() {
  const utils = trpc.useUtils();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const redeem = trpc.customer.redeemCard.useMutation({
    onSuccess: async (result) => {
      setMessage(
        `تمت إضافة $ ${(result.amountCents / 100).toFixed(2)} إلى رصيدك. رصيدك الآن $ ${(result.balanceCents / 100).toFixed(2)}`
      );
      setCode("");
      await utils.customer.me.invalidate();
    },
  });

  return (
    <form
      className="wallet-form card-redeem-form"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage("");
        if (code.trim()) redeem.mutate({ code: code.trim() });
      }}
    >
      <div className="card-redeem-head">
        <TicketPercent size={20} />
        <div>
          <strong>عندي بطاقة رصيد</strong>
          <small>اخدش البطاقة وأدخل الكود لينضاف مبلغها لرصيدك فورًا</small>
        </div>
      </div>
      <label>
        كود البطاقة
        <input
          dir="ltr"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="XXXX-XXXX-XXXX"
          maxLength={32}
          autoComplete="off"
          required
        />
      </label>
      {message && <p className="form-success">{message}</p>}
      {redeem.error && <p className="form-error">{redeem.error.message}</p>}
      <button
        className="primary-btn full"
        type="submit"
        disabled={redeem.isPending || !code.trim()}
      >
        {redeem.isPending ? "جارٍ التحقق..." : "استرداد البطاقة"}
      </button>
    </form>
  );
}
