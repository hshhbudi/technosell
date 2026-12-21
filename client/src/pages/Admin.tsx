import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BadgePercent, Bell, Box, CalendarDays, CheckCircle2, Clock3, CreditCard, Gamepad2, Headset, LayoutDashboard, LogOut, Moon, Sun, Zap, Package, Plus, RefreshCw, Search, ShoppingBag, Settings, Smartphone, TicketPercent, Trash2, TrendingUp, Users, WalletCards, X, KeyRound } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import AdminBalanceCards from "@/components/AdminBalanceCards";
import AdminResellerApi from "@/components/AdminResellerApi";
import {
  appPointPriceCents,
  appPointsStep,
  appPointsTotalCents,
  appPointsValue,
  formatPointPrice,
} from "@shared/points";

const money=(cents:number)=>`$ ${(cents/100).toFixed(2)}`;
const isSyriaTopupOrder=(items:string)=>items.includes('"category":"شحن ألعاب"')||items.includes('"category":"شحن تطبيقات"');
const isWalletTopupOrder=(items:string)=>items.includes('"category":"تعبئة الرصيد"');
const isGameProduct=(category:string,name="",subcategory="")=>/(ألعاب|العاب|game|games|gaming)/i.test(category)||/(pubg|ببجي|free\s*fire|فري\s*فاير|jawaker|جواكر|call\s*of\s*duty|mobile\s*legends|mlbb|roblox|minecraft|fortnite|steam|playstation|xbox|valorant|genshin)/i.test(`${name} ${subcategory}`);
const isLiveAppProduct=(category:string,name="",subcategory="")=>/(haya|kwai|likee|bigo|tiktok|poppo|mico|chamet|yalla\s*live|buzzcast|liveme|nonolive|uplive|live\s*stream|تطبيق|app|application|social|بث\s*مباشر)/i.test(`${category} ${name} ${subcategory}`);
const paymentStatusLabel=(status:string)=>status==="confirmed"?"الدفع مؤكد":status==="rejected"?"الدفع مرفوض":"بانتظار الدفع";
const supplierStatusLabel=(status?:string|null)=>status==="accept"?"مقبول لدى Fast4Top":status==="wait"?"قيد التنفيذ لدى Fast4Top":status==="reject"?"مرفوض من Fast4Top":status==="sending"?"جارٍ الإرسال إلى Fast4Top":status==="review"?"يحتاج مراجعة":"لم يُرسل بعد";
const executionStatusLabel=(status:string)=>status==="completed"?"مكتمل":status==="failed"?"فاشل":status==="manual_processing"?"قيد المعالجة":"بانتظار التنفيذ";

type FormState={name:string;category:string;description:string;priceUsd:string;oldPrice:string;stock:string;isDigital:boolean;tag:string;imageData:string};
const emptyForm:FormState={name:"",category:"التطبيقات",description:"",priceUsd:"",oldPrice:"",stock:"0",isDigital:true,tag:"",imageData:""};
const supplierFolders = ["الألعاب","التطبيقات","البطاقات الرقمية","العملات الرقمية","تفعيل الأرقام","السوشيال ميديا","الخدمات السورية","الخدمات والاتصالات","مزودات الإنترنت","التصميم","خدمات رقمية"] as const;
const adminSections=[
  {id:"dashboard",label:"الرئيسية",hint:"نظرة عامة",icon:<LayoutDashboard size={17}/>},
  {id:"games",label:"الألعاب",hint:"كتالوج الألعاب",icon:<Gamepad2 size={17}/>},
  {id:"apps",label:"التطبيقات",hint:"كتالوج التطبيقات",icon:<Smartphone size={17}/>},
  {id:"products",label:"المنتجات",hint:"الهواتف والإكسسوارات",icon:<ShoppingBag size={17}/>},
  {id:"offers",label:"العروض",hint:"الأسعار المميزة",icon:<BadgePercent size={17}/>},
  {id:"payments",label:"الدفع",hint:"طلبات العملاء",icon:<CreditCard size={17}/>},
  {id:"balance",label:"الرصيد",hint:"تعبئة العملاء",icon:<WalletCards size={17}/>},
  {id:"cards",label:"بطاقات الرصيد",hint:"أكواد للطباعة",icon:<TicketPercent size={17}/>},
  {id:"api",label:"API الوكلاء",hint:"مفاتيح للوكلاء",icon:<KeyRound size={17}/>},
] as const;

function compressProductImage(file: File, onDone: (data: string) => void, onError: (message: string) => void) {
  if (!file.type.startsWith("image/")) { onError("اختر ملف صورة صالحًا"); return; }
  const reader = new FileReader();
  reader.onerror = () => onError("تعذر قراءة الصورة من الهاتف");
  reader.onload = () => {
    const image = new Image();
    image.onerror = () => onError("تعذر معالجة الصورة، جرّب صورة أخرى");
    image.onload = () => {
      const maxSide = 1000;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) { onError("تعذر تجهيز الصورة"); return; }
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL("image/jpeg", 0.68);
      if (data.length > 1_400_000) data = canvas.toDataURL("image/jpeg", 0.5);
      if (data.length > 1_800_000) { onError("الصورة ما زالت كبيرة؛ اختر صورة أصغر أو التقطها بدقة أقل"); return; }
      onDone(data);
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
}

type AppPointsProduct = {
  id: number;
  points?: number | null;
  quantity?: number | null;
  supplierPriceCents: number;
  markupPercent: number;
  sellingPriceCents: number;
};

/**
 * تحكم المالك بعدد نقاط منتج تطبيق: أزرار (+) و(−) وإدخال يدوي.
 * السعر يُعاد احتسابه من سعر المورد وسعر النقطة، ثم يُحفظ في قاعدة البيانات.
 */
function AppPointsControl({
  product,
  saving,
  onSave,
}: {
  product: AppPointsProduct;
  saving: boolean;
  onSave: (points: number) => void;
}) {
  const savedPoints = appPointsValue(product);
  const [draft, setDraft] = useState(String(savedPoints));

  useEffect(() => {
    setDraft(String(savedPoints));
  }, [product.id, savedPoints]);

  const current = Math.max(1, Math.trunc(Number(draft) || savedPoints));
  const step = appPointsStep(current);
  const pricing = {
    supplierPriceCents: product.supplierPriceCents,
    markupPercent: product.markupPercent,
    quantity: product.quantity,
    points: product.points,
  };
  const projected =
    current === savedPoints
      ? product.sellingPriceCents
      : appPointsTotalCents(pricing, current);

  const commit = (value: number) => {
    const next = Math.max(1, Math.trunc(value));
    setDraft(String(next));

    if (next !== savedPoints) onSave(next);
  };

  return (
    <div className="app-points-control">
      <span>عدد نقاط التطبيق</span>
      <div className="points-stepper">
        <button
          type="button"
          className="points-step-btn"
          aria-label={`إنقاص ${step} نقطة`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => commit(current - step)}
          disabled={saving || current <= 1}
        >
          −
        </button>
        <input
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={() => commit(Number(draft) || savedPoints)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(Number(draft) || savedPoints);
            }
          }}
          aria-label="عدد نقاط التطبيق"
          disabled={saving}
        />
        <button
          type="button"
          className="points-step-btn"
          aria-label={`زيادة ${step} نقطة`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => commit(current + step)}
          disabled={saving}
        >
          +
        </button>
      </div>
      <small>
        <span>سعر النقطة: {formatPointPrice(appPointPriceCents(pricing))}</span>
        <span>السعر بعد التعديل: {money(projected)}</span>
        {saving && <b className="app-points-saving"> — جارٍ الحفظ...</b>}
      </small>
    </div>
  );
}

