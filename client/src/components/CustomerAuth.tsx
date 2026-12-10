import { useState } from "react";
import { UserRound, X, LogOut, Save, KeyRound, ChevronDown, ChevronUp } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { firebaseAuth, firebaseEnabled } from "@/firebase";

type Props = {
  onClose: () => void;
  onSuccess?: () => void | Promise<void>;
};
type CustomerOrder = { id:number; orderNumber:string; items:string; total:number; paymentStatus:"pending"|"confirmed"|"rejected"; executionStatus:"pending"|"manual_processing"|"completed"|"failed"; ownerNote:string|null; supplierOrderId?:string|null; supplierStatus?:string|null; supplierAttempts?:number; createdAt:string|Date };
const orderItems=(items:string):Array<{name?:string;targetId?:string;quantity?:string|number;price?:number;category?:string}>=>{try{return JSON.parse(items)||[]}catch{return []}};
const orderTitle=(items:string)=>orderItems(items)[0]?.name||"عملية شحن";
const supplierState=(status?:string|null)=>status==="accept"?"تم قبول الشحن":status==="reject"?"مرفوض من المزوّد":status==="wait"?"بانتظار التنفيذ":status==="sending"?"جارٍ الإرسال":status||"قيد الإرسال";
const orderState=(order:CustomerOrder)=>{
  if(order.executionStatus==="completed") return {label:"مكتملة",className:"completed"};
  if(order.executionStatus==="failed"||order.paymentStatus==="rejected") return {label:"فاشلة",className:"failed"};
  if(order.paymentStatus==="pending") return {label:"بانتظار تأكيد الدفع",className:"pending"};
  return {label:"قيد التنفيذ",className:"processing"};
};
export default function CustomerAuth({ onClose }: Props) {
  const utils = trpc.useUtils();
  const me = trpc.customer.me.useQuery();
  const customerOrders = trpc.customer.orders.useQuery(undefined, { enabled: Boolean(me.data), refetchInterval: 20000 });
  const login = trpc.customer.login.useMutation({ onSuccess: async () => { await utils.customer.me.invalidate(); onClose(); } });
  const firebaseLogin = trpc.customer.firebaseLogin.useMutation({ onSuccess: async () => { await utils.customer.me.invalidate(); onClose(); } });
  const register = trpc.customer.register.useMutation({ onSuccess: async () => { await utils.customer.me.invalidate(); onClose(); } });
  const logout = trpc.customer.logout.useMutation({ onSuccess: () => { utils.customer.me.setData(undefined, undefined); onClose(); } });
  const changePassword = trpc.customer.changePassword.useMutation({ onSuccess: () => { setPasswordMessage("تم تغيير كلمة المرور بنجاح"); setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" }); } });
  const walletTopup = trpc.customer.requestWalletTopup.useMutation({ onSuccess: async () => { setWalletMessage("تم إرسال طلب تعبئة الرصيد إلى المالك"); setWalletAmount(""); setWalletReference(""); await customerOrders.refetch(); } });
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ displayName: "", email: "", password: "", phone: "", freeFireId: "", pubgId: "", pubgServerId: "", takaId: "", bigoId: "", referralCode: new URLSearchParams(window.location.search).get("ref") || "" });
  const [walletAmount, setWalletAmount] = useState(""); const [walletReference, setWalletReference] = useState(""); const [walletProofData, setWalletProofData] = useState(""); const [walletMessage, setWalletMessage] = useState(""); const [passwordForm, setPasswordForm] = useState({currentPassword:"",newPassword:"",confirmPassword:""}); const [passwordMessage, setPasswordMessage] = useState(""); const [expandedOrderId, setExpandedOrderId] = useState<number|null>(null);
  const shamCashAddress = "d55696a4039860d6433a735fb6e0469c";
  const copyShamCashAddress = async () => {
    try {
      await navigator.clipboard.writeText(shamCashAddress);
      setWalletMessage("تم نسخ عنوان شام كاش");
    } catch {
      setWalletMessage("انسخ العنوان يدويًا من أسفل الصورة");
    }
  };
  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(v => ({ ...v, [key]: e.target.value }));
  const displaySavedId = (value: string | null | undefined) => value && !value.includes("@") ? value : null;
  if (me.data) return <div className="overlay"><div className="customer-modal"><button className="close-btn" onClick={onClose}><X/></button><span className="eyebrow">حسابك محفوظ</span><h2>مرحبًا {me.data.displayName}</h2><div className="wallet-balance"><span>رصيدك الحالي</span><strong>$ {(me.data.balanceCents/100).toFixed(2)}</strong></div><p className="modal-copy">استخدم رصيدك للشحن المباشر، أو اطلب تعبئة الرصيد من المالك.</p><div className="saved-ids">{[["Free Fire", displaySavedId(me.data.freeFireId)],["PUBG", displaySavedId(me.data.pubgId)],["Taka", displaySavedId(me.data.takaId)],["Bigo Live", displaySavedId(me.data.bigoId)]].filter(([,value])=>value).map(([name,value])=><div key={name}><b>{name}</b><span>{value}</span></div>)}</div><form className="wallet-form" onSubmit={e=>{e.preventDefault();const amount=Math.round(Number(walletAmount)*100);if(amount>0)walletTopup.mutate({amountCents:amount,paymentReference:walletReference||undefined,paymentProofData:walletProofData||undefined})}}><div className="shamcash-box"><strong>تعبئة الرصيد عبر شام كاش</strong><button type="button" className="shamcash-qr-button" onClick={copyShamCashAddress} aria-label="نسخ عنوان شام كاش"><img src="/shamcash-qr.jpg" alt="باركود الدفع عبر شام كاش" loading="lazy"/></button><button type="button" className="shamcash-address-copy" onClick={copyShamCashAddress} title="اضغط لنسخ العنوان">{shamCashAddress}</button><small>حوّل المبلغ ثم اضغط العنوان لنسخه، وبعدها اكتب رقم العملية ليعتمده المالك.</small></div><label>مبلغ التعبئة بالدولار<input required type="number" min="1" step="0.01" value={walletAmount} onChange={e=>setWalletAmount(e.target.value)} placeholder="مثال: 10"/></label><label>رقم عملية شام كاش<input value={walletReference} onChange={e=>setWalletReference(e.target.value)} placeholder="رقم العملية"/></label><label>إثبات الدفع — صورة أو PDF<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={e=>{const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>setWalletProofData(String(reader.result));reader.readAsDataURL(file)}}/></label>{walletMessage&&<p className="form-success">{walletMessage}</p>}{walletTopup.error&&<p className="form-error">{walletTopup.error.message}</p>}<button className="secondary-btn full" disabled={walletTopup.isPending}>{walletTopup.isPending?"جارٍ إرسال الطلب...":"طلب تعبئة الرصيد"}</button></form><section className="customer-orders"><div className="customer-orders-head"><strong>تتبّع الطلبات</strong><button type="button" onClick={()=>customerOrders.refetch()}>تحديث</button></div>{customerOrders.isLoading?<p className="modal-copy">جاري تحميل العمليات...</p>:customerOrders.data?.length?customerOrders.data.map((order:CustomerOrder)=>{const state=orderState(order);return <div className={`customer-order ${expandedOrderId===order.id?"expanded":""}`} key={order.id}><button type="button" className="customer-order-summary" onClick={()=>setExpandedOrderId(expandedOrderId===order.id?null:order.id)}><div><strong>{orderTitle(order.items)}</strong><small>{order.orderNumber} · {new Date(order.createdAt).toLocaleDateString("ar-SY")}</small></div><div><b className={`customer-order-status ${state.className}`}>{state.label}</b><span>${(order.total/100).toFixed(2)}</span></div>{expandedOrderId===order.id?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>{expandedOrderId===order.id&&<div className="customer-order-details">{orderItems(order.items).map((item,index)=><div className="order-detail-row" key={index}><span>المنتج</span><strong>{item.name||"شحن رقمي"}</strong>{item.targetId&&<><span>المعرّف</span><strong>{item.targetId}</strong></>}{item.quantity!=null&&<><span>الكمية</span><strong>{String(item.quantity)}</strong></>}</div>)}<div className="order-detail-meta"><span>حالة الدفع</span><strong>{order.paymentStatus==="confirmed"?"مؤكد":order.paymentStatus==="rejected"?"مرفوض":"بانتظار التأكيد"}</strong><span>حالة Fast4Top</span><strong>{supplierState(order.supplierStatus)}</strong>{order.supplierOrderId&&<><span>رقم المزوّد</span><strong>{order.supplierOrderId}</strong></>}{order.supplierAttempts!=null&&<><span>المحاولات</span><strong>{order.supplierAttempts}</strong></>}{order.ownerNote&&<><span>ملاحظة</span><strong>{order.ownerNote}</strong></>}</div></div>}</div>}):<p className="modal-copy">لا توجد عمليات شحن بعد.</p>}</section>
<form className="password-form" onSubmit={e=>{e.preventDefault();setPasswordMessage("");if(passwordForm.newPassword!==passwordForm.confirmPassword){setPasswordMessage("كلمتا المرور الجديدتان غير متطابقتين");return}changePassword.mutate({currentPassword:passwordForm.currentPassword,newPassword:passwordForm.newPassword})}}><strong><KeyRound size={16}/> تغيير كلمة المرور</strong><input required type="password" minLength={1} placeholder="كلمة المرور الحالية" value={passwordForm.currentPassword} onChange={e=>setPasswordForm(v=>({...v,currentPassword:e.target.value}))}/><input required type="password" minLength={8} placeholder="كلمة المرور الجديدة - 8 أحرف" value={passwordForm.newPassword} onChange={e=>setPasswordForm(v=>({...v,newPassword:e.target.value}))}/><input required type="password" minLength={8} placeholder="تأكيد كلمة المرور الجديدة" value={passwordForm.confirmPassword} onChange={e=>setPasswordForm(v=>({...v,confirmPassword:e.target.value}))}/>{passwordMessage&&<p className={passwordMessage.includes("نجاح")?"form-success":"form-error"}>{passwordMessage}</p>}<button className="secondary-btn full" disabled={changePassword.isPending}>{changePassword.isPending?"جارٍ الحفظ...":"حفظ كلمة المرور"}</button></form><button className="primary-btn full" onClick={()=>logout.mutate()}>تسجيل الخروج <LogOut size={16}/></button></div></div>;
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (mode === "login") login.mutate({ email: form.email, password: form.password }); else register.mutate(form); };
  const error = login.error?.message || register.error?.message || firebaseLogin.error?.message;
  const signInWithGoogle = async () => {
    if (!firebaseAuth || !firebaseEnabled) { setPasswordMessage("لم تتم إضافة إعدادات Firebase للواجهة بعد"); return; }
    setPasswordMessage("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(firebaseAuth, provider);
      firebaseLogin.mutate({ idToken: await credential.user.getIdToken(), referralCode: form.referralCode || undefined });
    } catch (googleError) {
      const code = googleError && typeof googleError === "object" && "code" in googleError
        ? String((googleError as { code?: unknown }).code)
        : "";
      setPasswordMessage(
        code === "auth/unauthorized-domain"
          ? "هذا النطاق غير مضاف في Firebase. أضف technosell.cncabtan.prod.page إلى Authorized domains ثم أعد المحاولة."
          : googleError instanceof Error
            ? googleError.message
            : "تعذر تسجيل الدخول باستخدام Google"
      );
    }
  };
  const signInWithFirebase = async () => {
    if (!firebaseAuth || !firebaseEnabled) { setPasswordMessage("لم تتم إضافة إعدادات Firebase للواجهة بعد"); return; }
    setPasswordMessage("");
    try {
      const credential = await signInWithEmailAndPassword(firebaseAuth, form.email, form.password);
      firebaseLogin.mutate({ idToken: await credential.user.getIdToken() });
    } catch (firebaseError) {
      setPasswordMessage(firebaseError instanceof Error ? firebaseError.message : "تعذر تسجيل الدخول عبر Firebase");
    }
  };
  return <div className="overlay"><div className="customer-modal"><button className="close-btn" onClick={onClose}><X/></button><div className="customer-icon"><UserRound/></div><span className="eyebrow">حساب رصيد</span><h2>{mode === "login" ? "تسجيل دخول الزبون" : "إنشاء حساب جديد"}</h2><p className="modal-copy">احفظ اسمك ومعرّفات الشحن لتصل لطلباتك بسرعة.</p><div className="auth-tabs"><button className={mode === "login" ? "active" : ""} onClick={()=>setMode("login")}>دخول</button><button className={mode === "register" ? "active" : ""} onClick={()=>setMode("register")}>حساب جديد</button></div><form onSubmit={submit} className="customer-form">{mode === "register" && <><label>الاسم الظاهر<input required value={form.displayName} onChange={update("displayName")} placeholder="اسمك داخل المتجر"/></label><label>رقم الهاتف<input value={form.phone} onChange={update("phone")} placeholder="09xx xxx xxx"/></label><label>كود الإحالة (اختياري)<input value={form.referralCode} onChange={update("referralCode")} placeholder="يُملأ تلقائيًا من رابط الدعوة"/></label></>}<label>البريد الإلكتروني<input required type="email" value={form.email} onChange={update("email")} placeholder="name@example.com"/></label><label>كلمة المرور<input required type="password" minLength={8} value={form.password} onChange={update("password")} placeholder="8 أحرف على الأقل"/></label>{mode === "register" && <div className="saved-fields"><strong>معرّفاتك — اختيارية ويمكن تعديلها لاحقًا</strong><label>Free Fire Player ID<input value={form.freeFireId} onChange={update("freeFireId")} /></label><label>PUBG Player ID<input value={form.pubgId} onChange={update("pubgId")} /></label><label>PUBG Server ID<input value={form.pubgServerId} onChange={update("pubgServerId")} /></label><label>Taka UID<input value={form.takaId} onChange={update("takaId")} /></label><label>Bigo Live ID<input value={form.bigoId} onChange={update("bigoId")} /></label></div>}{error&&<p className="form-error">{error}</p>}{passwordMessage&&<p className="form-error">{passwordMessage}</p>}<button className="primary-btn full" disabled={login.isPending || register.isPending}>{mode === "login" ? "دخول آمن" : "إنشاء الحساب"}<Save size={16}/></button></form>{mode === "login"&&<><button type="button" className="secondary-btn full google-signin-btn" disabled={firebaseLogin.isPending} onClick={signInWithGoogle}><span className="google-mark" aria-hidden="true"><svg viewBox="0 0 48 48" role="img"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.45 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.93c-.58 2.96-2.26 5.48-4.74 7.18l7.73 6C44.42 37.96 46.98 31.84 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.55-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg></span><span>{firebaseLogin.isPending?"جارٍ التحقق...":"المتابعة باستخدام Google"}</span></button><button type="button" className="secondary-btn full" disabled={firebaseLogin.isPending} onClick={signInWithFirebase}>الدخول عبر Firebase بالبريد</button></>}</div></div>;
}