export default function Admin() {
  const auth = useAuth();
  const localLogin = trpc.adminLocal.login.useMutation({ onSuccess: () => window.location.reload() });
  const access = trpc.admin.access.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), retry: false });
  const claim = trpc.admin.claim.useMutation({ onSuccess: (result) => { if (result.claimed) window.location.reload(); } });
  const productsQuery = trpc.admin.products.list.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), retry: false });
  const supplierAdminCatalogQuery = trpc.supplier.adminCatalog.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), staleTime: 30_000, retry: false });
  const categoryOverridesQuery = trpc.supplier.categoryOverrides.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), staleTime: 30_000, retry: false });
  const supplierProfileQuery = trpc.supplier.profile.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), refetchInterval: 60_000, retry: false });
  const ordersQuery = trpc.admin.orders.list.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), retry: false, refetchInterval: 15_000 });
  const customersQuery = trpc.admin.customers.list.useQuery(undefined, { enabled: Boolean(auth.user?.role === "admin"), retry: false });
  const [balanceAmounts, setBalanceAmounts] = useState<Record<number, string>>({});
  const adjustCustomerBalance = trpc.admin.customers.adjustBalance.useMutation({
    onSuccess: async () => {
      setNotice("تم تحديث رصيد العميل");
      setBalanceAmounts({});
      await customersQuery.refetch();
    },
    onError: (err) => setError(err.message || "تعذر تحديث رصيد العميل"),
  });
  const updateOrder = trpc.admin.orders.updateStatus.useMutation({ onSuccess: ()=>ordersQuery.refetch() });
  const [ownerSoundEnabled, setOwnerSoundEnabled] = useState(false);
  // نفس اختيار الوضع الليلي/النهاري في المتجر (raseed-theme)، والليلي افتراضي.
  const [lightMode, setLightMode] = useState<boolean>(() => { try { return localStorage.getItem("raseed-theme") === "light"; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem("raseed-theme", lightMode ? "light" : "dark"); } catch {} document.documentElement.classList.toggle("raseed-light", lightMode); }, [lightMode]);
  const themeToggle = <button type="button" className="icon-btn admin-theme-toggle" title={lightMode ? "الوضع الليلي" : "الوضع النهاري"} aria-label={lightMode ? "تفعيل الوضع الليلي" : "تفعيل الوضع النهاري"} onClick={() => setLightMode(v => !v)}>{lightMode ? <Moon size={20}/> : <Sun size={20}/>}</button>;
  const knownPendingWalletIds = useRef<Set<number> | null>(null);
  const ownerAudioContext = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (auth.user?.role !== "admin") return;
    const pendingWalletOrders = (ordersQuery.data ?? []).filter(order => order.paymentStatus === "pending" && isWalletTopupOrder(order.items));
    const currentIds = new Set(pendingWalletOrders.map(order => order.id));
    const previousIds = knownPendingWalletIds.current;
    const newOrders = previousIds ? pendingWalletOrders.filter(order => !previousIds.has(order.id)) : [];
    knownPendingWalletIds.current = currentIds;
    if (!ownerSoundEnabled || newOrders.length === 0) return;

    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      const audio = ownerAudioContext.current ?? new AudioContextClass();
      ownerAudioContext.current = audio;
      void audio.resume().then(() => {
        const now = audio.currentTime;
        [0, 0.18, 0.36].forEach((offset, index) => {
          const oscillator = audio.createOscillator();
          const gain = audio.createGain();
          oscillator.type = "sine";
          oscillator.frequency.value = index === 1 ? 880 : 660;
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
          oscillator.connect(gain).connect(audio.destination);
          oscillator.start(now + offset);
          oscillator.stop(now + offset + 0.15);
        });
      });
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("طلب تعبئة رصيد جديد", { body: `${newOrders[0].customerName} أرسل طلب تعبئة رصيد`, tag: "raseed-wallet-topup" });
    }
  }, [auth.user?.role, ordersQuery.data, ownerSoundEnabled]);
  const utils = trpc.useUtils();
  const syncSupplier = trpc.supplier.sync.useMutation({
    onSuccess: async (result) => {
      setNotice(`اكتملت مزامنة كتالوج Fast4Top بالكامل: ${result.total ?? 0} من المورد، ${result.inserted ?? 0} جديد، ${result.updated ?? 0} محدّث، ${result.skipped ?? 0} تم تخطيه`);
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذرت مزامنة كتالوج Fast4Top"),
  });
  const setSupplierStoreSection = trpc.supplier.setStoreSection.useMutation({
    onSuccess: async () => {
      setNotice("تم نقل المنتج إلى القسم المحدد");
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر تغيير قسم المنتج"),
  });
  const moveSupplierFolder = trpc.supplier.moveFolderProducts.useMutation({
    onSuccess: async (result) => {
      setNotice(`تم نقل ${result.moved} منتج من «${result.fromSection}» إلى «${result.toSection}»`);
      setSupplierSyncSection(result.toSection);
      setSupplierView("all");
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر نقل منتجات المجلد"),
  });
  const setSupplierImage = trpc.supplier.setImage.useMutation({
    onSuccess: async () => {
      setNotice("تم حفظ صورة المنتج");
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر حفظ صورة المنتج"),
  });
  const setSupplierEnabled = trpc.supplier.setEnabled.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر تحديث حالة المنتج"),
  });
  const setSupplierSelection = trpc.supplier.setSelection.useMutation({
    onSuccess: async (_result, variables) => {
      setNotice(variables.selected ? "تمت إضافة المنتج إلى قائمة المنتجات المختارة" : "تمت إزالة المنتج من قائمة المنتجات المختارة");
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر تحديث المنتجات المختارة"),
  });
  const setSupplierPoints = trpc.supplier.setPoints.useMutation({
    onSuccess: async () => {
      setError("");
      setNotice("تم حفظ عدد النقاط وإعادة احتساب سعر التطبيق");
      setTimeout(() => setNotice(""), 3200);
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر حفظ عدد النقاط"),
  });
  const saveSupplierCategory = trpc.supplier.saveCategory.useMutation({
    onSuccess: async () => {
      setCategoryEdit(null);
      setNotice("تم حفظ اسم وصورة القسم");
      await Promise.all([utils.supplier.categoryOverrides.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر حفظ إعدادات القسم"),
  });
  const setSupplierCategoryEnabled = trpc.supplier.setCategoryEnabled.useMutation({
    onSuccess: async (_result, variables) => {
      setNotice(variables.enabled ? `تم تفعيل قسم ${variables.category} بالكامل` : `تم إخفاء قسم ${variables.category} من المتجر`);
      await Promise.all([utils.supplier.adminCatalog.invalidate(), utils.supplier.catalog.invalidate()]);
    },
    onError: (err) => setError(err.message || "تعذر تحديث القسم"),
  });
  const createProduct = trpc.admin.products.create.useMutation({ onSuccess: async()=>{ setForm(emptyForm); setFormOpen(false); setError(""); setNotice("تمت إضافة المنتج وظهر الآن في المتجر"); setTimeout(()=>setNotice(""),3500); await utils.admin.products.list.invalidate(); }, onError: (err)=>setError(err.message || "تعذر حفظ المنتج، حاول مرة أخرى") });

const updateProduct = trpc.admin.products.update.useMutation({ onSuccess: async()=>{ setForm(emptyForm); setFormOpen(false); setError(""); await utils.admin.products.list.invalidate(); }, onError: (err)=>setError(err.message || "تعذر تعديل المنتج، حاول مرة أخرى") });

const removeProduct = trpc.admin.products.delete.useMutation({ onSuccess: async()=>{ setNotice("تم حذف المنتج من المتجر"); setTimeout(()=>setNotice(""),3000); await utils.admin.products.list.invalidate(); } });
  const transfer = trpc.admin.transferOwnership.useMutation({ onSuccess: () => { setTransferOpen(false); setTransferEmail(""); auth.logout(); } });
  const addAdmin = trpc.admin.addAdmin.useMutation({ onSuccess: () => { setTransferOpen(false); setTransferEmail(""); setError("تمت إضافة المدير المشارك بنجاح"); }, onError: e=>setError(e.message) });
  const [salesPeriod,setSalesPeriod]=useState<7|30|90|365>(7); const [formOpen,setFormOpen]=useState(false); const [form,setForm]=useState<FormState>(emptyForm); const [editingId,setEditingId]=useState<number|null>(null); const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [activeSection,setActiveSection]=useState<"dashboard"|"games"|"apps"|"products"|"offers"|"payments"|"balance"|"customers"|"settings"|"reports"|"cards"|"api">("dashboard"); const [productSort,setProductSort]=useState<"default"|"name-asc"|"name-desc"|"price-asc"|"price-desc">("default"); const [transferOpen,setTransferOpen]=useState(false); const [transferEmail,setTransferEmail]=useState(""); const [localEmail,setLocalEmail]=useState(""); const [localPassword,setLocalPassword]=useState(""); const [orderFilter,setOrderFilter]=useState<"all"|"pending"|"processing"|"completed"|"failed">("all"); const [orderSearch,setOrderSearch]=useState(""); const [productSearch,setProductSearch]=useState(""); const [notificationsOpen,setNotificationsOpen]=useState(false); const [supplierView,setSupplierView]=useState<"all"|"selected"|"unselected">("all"); const [supplierSyncSection,setSupplierSyncSection]=useState<string>("all"); const [categoryEdit,setCategoryEdit]=useState<{sourceName:string;displayName:string;imageUrl:string}|null>(null);
  const openCardsGenerate=()=>{setActiveSection("cards");window.setTimeout(()=>{const el=document.getElementById("admin-cards-generate");el?.scrollIntoView({behavior:"smooth",block:"start"});el?.focus({preventScroll:true});},80);};
  if (auth.loading) return <div className={`admin-gate${lightMode ? " admin-light" : ""}`}><div className="gate-card"><img className="admin-gate-logo" src="/icons/raseed-logo.svg" alt="رصيد"/><h1>جاري التحقق من صلاحيات الدخول</h1><p>هذه الصفحة مخصصة لصاحب المتجر وفريق الإدارة فقط.</p></div></div>;
  if (!auth.user) return <div className={`admin-gate${lightMode ? " admin-light" : ""}`}><form className="gate-card" onSubmit={e=>{e.preventDefault();localLogin.mutate({email:localEmail,password:localPassword})}}><img className="admin-gate-logo" src="/icons/raseed-logo.svg" alt="رصيد"/><h1>دخول صاحب المتجر</h1>{themeToggle}<p>دخول مستقل عن Google وManus. استخدم بيانات المالك التي تم إعدادها بأمان.</p><label className="admin-login-field">البريد الإلكتروني<input required type="email" value={localEmail} onChange={e=>setLocalEmail(e.target.value)} placeholder="owner@example.com"/></label><label className="admin-login-field">كلمة المرور<input required type="password" value={localPassword} onChange={e=>setLocalPassword(e.target.value)} placeholder="كلمة المرور"/></label>{localLogin.error&&<div className="form-error">{localLogin.error.message}</div>}<button className="primary-btn full" disabled={localLogin.isPending}>{localLogin.isPending?"جارٍ تسجيل الدخول...":"تسجيل الدخول كمالك"} <ArrowRight size={17}/></button></form></div>;
  if (auth.user.role !== "admin" || access.isError) return <div className={`admin-gate${lightMode ? " admin-light" : ""}`}><div className="gate-card"><img className="admin-gate-logo" src="/icons/raseed-logo.svg" alt="رصيد"/><h1>تجهيز حساب المالك</h1><p>إذا كنت تستخدم الحساب المنفصل الذي تريد تخصيصه للمتجر، اضغط الزر مرة واحدة لاعتماده كمالك. لا تستخدم حساب الزبائن أو حساب MySon.</p><button className="primary-btn" onClick={()=>claim.mutate()} disabled={claim.isPending}>{claim.isPending?"جارٍ اعتماد الحساب...":"اعتماد هذا الحساب كمالك"} <ArrowRight size={17}/></button><Link href="/" className="back-link gate-back">العودة إلى المتجر</Link></div></div>;
  const products=productsQuery.data??[];
  const supplierProducts=(supplierAdminCatalogQuery.data?.products??[]);
  const supplierCategories = Array.from(new Set(supplierProducts.filter(p=>supplierSyncSection==="all"||(p.storeSection||"خدمات رقمية")===supplierSyncSection).map(p => p.subcategory).filter((name): name is string => Boolean(name)))).sort((a,b)=>a.localeCompare(b,"ar"));
  const productTerm = productSearch.trim().toLocaleLowerCase("ar");
  const matchesProductSearch = (name:string, category:string, extra="") => !productTerm || `${name} ${category} ${extra}`.toLocaleLowerCase("ar").includes(productTerm);
  const sortedSupplierProducts = supplierProducts.filter(p=>(supplierSyncSection==="all" || (p.storeSection || "خدمات رقمية")===supplierSyncSection) && (supplierView==="all" || (supplierView==="selected" ? p.ownerSelected : !p.ownerSelected)) && matchesProductSearch(p.name,p.category ?? "",p.subcategory ?? "")).slice().sort((left,right)=>{if(productSort==="name-asc")return left.name.localeCompare(right.name,"ar");if(productSort==="name-desc")return right.name.localeCompare(left.name,"ar");if(productSort==="price-asc")return left.sellingPriceCents-right.sellingPriceCents;if(productSort==="price-desc")return right.sellingPriceCents-left.sellingPriceCents;return 0;});
  const smartCounts = supplierFolders.map(section=>({section,count:supplierProducts.filter(p=>(p.storeSection||"خدمات رقمية")===section).length,selected:supplierProducts.filter(p=>(p.storeSection||"خدمات رقمية")===section&&p.ownerSelected).length}));
  const categoryOverrides = categoryOverridesQuery.data ?? [];
  const orders=ordersQuery.data??[];
  const visibleProducts=products.filter(p=>matchesProductSearch(p.name,p.category,p.description ?? "")).filter(p=>activeSection==="games"?isGameProduct(p.category,p.name,""):activeSection==="apps"?p.category.includes("تطبيقات"):activeSection==="offers"?Boolean(p.tag||p.oldPrice):activeSection==="products"?["الهواتف","الإكسسوارات","المنتجات"].includes(p.category):true).slice().sort((left,right)=>{if(productSort==="name-asc")return left.name.localeCompare(right.name,"ar");if(productSort==="name-desc")return right.name.localeCompare(left.name,"ar");const lp=Number(left.priceUsdCents??left.price??0),rp=Number(right.priceUsdCents??right.price??0);if(productSort==="price-asc")return lp-rp;if(productSort==="price-desc")return rp-lp;return 0;});
  const confirmedOrders=orders.filter(o=>o.paymentStatus==="confirmed");
  const totalSales=confirmedOrders.reduce((sum,o)=>sum+o.total,0);
  const startOfToday=new Date(); startOfToday.setHours(0,0,0,0);
  const ordersToday=orders.filter(o=>new Date(o.createdAt).getTime()>=startOfToday.getTime());
  const salesToday=confirmedOrders.filter(o=>new Date(o.createdAt).getTime()>=startOfToday.getTime()).reduce((sum,o)=>sum+o.total,0);
  const pendingOrders=orders.filter(o=>o.paymentStatus==="pending");
  const activeGames=products.filter(p=>p.isActive&&isGameProduct(p.category,p.name,"")).length;
  const uniqueCustomers=new Set(orders.map(o=>o.customerId||o.customerName)).size;
  const salesBucketCount=salesPeriod===7?7:salesPeriod===365?12:6; const salesDays=Array.from({length:salesBucketCount},(_,index)=>{const today=new Date();today.setHours(0,0,0,0);const span=salesPeriod/salesBucketCount;const start=today.getTime()-Math.ceil((salesBucketCount-index)*span-1)*86400000;const end=today.getTime()-Math.ceil((salesBucketCount-index-1)*span)*86400000;const value=confirmedOrders.filter(o=>{const d=new Date(o.createdAt);d.setHours(0,0,0,0);return d.getTime()>=start&&d.getTime()<=end;}).reduce((sum,o)=>sum+o.total,0);const date=new Date(end);const label=salesPeriod===7?date.toLocaleDateString("ar-SY",{weekday:"short"}):salesPeriod===365?date.toLocaleDateString("ar-SY",{month:"short"}):date.toLocaleDateString("ar-SY",{day:"numeric",month:"numeric"});return {key:String(index),label,value};});
  const maxSales=Math.max(...salesDays.map(day=>day.value),1);
  const customerRows=Array.from(orders.reduce((map,order)=>{const key=String(order.customerId??order.customerName);const current=map.get(key)??{key,name:order.customerName,count:0,total:0};current.count+=1;current.total+=order.total;map.set(key,current);return map;},new Map<string,{key:string;name:string;count:number;total:number}>()).values()).sort((a,b)=>b.total-a.total);
  const visibleOrders=activeSection==="balance"?orders.filter(o=>isWalletTopupOrder(o.items)):activeSection==="payments"?orders.filter(o=>!isWalletTopupOrder(o.items)):orders;
  const filteredOrders=visibleOrders.filter(order=>{const status=order.executionStatus==="completed"?"completed":order.executionStatus==="failed"||order.paymentStatus==="rejected"?"failed":order.paymentStatus==="confirmed"?"processing":"pending";const matchesFilter=orderFilter==="all"||status===orderFilter;const term=orderSearch.trim().toLowerCase();const matchesSearch=!term||order.orderNumber.toLowerCase().includes(term)||order.customerName.toLowerCase().includes(term)||String(order.customerId||"").includes(term);return matchesFilter&&matchesSearch;});
  const openEdit=(p:(typeof products)[number])=>{setEditingId(p.id);setForm({name:p.name,category:p.category,description:p.description||"",priceUsd:((p.priceUsdCents??p.price)/100).toFixed(2),oldPrice:p.oldPrice?((p.oldPrice)/100).toFixed(2):"",stock:String(p.stock),isDigital:p.isDigital,tag:p.tag||"",imageData:""});setError("");setFormOpen(true)};
  const submit=(e:React.FormEvent)=>{e.preventDefault();setError("");if(!form.name.trim()||!form.priceUsd||Number(form.priceUsd)<0){setError("اكتب اسم المنتج وسعر الدولار بشكل صحيح");return}const payload={name:form.name.trim(),category:form.category,description:form.description.trim()||undefined,priceUsdCents:Math.round(Number(form.priceUsd)*100),oldPrice:form.oldPrice?Math.round(Number(form.oldPrice)*100):undefined,stock:Number(form.stock)||0,isDigital:form.isDigital,tag:form.tag.trim()||undefined,imageData:form.imageData||undefined};if(editingId) updateProduct.mutate({id:editingId,...payload}); else createProduct.mutate(payload)};
  return <div className={`admin-shell${lightMode ? " admin-light" : ""}`}>
      <header className="admin-topbar raseed-owner-topbar">
        <div className="admin-topbar-welcome"><span className="admin-owner-avatar"><Users size={25}/></span><div><b>أهلاً بك 👑</b><small>المالك</small></div></div>
        <div className="admin-topbar-center">
          <div className="admin-topbar-date"><CalendarDays size={19}/><span>{new Date().toLocaleDateString("ar-SY",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</span></div>
          {themeToggle}<div className="admin-topbar-bell-wrap"><button className="icon-btn" title="إشعارات المالك" aria-label="إشعارات المالك" onClick={()=>setNotificationsOpen(v=>!v)}><Bell size={21}/>{orders.filter(o=>o.paymentStatus==='pending').length>0&&<i>{orders.filter(o=>o.paymentStatus==='pending').length}</i>}</button><button type="button" className={`owner-sound-toggle ${ownerSoundEnabled ? "enabled" : ""}`} title="تفعيل صوت إشعارات طلبات التعبئة" onClick={async()=>{const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (AudioContextClass) { const audio = ownerAudioContext.current ?? new AudioContextClass(); ownerAudioContext.current = audio; await audio.resume(); } if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission(); setOwnerSoundEnabled(true);}}>{ownerSoundEnabled ? "الصوت مفعّل" : "تفعيل الصوت"}</button>{notificationsOpen&&<div className="admin-notifications"><strong>إشعارات المالك</strong>{orders.filter(o=>o.paymentStatus==='pending').slice(0,8).map(order=><button key={order.id} onClick={()=>{setActiveSection(isWalletTopupOrder(order.items)?"balance":"payments");setNotificationsOpen(false)}}><b>{isWalletTopupOrder(order.items)?"طلب تعبئة رصيد جديد":"طلب دفع جديد"}</b><span>{order.customerName} · {order.orderNumber}</span><small>{new Date(order.createdAt).toLocaleString("ar-SY")}</small></button>)}{orders.filter(o=>o.paymentStatus==='pending').length===0&&<p>لا توجد طلبات بانتظار المراجعة.</p>}</div>}</div>
        </div>
        <div className="admin-brand raseed-topbar-brand"><img className="admin-brand-logo" src="/icons/raseed-logo.svg" alt="رصيد"/><span className="admin-brand-word" dir="rtl">رصيد<small>RASEED</small></span></div>
      </header>
      <div className="admin-workspace">
      <aside className="admin-sidebar" aria-label="التنقل في لوحة المالك">
        <nav className="admin-sidebar-nav">
          <button type="button" className={activeSection==="dashboard"?"active":""} onClick={()=>setActiveSection("dashboard")}><LayoutDashboard/><b>الرئيسية</b></button>
          <button type="button" className={activeSection==="payments"?"active":""} onClick={()=>setActiveSection("payments")}><ShoppingBag/><b>الطلبات</b></button>
          <button type="button" className={activeSection==="customers"?"active":""} onClick={()=>setActiveSection("customers")}><Users/><b>العملاء</b></button>
          <button type="button" className={activeSection==="products"?"active":""} onClick={()=>setActiveSection("products")}><Package/><b>المنتجات</b></button>
          <button type="button" className={activeSection==="offers"?"active":""} onClick={()=>setActiveSection("offers")}><BadgePercent/><b>العروض</b></button>
          <button type="button" className={activeSection==="balance"?"active":""} onClick={()=>setActiveSection("balance")}><WalletCards/><b>المحفظة</b></button>
          <button type="button" className={activeSection==="cards"?"active":""} onClick={()=>setActiveSection("cards")}><TicketPercent/><b>بطاقات الرصيد</b></button>
          <button type="button" className={activeSection==="api"?"active":""} onClick={()=>setActiveSection("api")}><KeyRound/><b>API الوكلاء</b></button>
          <button type="button" className={activeSection==="settings"?"active":""} onClick={()=>setActiveSection("settings")}><Settings/><b>الإعدادات</b></button>
          <button type="button" className={activeSection==="reports"?"active":""} onClick={()=>setActiveSection("reports")}><TrendingUp/><b>التقارير</b></button>
          <button type="button" className={activeSection==="games"?"active":""} onClick={()=>{setSupplierSyncSection("الألعاب");setActiveSection("games");}}><Gamepad2/><b>الألعاب</b></button>
          <button type="button" className={activeSection==="apps"?"active":""} onClick={()=>{setSupplierSyncSection("التطبيقات");setActiveSection("apps");}}><Smartphone/><b>التطبيقات</b></button>
          <button type="button" className="admin-sidebar-action" onClick={()=>syncSupplier.mutate({section:"all"})} disabled={syncSupplier.isPending}><RefreshCw/><b>{syncSupplier.isPending?"جارٍ التحديث":"المزامنة"}</b></button>
          <a className="admin-sidebar-support" href="tel:+994408440648"><Headset/><b>الدعم الفني</b></a>
        </nav>
        <div className="admin-sidebar-footer"><button type="button" onClick={()=>auth.logout()}><LogOut size={18}/><b>تسجيل الخروج</b></button></div>
      </aside>      <main className="admin-main" data-section={activeSection}>{notice&&<div className="admin-notice"><CheckCircle2 size={17}/>{notice}</div>}{error&&!formOpen&&!transferOpen&&<div className="form-error">{error}</div>}
      <div className="admin-heading raseed-dashboard-heading"><div><h1>لوحة تحكم المالك</h1><p>{new Date().toLocaleDateString("ar-SY",{weekday:"long",day:"numeric",month:"long"})} · آخر تحديث الآن</p></div><div className="admin-heading-actions"><button className="secondary-btn" onClick={()=>{Promise.all([ordersQuery.refetch(),productsQuery.refetch(),supplierAdminCatalogQuery.refetch(),supplierProfileQuery.refetch()]);}}><RefreshCw size={16}/> تحديث البيانات</button><button className="primary-btn" onClick={()=>setFormOpen(true)}><Plus size={17}/> إضافة منتج</button><button className="secondary-btn" onClick={()=>{setError("");setTransferOpen(true)}}>إضافة مدير مشارك</button></div></div>
      <nav className="admin-section-tabs" aria-label="أقسام لوحة المالك">{adminSections.map(section=><button key={section.id} className={activeSection===section.id?"active":""} onClick={()=>setActiveSection(section.id)}><span className="admin-tab-icon">{section.icon}</span><span><b>{section.label}</b><small>{section.hint}</small></span></button>)}</nav>
      {activeSection==="dashboard"&&<section className="stats-grid"><Stat tone="sales" icon={<WalletCards/>} label="مبيعات اليوم" value={money(salesToday)} suffix="" delta={`إجمالي المبيعات المؤكدة ${money(totalSales)}`}/><Stat icon={<ShoppingBag/>} label="طلبات اليوم" value={String(ordersToday.length)} suffix="طلب" delta={`${orders.length} طلب إجمالًا`}/><Stat tone="pending" icon={<Clock3/>} label="بانتظار المراجعة" value={String(pendingOrders.length)} suffix="طلب جديد" delta="راجعها من مراجعة الدفعات"/><Stat icon={<Users/>} label="إجمالي العملاء" value={String(uniqueCustomers)} suffix="عميل" delta={`${products.length} منتج في المتجر`}/></section>}
      {activeSection==="dashboard"&&<section className="admin-quick-actions" aria-label="إجراءات سريعة">
        <div className="admin-quick-heading"><div><h2>إجراءات سريعة</h2><p>افتح القسم المطلوب مباشرة</p></div><span>{pendingOrders.length} طلب بانتظار المراجعة</span></div>
        <div className="admin-quick-grid admin-quick-grid-4 admin-quick-grid-5">
          <button type="button" onClick={()=>setActiveSection("customers")}><span className="admin-quick-icon"><Zap size={22}/></span><b>تعبئة رصيد</b><small>إضافة رصيد لعميل</small></button>
          <button type="button" onClick={()=>setActiveSection("payments")}><span className="admin-quick-icon"><CreditCard size={22}/></span><b>مراجعة الدفعات</b><small>{pendingOrders.filter(o=>!isWalletTopupOrder(o.items)).length} طلب دفع جديد</small></button>
          <button type="button" onClick={()=>setActiveSection("products")}><span className="admin-quick-icon"><Package size={22}/></span><b>إدارة المنتجات</b><small>{products.length} منتج يدوي · {supplierProducts.length} من Fast4Top</small></button>
          <button type="button" onClick={()=>setActiveSection("reports")}><span className="admin-quick-icon"><TrendingUp size={22}/></span><b>التقارير</b><small>إحصائيات المبيعات</small></button>
          <button type="button" className="admin-quick-cards" onClick={openCardsGenerate}><span className="admin-quick-icon"><TicketPercent size={22}/></span><b>توليد بطاقات رصيد</b><small>أكواد $1–$50 للطباعة والبيع</small></button>
        </div>
      </section>}
      {(activeSection==="dashboard"||activeSection==="reports")&&<section className="admin-dashboard-grid">
        <article className="panel admin-sales-panel">
          <div className="panel-head admin-sales-heading"><div><h2>إحصائيات المبيعات <TrendingUp size={20}/></h2></div><div className="admin-sales-periods">{([["7 أيام",7],["30 يوم",30],["90 يوم",90],["سنة",365]] as const).map(([label,value])=><button type="button" key={value} className={salesPeriod===value?"active":""} onClick={()=>setSalesPeriod(value)}>{label}</button>)}</div></div>
          <div className="admin-sales-chart admin-sales-line-chart" role="img" aria-label={`مخطط المبيعات لآخر ${salesPeriod} يوم`}>
            <div className="admin-chart-y"><span>{money(maxSales)}</span><span>{money(Math.round(maxSales/2))}</span><span>$ 0</span></div>
            <div className="admin-line-chart-area">
              <svg viewBox="0 0 700 170" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="raseedSalesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#22d3ee" stopOpacity=".58"/><stop offset="100%" stopColor="#0e7490" stopOpacity=".04"/></linearGradient></defs>
                {[0,1,2].map(n=><line key={n} x1="0" x2="700" y1={20+n*65} y2={20+n*65} stroke="#ffffff" strokeOpacity=".12" strokeWidth="1"/>)}
                <polygon points={`0,150 ${salesDays.map((day,index)=>`${salesDays.length===1?350:index*700/(salesDays.length-1)},${150-(day.value/maxSales)*130}`).join(" ")} 700,150`} fill="url(#raseedSalesFill)"/>
                <polyline points={salesDays.map((day,index)=>`${salesDays.length===1?350:index*700/(salesDays.length-1)},${150-(day.value/maxSales)*130}`).join(" ")} fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
                {salesDays.map((day,index)=><circle key={day.key} cx={salesDays.length===1?350:index*700/(salesDays.length-1)} cy={150-(day.value/maxSales)*130} r="5" fill="#fff" stroke="#22d3ee" strokeWidth="3"/>)}
              </svg>
              <div className="admin-line-chart-labels" style={{gridTemplateColumns:`repeat(${salesDays.length},minmax(0,1fr))`}}>{salesDays.map(day=><span key={day.key}>{day.label}</span>)}</div>
            </div>
          </div>
        </article>
        <article className="panel admin-system-panel">
          <div className="panel-head"><div><h2>حالة النظام</h2><span>حالة الاتصالات والبيانات</span></div><CheckCircle2 size={20}/></div>
          <div className="admin-system-row"><span className={supplierProfileQuery.data?.connected?"is-online":"is-unknown"}></span><div><b>اتصال Fast4Top</b><small>{supplierProfileQuery.isLoading?"جارٍ التحقق...":supplierProfileQuery.data?.connected?"متصل":"غير مؤكد — راجع إعدادات الاتصال"}</small></div></div>
          <div className="admin-system-row"><span className={ordersQuery.isError?"is-unknown":"is-online"}></span><div><b>طلبات المتجر</b><small>{ordersQuery.isLoading?"جارٍ تحميل الطلبات...":ordersQuery.isError?"تعذر تحميل الطلبات": "تحديث تلقائي كل 15 ثانية"}</small></div></div>
          <div className="admin-system-row"><span className={productsQuery.isError?"is-unknown":"is-online"}></span><div><b>كتالوج المتجر</b><small>{productsQuery.isLoading?"جارٍ تحميل المنتجات...":productsQuery.isError?"تعذر تحميل المنتجات":`${products.length} منتج محفوظ`}</small></div></div>
        </article>
        <article className="panel admin-recent-orders">
          <div className="panel-head"><div><h2>أحدث الطلبات</h2><span>{ordersToday.length} طلب اليوم</span></div><button className="text-btn" type="button" onClick={()=>setActiveSection("payments")}>عرض الكل ←</button></div>
          <div className="admin-order-filter-chips" role="group" aria-label="تصفية الطلبات حسب الحالة">{([["الكل","all"],["قيد المراجعة","pending"],["قيد التنفيذ","processing"],["مكتمل","completed"],["ملغي","failed"]] as const).map(([label,value])=><button type="button" key={value} className={orderFilter===value?"active":""} onClick={()=>{setOrderFilter(value);setActiveSection("payments");}}>{label}</button>)}</div>
          {orders.slice(0,5).length===0?<p className="admin-empty-recent">لا توجد طلبات لعرضها حالياً</p>:orders.slice(0,5).map(order=>{let items:Array<{name?:string;quantity?:number;points?:number}> = [];try{items=JSON.parse(order.items)}catch{items=[]}const summary=isWalletTopupOrder(order.items)?"تعبئة رصيد المحفظة":items.map(item=>`${item.points?`${item.points.toLocaleString("en-US")} نقطة · `:item.quantity&&item.quantity>1?`${item.quantity} × `:""}${item.name||"طلب من المتجر"}`).join("، ")||"طلب من المتجر";const chip=order.executionStatus==="completed"?["مكتمل","confirmed"]:order.paymentStatus==="rejected"||order.executionStatus==="failed"?["ملغي","rejected"]:order.paymentStatus==="confirmed"?["قيد التنفيذ","processing"]:["قيد المراجعة","pending"];return <button className="admin-recent-order" type="button" key={order.id} onClick={()=>setActiveSection(isWalletTopupOrder(order.items)?"balance":"payments")}><span className="admin-recent-avatar" aria-hidden="true">{(order.customerName||"؟").trim().charAt(0)}</span><span className="admin-recent-main"><b>{order.customerName}</b><small>{summary}</small><small>{order.orderNumber} · {new Date(order.createdAt).toLocaleString("ar-SY")}</small></span><span className="admin-recent-side"><strong>{money(order.total)}</strong><em className={chip[1]}>{chip[0]}</em></span></button>})}
        </article>
      </section>}
      {activeSection==="cards"&&<AdminBalanceCards/>}
      {activeSection==="api"&&<AdminResellerApi/>}
      {activeSection==="customers"&&<section className="panel admin-customers-panel"><div className="panel-head"><div><h2>أرصدة العملاء</h2><span>الرصيد الحالي لكل حساب، مع التحكم اليدوي من المالك</span></div><div className="admin-heading-actions"><button className="secondary-btn" type="button" onClick={()=>customersQuery.refetch()}><RefreshCw size={15}/> تحديث</button><span className="status-pill cyan">{customersQuery.data?.length ?? 0} عميل</span></div></div>{customersQuery.isError?<div className="form-error">تعذر تحميل أرصدة العملاء: {customersQuery.error.message}</div>:customersQuery.isLoading?<p className="admin-empty-recent">جارٍ تحميل أرصدة العملاء...</p>:(customersQuery.data??[]).length===0?<p className="admin-empty-recent">لا توجد حسابات عملاء مسجلة حتى الآن</p>:<div className="admin-customer-list">{(customersQuery.data??[]).map(customer=>{const amount=balanceAmounts[customer.id]??"";return <div className="admin-customer-row" key={customer.id}><span className="admin-customer-avatar"><Users size={18}/></span><div><b>{customer.displayName}</b><small>{customer.email}{customer.phone?` · ${customer.phone}`:""}</small></div><strong>{money(customer.balanceCents)}<small>إجمالي الشحن: {money(customer.lifetimeTopupCents)}</small></strong><div className="admin-balance-controls"><input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setBalanceAmounts(current=>({...current,[customer.id]:e.target.value}))} placeholder="المبلغ $" aria-label={`مبلغ تعديل رصيد ${customer.displayName}`}/><button className="primary-btn" type="button" disabled={adjustCustomerBalance.isPending||!Number(amount)} onClick={()=>adjustCustomerBalance.mutate({customerId:customer.id,deltaCents:Math.round(Number(amount)*100)})}>+ إضافة</button><button className="secondary-btn" type="button" disabled={adjustCustomerBalance.isPending||!Number(amount)} onClick={()=>adjustCustomerBalance.mutate({customerId:customer.id,deltaCents:-Math.round(Number(amount)*100)})}>− خصم</button></div></div>})}</div>}</section>}
      {activeSection==="settings"&&<section className="panel admin-settings-panel"><div className="panel-head"><div><h2>إعدادات الإدارة</h2><span>إدارة الوصول ومعلومات التواصل الخاصة بالمتجر</span></div></div><div className="admin-setting-row"><div><b>صلاحيات المديرين</b><small>إضافة مدير مشارك بصلاحيات لوحة المالك</small></div><button className="primary-btn" type="button" onClick={()=>{setError("");setTransferOpen(true)}}><Plus size={16}/> إضافة مدير مشارك</button></div><div className="admin-setting-row"><div><b>رقم التواصل والدعم</b><small>الرقم المعتمد لاستفسارات المتجر</small></div><strong dir="ltr">+994408440648</strong></div><div className="admin-setting-row"><div><b>حالة كتالوج المورد</b><small>{supplierProfileQuery.data?.connected?"اتصال Fast4Top ظاهر كمتصل":"حالة اتصال Fast4Top غير مؤكدة"}</small></div><button className="secondary-btn" type="button" onClick={()=>supplierProfileQuery.refetch()}><RefreshCw size={15}/> تحديث الحالة</button></div></section>}
      <section className="panel product-manager"><div className="panel-head admin-products-toolbar"><div><h2>منتجات المتجر</h2><span>رتّب المنتجات حسب الاسم أو السعر، ثم عدّلها أو احذفها</span></div><div className="admin-products-actions"><label className="admin-product-search"><Search size={16}/><input value={productSearch} onChange={e=>setProductSearch(e.target.value)} placeholder="ابحث عن منتج بالاسم أو القسم..." aria-label="بحث المنتجات"/></label><label className="admin-sort-control">فرز المنتجات<select value={productSort} onChange={e=>setProductSort(e.target.value as typeof productSort)}><option value="default">الترتيب الافتراضي</option><option value="name-asc">الاسم: أ إلى ي</option><option value="name-desc">الاسم: ي إلى أ</option><option value="price-asc">السعر: الأقل أولاً</option><option value="price-desc">السعر: الأعلى أولاً</option></select></label><button className="text-btn" onClick={()=>{setEditingId(null);setForm(emptyForm);setFormOpen(true)}}><Plus size={14}/> إضافة منتج</button></div></div>{visibleProducts.length===0?<div className="manager-empty"><Package size={34}/><h3>لم تضف أي منتج بعد</h3><p>ابدأ بإضافة أول تطبيق أو لعبة أو هاتف أو إكسسوار.</p><button className="primary-btn" onClick={()=>{setEditingId(null);setForm(emptyForm);setFormOpen(true)}}>إضافة أول منتج</button></div>:<div className="managed-products">{visibleProducts.map(p=><div className="managed-product" key={p.id}><div className="product-mini"><Box size={18}/></div><div className="managed-product-main"><strong>{p.name}</strong><span>{p.category} · منتج المتجر</span></div><div className="managed-price"><b>{money(p.priceUsdCents??p.price)}</b><small>المخزون: {p.stock}</small></div><button className="text-btn" title="تعديل المنتج" onClick={()=>openEdit(p)}>تعديل</button><button className="delete-btn" title="حذف المنتج" onClick={()=>{if(window.confirm(`حذف المنتج «${p.name}» من المتجر؟`)) removeProduct.mutate({id:p.id})}} disabled={removeProduct.isPending}><Trash2 size={15}/> حذف</button></div>)}</div>}</section>
        
<section className="panel supplier-manager">
  <div className="panel-head">
    <div>
      <h2>كتالوج Fast4Top المتصل</h2>
      <span>تتزامن بيانات Fast4Top، ولا يُنشر أي منتج إلا باختيار المالك؛ والمنتجات الجديدة تبدأ مخفية.</span>
    </div>
    <div className="admin-heading-actions">
      <span className="status-pill cyan">{supplierAdminCatalogQuery.isLoading ? "جاري التحميل" : `${supplierProducts.length} منتج · ${supplierCategories.length} قسم`}</span>
      <button className="secondary-btn" onClick={() => syncSupplier.mutate({section:"all"})} disabled={syncSupplier.isPending}>
        <RefreshCw size={15}/> {syncSupplier.isPending ? "جارٍ التحديث..." : "مزامنة الآن"}
      </button>
    </div>
  </div>
  {supplierAdminCatalogQuery.isError ? (
    <div className="form-error">تعذر تحميل منتجات Fast4Top من قاعدة البيانات: {supplierAdminCatalogQuery.error.message}</div>
  ) : supplierProducts.length === 0 ? (
    <div className="manager-note">
      <Clock3 size={17}/> لا توجد منتجات محفوظة في قاعدة البيانات حتى الآن. اضغط «مزامنة الآن» لجلب كتالوج Fast4Top كاملًا، وليس قسمًا واحدًا فقط.
      <button className="primary-btn" onClick={() => syncSupplier.mutate({section:"all"})} disabled={syncSupplier.isPending}><RefreshCw size={15}/> {syncSupplier.isPending ? "جارٍ جلب كل المنتجات..." : "جلب كل منتجات Fast4Top"}</button>
    </div>
  ) : (
    <>
      <div className="supplier-folder-grid" aria-label="مجلدات Fast4Top">
    {smartCounts.map(item => {
      const folderImage = categoryOverrides.find(entry => entry.sourceName === `__section__${item.section}`)?.imageUrl;
      return <article className={supplierSyncSection===item.section ? "supplier-folder active" : "supplier-folder"} key={item.section}>
        <button className="supplier-folder-open" onClick={()=>{setSupplierSyncSection(item.section);setSupplierView("all");}}>
          <span className="supplier-folder-art">{folderImage ? <img src={folderImage} alt={item.section}/> : <Package size={30}/>}</span>
          <strong>{item.section}</strong>
          <small>{item.count} منتج · {item.selected} منشور</small>
        </button>
        <div className="supplier-folder-actions">
          <button className="secondary-btn" onClick={()=>syncSupplier.mutate({section:"all"})} disabled={syncSupplier.isPending}><RefreshCw size={13}/> مزامنة</button>
          <button className="text-btn" onClick={()=>setCategoryEdit({sourceName:`__section__${item.section}`,displayName:item.section,imageUrl:folderImage||""})}>صورة المجلد</button>
          <label className="supplier-section-picker">نقل كل المنتجات إلى
            <select value="" onChange={e=>{const target=e.target.value;if(target)moveSupplierFolder.mutate({fromSection:item.section,toSection:target as (typeof supplierFolders)[number]});}} disabled={moveSupplierFolder.isPending || item.count===0}>
              <option value="">اختر القسم</option>
              {supplierFolders.filter(section=>section!==item.section).map(section=><option key={section} value={section}>{section}</option>)}
            </select>
          </label>
        </div>
      </article>;
    })}
  </div>
  <div className="supplier-folder-all"><button className={supplierSyncSection==="all"?"primary-btn":"secondary-btn"} onClick={()=>{setSupplierSyncSection("all");setSupplierView("all");}}>عرض كل المجلدات والمنتجات ({supplierProducts.length})</button></div>
  <div className="supplier-category-controls">
        <h3>أقسام Fast4Top — تحكم باختيار المنتجات التي تظهر في المتجر</h3>
        <div className="supplier-category-list">
          {supplierCategories.map(category => {
            const categoryProducts = supplierProducts.filter(p => p.subcategory === category && (supplierSyncSection==="all"||(p.storeSection||"خدمات رقمية")===supplierSyncSection));
            const selectedCount = categoryProducts.filter(p => p.ownerSelected).length;
            const enabled = selectedCount > 0 && categoryProducts.filter(p => p.ownerSelected).every(p => p.approved && p.enabled);
            return (
              <div className="supplier-category-control supplier-category-custom" key={category}>
                <span className="supplier-category-preview">
                  {categoryOverrides.find(item => item.sourceName === category)?.imageUrl
                    ? <img src={categoryOverrides.find(item => item.sourceName === category)?.imageUrl || ""} alt={category}/>
                    : <span className="product-mini"><Box size={18}/></span>}
                  <span><strong>{categoryOverrides.find(item => item.sourceName === category)?.displayName || category}</strong><small>{selectedCount} مختار من {categoryProducts.length} منتج · المصدر: {category}</small></span>
                </span>
                <div className="admin-heading-actions">
                  <button className="text-btn" onClick={() => setCategoryEdit({sourceName:category,displayName:categoryOverrides.find(item => item.sourceName === category)?.displayName || category,imageUrl:categoryOverrides.find(item => item.sourceName === category)?.imageUrl || ""})}>تعديل الاسم والصورة</button>
                  <button className={enabled ? "secondary-btn" : "primary-btn"} onClick={() => setSupplierCategoryEnabled.mutate({category, enabled: !enabled})} disabled={setSupplierCategoryEnabled.isPending}>
                    {enabled ? "إيقاف عرض القسم" : "عرض المنتجات المختارة"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
  <div className="panel" style={{marginBottom:18,border:"1px solid var(--border-color, #ddd)"}}>
    <div className="panel-head">
      <div><h2>إدارة كتالوج Fast4Top</h2><span>تصنيف المنتجات ومتابعة ظهورها في أقسام المتجر</span></div>
      <span className="status-pill cyan">مساعد التصنيف</span>
    </div>
    <p className="manager-note">المزامنة تحدّث بيانات المورد والكميات تلقائياً كل 3 ساعات. المنتجات الجديدة تبقى مخفية حتى يختارها المالك، باستثناء منتجات PUBG وFree Fire المتاحة التي ينشرها النظام تلقائياً ببيانات Fast4Top الأصلية.</p>
    <div className="supplier-sync-tabs">
      {smartCounts.map(item=><button key={item.section} className={supplierSyncSection===item.section?"primary-btn":"secondary-btn"} onClick={()=>{setSupplierSyncSection(item.section);setSupplierView("all");}}>
        {item.section} · {item.count} منتج · {item.selected} مختار
      </button>)}
    </div>
    <div className="admin-heading-actions">
      <button className="primary-btn" onClick={()=>syncSupplier.mutate({section:"all"})} disabled={syncSupplier.isPending}><RefreshCw size={15}/> تحديث تصنيف ومزامنة الكتالوج كاملًا</button>
      <button className="secondary-btn" onClick={()=>{setSupplierSyncSection("الألعاب");setSupplierView("all");}}>مراجعة الألعاب وشحنها</button>
      <button className="secondary-btn" onClick={()=>{setSupplierSyncSection("التطبيقات");setSupplierView("all");}}>مراجعة التطبيقات</button>
    </div>
  </div>
  <div className="supplier-sync-tabs" role="group" aria-label="تقسيم كتالوج الألعاب والتطبيقات وخدمات الشحن">
        {(["الألعاب","التطبيقات","all","الخدمات والاتصالات","البطاقات الرقمية","خدمات رقمية"] as const).map(section=><button key={section} className={supplierSyncSection===section?"primary-btn":"secondary-btn"} onClick={()=>{setSupplierSyncSection(section);setSupplierView("all");syncSupplier.mutate({section:"all"});}}>
          {section==="الألعاب"?"الألعاب + خدمات شحنها":section==="التطبيقات"?"التطبيقات + خدمات شحنها":section==="all"?"كل كتالوج Fast4Top":"مزامنة "+section}
        </button>)}
      </div>
      <p className="manager-note">{supplierSyncSection==="الألعاب"?"هنا تظهر الألعاب وباقاتها وخيارات شحنها التابعة لها، مثل PUBG وفري فاير، حسب المنتجات التي يوفرها Fast4Top.":supplierSyncSection==="التطبيقات"?"هنا تظهر التطبيقات وخدمات شحنها التابعة لها، مثل TikTok وLikee وKwai وBigo، حسب المنتجات التي يوفرها Fast4Top.":"اختر مجموعة الألعاب أو التطبيقات لعرض منتجاتها وخدمات شحنها معًا، أو اعرض كتالوج Fast4Top كاملًا."}</p>
      <div className="admin-heading-actions" style={{marginBottom:16}}>
        <button className={supplierView==="all" ? "primary-btn" : "secondary-btn"} onClick={()=>setSupplierView("all")}>كل كتالوج Fast4Top ({supplierProducts.length})</button>
        <button className={supplierView==="selected" ? "primary-btn" : "secondary-btn"} onClick={()=>setSupplierView("selected")}>المنتجات المنشورة ({supplierProducts.filter(p=>p.ownerSelected).length})</button>
        <button className={supplierView==="unselected" ? "primary-btn" : "secondary-btn"} onClick={()=>setSupplierView("unselected")}>غير المنشورة ({supplierProducts.filter(p=>!p.ownerSelected).length})</button>
      </div>
      <p className="manager-note">تحدّث المزامنة بيانات المورد ولا تغيّر اختيارات النشر التي ضبطها المالك.</p>
      <div className="supplier-products-grid">
        {sortedSupplierProducts.map(p => (
          <div className={`supplier-mini-card${p.storeSection === "التطبيقات" ? " has-points" : ""}`} key={`${p.externalId}-${p.name}`}>
            {p.imageUrl ? <img src={p.imageUrl} alt={p.name}/> : <div className="product-mini"><Box size={18}/></div>}
            <div>
              <strong>{p.name}</strong>
              <label className="supplier-section-picker">صورة المنتج
                <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={`رفع صورة ${p.name}`} onChange={e=>{const file=e.target.files?.[0];if(file)compressProductImage(file,data=>setSupplierImage.mutate({id:p.id,imageData:data}),setError);e.currentTarget.value="";}} disabled={setSupplierImage.isPending}/>
              </label>
              <small>{p.category ?? "غير مصنف"} · {p.subcategory ?? ""}</small>
              <label className="supplier-section-picker">قسم المتجر
                <select value={p.storeSection || "خدمات رقمية"} onChange={e => setSupplierStoreSection.mutate({id:p.id,storeSection:e.target.value as (typeof supplierFolders)[number]})} disabled={setSupplierStoreSection.isPending}>
                  <option value="الألعاب">الألعاب</option><option value="التطبيقات">التطبيقات</option><option value="البطاقات الرقمية">البطاقات الرقمية</option><option value="العملات الرقمية">العملات الرقمية</option><option value="تفعيل الأرقام">تفعيل الأرقام</option><option value="السوشيال ميديا">السوشيال ميديا</option><option value="الخدمات السورية">الخدمات السورية</option><option value="مزودات الإنترنت">مزودات الإنترنت</option><option value="التصميم">التصميم</option><option value="خدمات رقمية">خدمات رقمية</option>
                </select>
              </label>
              <b>{money(p.sellingPriceCents)}</b>
              {p.storeSection === "التطبيقات" && (
                <AppPointsControl
                  product={p}
                  saving={setSupplierPoints.isPending}
                  onSave={(points) => setSupplierPoints.mutate({ id: p.id, points })}
                />
              )}
              <small>الحالة: {p.ownerSelected ? "منشور في المتجر" : "غير منشور"} · التوفر لدى المزوّد: {p.available ? "متاح" : "غير متاح"}</small>
              <div className="admin-heading-actions">
                <button className={p.ownerSelected ? "secondary-btn" : "primary-btn"} onClick={() => setSupplierSelection.mutate({id:p.id,selected:!p.ownerSelected})} disabled={setSupplierSelection.isPending || (!p.ownerSelected && !p.available)}>
                  {p.ownerSelected ? "إخفاء من المتجر" : "نشر في المتجر"}
                </button>
                {p.ownerSelected && <button className="text-btn" onClick={() => setSupplierEnabled.mutate({id:p.id,enabled:!p.enabled})} disabled={setSupplierEnabled.isPending}>
                  {p.enabled ? "إيقاف العرض مؤقتًا" : "إعادة عرض المنتج"}
                </button>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )}
</section>
      {(activeSection==="payments"||activeSection==="balance")&&<section className="panel orders-manager">
        <div className="panel-head"><div><h2>{activeSection==="balance"?"طلبات تعبئة رصيد الزبائن":"طلبات الدفع والشحن"}</h2><span>{visibleOrders.length} طلب · تتحدث القائمة تلقائيًا</span></div><button className="secondary-btn" onClick={()=>ordersQuery.refetch()}><RefreshCw size={15}/> تحديث الطلبات</button></div>
        <div className="orders-toolbar"><input value={orderSearch} onChange={e=>setOrderSearch(e.target.value)} placeholder="ابحث برقم الطلب أو اسم الزبون أو رقمه"/><select value={orderFilter} onChange={e=>setOrderFilter(e.target.value as typeof orderFilter)}><option value="all">كل الحالات</option><option value="pending">بانتظار المراجعة</option><option value="processing">مؤكد / قيد المعالجة</option><option value="completed">مكتمل</option><option value="failed">مرفوض / فاشل</option></select></div>
        {ordersQuery.isLoading?<div className="manager-note">جاري تحميل الطلبات...</div>:filteredOrders.length===0?<div className="manager-empty"><WalletCards size={30}/><h3>لا توجد طلبات هنا</h3><p>طلبات الزبائن الجديدة ستظهر في هذا القسم مباشرة.</p></div>:<div className="orders-list">{filteredOrders.map(order=>{const walletOrder=isWalletTopupOrder(order.items);let items:Array<{name?:string;quantity?:number;points?:number;targetId?:string}> = [];try{items=JSON.parse(order.items)}catch{items=[]}const summary=walletOrder?"تعبئة رصيد المحفظة":items.map(item=>`${item.points?`${item.points.toLocaleString("en-US")} نقطة · `:item.quantity&&item.quantity>1?`${item.quantity} × `:""}${item.name||"طلب من المتجر"}`).join("، ")||"طلب من المتجر";const target=items.find(item=>item.targetId)?.targetId;return <article className={`owner-order-card order-status-${order.supplierStatus||order.executionStatus||"pending"}`} key={order.id}>
          <div className="owner-order-main"><div><strong>{summary}</strong><small>العميل: {order.customerName} · {order.phone||"لا يوجد رقم"}</small><small>رقم الطلب: {order.orderNumber} · {new Date(order.createdAt).toLocaleString("ar-SY")}</small></div><b className="owner-order-total">{money(order.total)}</b></div>
          <div className="owner-order-statuses"><span className={`order-status-badge payment-${order.paymentStatus}`}>{paymentStatusLabel(order.paymentStatus)}</span><span className={`order-status-badge supplier-${order.supplierStatus||"none"}`}>{supplierStatusLabel(order.supplierStatus)}</span><span className={`order-status-badge execution-${order.executionStatus}`}>{executionStatusLabel(order.executionStatus)}</span></div>
          <div className="owner-order-details">{target&&<span><b>معرّف اللاعب</b>{target}</span>}{order.supplierOrderId&&<span><b>رقم Fast4Top</b>{order.supplierOrderId}</span>}{order.paymentReference&&<span><b>رقم التحويل</b>{order.paymentReference}</span>}{order.supplierRefunded&&<span><b>الرصيد</b>تمت إعادته للعميل</span>}</div>
          {(order.ownerNote||order.supplierLastError)&&<div className="owner-order-notes">{order.ownerNote&&<span><b>الملاحظة</b>{order.ownerNote}</span>}{order.supplierLastError&&<span className="owner-order-error"><b>تفاصيل Fast4Top</b>{order.supplierLastError}</span>}</div>}
          {order.paymentProofUrl&&<a className="owner-proof-link" href={order.paymentProofUrl} target="_blank" rel="noreferrer">عرض إثبات التحويل</a>}
          {order.paymentStatus==="pending"&&<div className="owner-order-actions"><button className="primary-btn" onClick={()=>updateOrder.mutate({id:order.id,paymentStatus:"confirmed",...(walletOrder?{executionStatus:"completed" as const}:{})})} disabled={updateOrder.isPending}>{walletOrder?"تأكيد التحويل وإضافة الرصيد":"تأكيد الدفع"}</button><button className="delete-btn" onClick={()=>updateOrder.mutate({id:order.id,paymentStatus:"rejected",executionStatus:"failed"})} disabled={updateOrder.isPending}>رفض الطلب</button></div>}
        </article>})}</div>}
      </section>}
      </main>
      </div>
    {categoryEdit&&<div className="overlay"><form className="product-modal category-edit-modal" onSubmit={e=>{e.preventDefault();saveSupplierCategory.mutate({sourceName:categoryEdit.sourceName,displayName:categoryEdit.displayName.trim(),imageUrl:categoryEdit.imageUrl.startsWith("data:image/") ? null : categoryEdit.imageUrl || null,imageData:categoryEdit.imageUrl.startsWith("data:image/") ? categoryEdit.imageUrl : undefined});}}><button type="button" className="close-btn modal-close" onClick={()=>setCategoryEdit(null)}><X/></button><span className="eyebrow">تخصيص قسم Fast4Top</span><h2>{categoryEdit.sourceName.startsWith("__section__")?"تعديل صورة المجلد":"تعديل القسم"}</h2><p>التعديل محفوظ بشكل مستقل، ولن تضيع الصورة أو الاسم عند مزامنة المنتجات.</p><label>اسم القسم الظاهر<input required maxLength={255} value={categoryEdit.displayName} onChange={e=>setCategoryEdit({...categoryEdit,displayName:e.target.value})}/></label><label>صورة القسم<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0];if(file)compressProductImage(file,data=>setCategoryEdit(v=>v?{...v,imageUrl:data}:v),setError);}}/></label>{categoryEdit.imageUrl&&<img className="category-edit-preview" src={categoryEdit.imageUrl} alt="معاينة صورة القسم"/>}<div className="admin-heading-actions"><button type="submit" className="primary-btn" disabled={saveSupplierCategory.isPending}>{saveSupplierCategory.isPending?"جارٍ الحفظ...":"حفظ التعديلات"}</button><button type="button" className="secondary-btn" onClick={()=>setCategoryEdit(null)}>إلغاء</button></div></form></div>}
    {formOpen&&<div className="overlay"><form className="product-modal" onSubmit={submit}><button type="button" className="close-btn modal-close" onClick={()=>setFormOpen(false)}><X/></button><span className="eyebrow">إدارة كتالوج التطبيقات والألعاب</span><h2>{editingId?"تعديل المنتج":"إضافة منتج جديد"}</h2><div className="form-grid"><label>اسم المنتج<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="مثال: Free Fire Diamonds أو TikTok Coins"/></label><label>الفئة<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option>التطبيقات</option><option>الألعاب</option><option>الهواتف</option><option>الإكسسوارات</option><option>المنتجات</option></select></label><label>السعر بالدولار<input required type="number" min="0" step="0.01" value={form.priceUsd} onChange={e=>setForm({...form,priceUsd:e.target.value})} placeholder="بالدولار الأمريكي"/></label><label>السعر السابق بالدولار<input type="number" min="0" step="0.01" value={form.oldPrice} onChange={e=>setForm({...form,oldPrice:e.target.value})} placeholder="اختياري للخصم"/></label><label>المخزون<input required type="number" min="0" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})}/></label><label>شارة المنتج<input value={form.tag} onChange={e=>setForm({...form,tag:e.target.value})} placeholder="الأكثر مبيعًا، عرض خاص..."/></label><label>صورة المنتج<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{const file=e.target.files?.[0];if(!file)return;setError("جاري تجهيز الصورة...");compressProductImage(file,data=>{setForm({...form,imageData:data});setError("")},message=>setError(message))}}/></label><label className="wide">الوصف<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="وصف مختصر يظهر للزبائن"/></label></div>{error&&<div className="form-error">{error}</div>}<button className="primary-btn full" disabled={createProduct.isPending||updateProduct.isPending}>{createProduct.isPending||updateProduct.isPending?"جارٍ الحفظ...":editingId?"حفظ تعديلات المنتج":"حفظ المنتج وإظهاره في المتجر"}</button></form></div>}
    {activeSection!=="customers"&&activeSection!=="cards"&&activeSection!=="api"&&<button type="button" className="admin-sticky-balance" onClick={()=>{setActiveSection("customers");window.scrollTo({top:0,behavior:"smooth"});}}><span className="admin-sticky-balance-plus"><Plus size={20}/></span>إضافة رصيد لعميل</button>}
    {transferOpen&&<div className="overlay"><form className="product-modal" onSubmit={e=>{e.preventDefault();addAdmin.mutate({email:transferEmail})}}><button type="button" className="close-btn modal-close" onClick={()=>setTransferOpen(false)}><X/></button><span className="eyebrow">صلاحيات المتجر</span><h2>إضافة مدير مشارك</h2><p className="modal-copy">اكتب بريد الحساب الثاني بعد أن يسجل دخوله إلى Manus مرة واحدة. سيبقى المالك الحالي فعالًا ولن يتم فصل المتجر عن أي حساب.</p><label>بريد المدير المشارك<input required type="email" value={transferEmail} onChange={e=>setTransferEmail(e.target.value)} placeholder="manager@example.com"/></label>{error&&<div className="form-error">{error}</div>}<button className="primary-btn full" disabled={addAdmin.isPending}>{addAdmin.isPending?"جارٍ إضافة المدير...":"إضافة المدير المشارك"}</button></form></div>}
  </div>
}
function Stat({icon,label,value,suffix,delta,tone}:{icon:ReactNode;label:string;value:string;suffix:string;delta:string;tone?:string}){return <div className={`stat-card${tone?` stat-${tone}`:""}`}><div className="stat-icon">{icon}</div><span>{label}</span><strong>{value} <small>{suffix}</small></strong><em>{delta}</em></div>}
