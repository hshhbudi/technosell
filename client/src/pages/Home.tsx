
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  Gamepad2,
  Grid2X2,
  Gem,
  Gift,
  Headphones,
  CreditCard,
  ClipboardList,
  Flame,
  Bell,
  UserRound,
  Wifi,
  Wallet,
  Home as HomeIcon,
  Menu,
  MessageCircle,
  Send,
  Bot,
  Moon,
  Package,
  Search,
  ShieldCheck,
  BadgeCheck,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import ProductArtwork from "@/components/ProductArtwork";
import {
  appPointPriceCents,
  appPointsStep,
  appPointsTotalCents,
  appPointsValue,
  formatPointPrice,
  formatPoints,
} from "@shared/points";

const CustomerAuth = lazy(() => import("@/components/CustomerAuth"));
const CustomerOrderTracking = lazy(() => import("@/components/CustomerOrderTracking"));

type StoreProduct = {
  id: number;
  externalId: string;
  supplierDbId?: number;
  name: string;
  category:
    | "التطبيقات"
    | "الألعاب"
    | "المنتجات"
    | "الهواتف"
    | "الإكسسوارات"
    | "الخدمات والاتصالات"
    | "البطاقات الرقمية"
    | "العملات الرقمية"
    | "تفعيل الأرقام"
    | "السوشيال ميديا"
    | "الخدمات السورية"
    | "مزودات الإنترنت"
    | "التصميم"
    | "خدمات رقمية";
  subcategory: string;
  delivery: "id" | "code";
  price: number;
  stock: number;
  tag?: string;
  description: string;
  imageUrl?: string | null;
  accent: string;
  icon: "app" | "game" | "product";
  quantity?: { min?: string; max?: string } | null;
  quantityValues?: number[] | { min: number; max: number } | null;
  points?: number | null;
  markupPercent?: number;
  supplierPriceCents?: number;
  requires?: Array<{
    name?: string;
    question?: string;
    type?: string;
  }>;
};

const APP_ARABIC_NAMES: Array<[RegExp, string]> = [
  [/tiktok/i, "تيك توك"], [/tumile/i, "توميلي لايف"], [/meye?o/i, "ميو لايف"],
  [/soul\\s*chill/i, "سول تشيل"], [/soul\\s*u/i, "سول يو"], [/soul\\s*star/i, "سول ستار"],
  [/bigo/i, "بيجو لايف"], [/ahlan/i, "أهلًا شات"], [/likee/i, "لايكي لايف"],
  [/yalla/i, "يلا لايف"], [/kwai/i, "كواي"], [/talk\\s*talk/i, "توك توك"],
  [/up\\s*live/i, "أب لايف"], [/mico/i, "ميكو لايف"], [/4fun/i, "فور فن شات"],
  [/haki/i, "هاكي شات"], [/yoyo/i, "يويو شات"], [/yoho/i, "يوهو واكا"],
  [/falla/i, "فالا شات"], [/lama/i, "لاما شات"], [/lami/i, "لامي شات"],
  [/azal/i, "أزال لايف"], [/beela/i, "بيلا شات"], [/hawa/i, "حوا شات"],
  [/migo/i, "ميغو لايف"], [/poppo/i, "بوبو لايف"], [/party\\s*star/i, "بارتي ستار"],
  [/light\\s*chat/i, "لايت شات"], [/mr7ba/i, "مرحبا شات"], [/hayya?kom/i, "حياكم شات"],
  [/h(i|e)ya/i, "هيا شات"], [/tango/i, "تانجو"], [/sugo/i, "سوغو"],
  [/soyo/i, "سويو شات"], [/sky\\s*chat/i, "سكاي شات"], [/honey\\s*jar/i, "هاني جار"],
  [/imo/i, "إيمو"], [/livu/i, "ليف يو"], [/momo/i, "مومو لايف"],
  [/taka/i, "تاكا"], [/tada/i, "تادا شات"], [/e-?party/i, "إي بارتي"],
  [/yoparty/i, "يو بارتي"], [/yami/i, "يامي ستار"], [/laki/i, "لاكي شات"],
  [/doli/i, "دولي لايف"], [/hopi/i, "هوبي ستار"], [/nahki/i, "ناكي لايف"],
  [/yahoo/i, "ياهو ستار"], [/yudo/i, "يودو"], [/salam/i, "سلام شات"],
  [/our\\s*talk/i, "أور توك"], [/hi\\s*party/i, "هاي بارتي"], [/ditto/i, "ديتو لايف"],
  [/mango/i, "مانجو لايف"], [/wyak/i, "وياك شات"], [/allo/i, "ألو شات"],
  [/rostar/i, "روستار"], [/weso/i, "ويسو شات"], [/asha/i, "آشا لايف"],
  [/shila/i, "شيلا شات"], [/chamoji/i, "تشاموجي"], [/pk\\s*star/i, "بي كي ستار"],
  [/ti\\s*live/i, "تي آي لايف"], [/amisu/i, "أميسو بارتي"], [/sophia/i, "صوفيا شات"],
  [/hoob/i, "هوب شات"], [/nady/i, "نادي ستار"], [/lemi/i, "ليمي لايف"],
  [/oyuni/i, "أويوني"], [/nice\\s*chat/i, "نايس شات"], [/faby/i, "فابي ستار"],
  [/shaghaf/i, "شغف شات"], [/volistar/i, "فولي ستار"], [/wikoo/i, "ويكو"],
  [/moma/i, "موما لايف"], [/yula/i, "يولا شات"], [/yumi/i, "يومي شات"],
  [/ya?ha/i, "ياها شات"], [/sohi/i, "سوهي شات"], [/taj\\s*star/i, "تاج ستار"],
  [/tiktok/i, "تيك توك"], [/taka/i, "تاكا"], [/sodfa/i, "صدفة شات"],
  [/wego/i, "ويغو لايف"], [/saada/i, "سعادة"], [/higo/i, "هيغو شات"],
  [/habi/i, "هابي شات"], [/dana/i, "دانا"], [/kiti/i, "كيتي لايف"],
  [/hooka/i, "هوكا شات"], [/vilaa/i, "فيلا شات"], [/lions/i, "لايونز شات"],
  [/hilla/i, "هيلا شات"], [/kessmet/i, "كيسمت"], [/sahra/i, "سهرة شات"],
  [/waki/i, "واكي ستار"], [/layla/i, "ليلى شات"], [/leeski/i, "ليسكي"],
  [/oohla/i, "أوهلا شات"], [/nabd/i, "نبض شات"], [/waaw/i, "واو شات"],
  [/halla/i, "هلا لايف"], [/gam(et)?\\s*live/i, "غيمت لايف"], [/halo/i, "هالو ستار"],
  [/joyo/i, "جويو لايف"], [/hamster/i, "هامستر"], [/hoga/i, "هوغا شات"],
  [/maza/i, "مازا شات"], [/habby/i, "هابي شات"], [/will\\s*chill/i, "ويل تشيل"],
  [/we\\s*party/i, "وي بارتي"], [/zaar/i, "زار"], [/chillchat/i, "تشيل شات"],
  [/roka/i, "روكا لايف"], [/hiyoo/i, "هيو"], [/matemet/i, "ميت ميت"],
  [/tayyb/i, "طيب شات"], [/up\\s*fun/i, "أب فن"], [/fofo/i, "فوفو شات"],
  [/dika/i, "ديكا شات"], [/supermeet/i, "سوبر ميت"], [/karak/i, "كرك شات"],
  [/somatch/i, "سو ماتش"], [/laka/i, "لاكا شات"], [/hati/i, "هاتي شات"],
  [/we\\s*chill/i, "وي تشيل"], [/shabab/i, "شباب شات"], [/yayya/i, "يايا شات"],
  [/sama/i, "سما شات"], [/baat/i, "بات لايف"], [/lado/i, "لادو شات"],
  [/oloo/i, "أولو"], [/hami/i, "هامي بارتي"], [/zaffa/i, "زفة لايف"],
  [/mikoo/i, "ميكو"], [/litme/i, "ليت مي"], [/lotfun/i, "لوت فن"],
  [/yena/i, "يينا شات"], [/crush/i, "كراش لايف"], [/hoki/i, "هوكي شات"],
  [/woho/i, "وهو"], [/vone/i, "فون"], [/winko/i, "وينكو"],
  [/niu/i, "نيو شات"], [/arabstar/i, "عرب ستار"], [/ezzo/i, "إيزو"],
  [/sohha/i, "صحة لايف"], [/hay(i)?\\s*bulala/i, "هاي بولالا"],
  [/wahda/i, "وحدة"], [/taya/i, "تايا"], [/lama\\s*ludo/i, "لاما لودو"],
  [/rixo/i, "ريكسو"], [/sillagcc/i, "سيلا جي سي سي"], [/funni/i, "فني"],
  [/bota/i, "بوتا شات"], [/habi/i, "هابي شات"], [/niko/i, "نيكو شات"],
  [/pocoo/i, "بوكو شات"], [/holm/i, "هولم"], [/kitta/i, "كيتا"],
];
const transliterateAppName = (name: string) => {
  const words = name.replace(/[^a-zA-Z0-9\\s-]/g, " ").trim().split(/\\s+/).filter(Boolean);
  const map: Array<[RegExp, string]> = [
    [/tion/gi, "شن"], [/tch/gi, "تش"], [/sh/gi, "ش"], [/ch/gi, "تش"],
    [/th/gi, "ث"], [/kh/gi, "خ"], [/gh/gi, "غ"], [/ph/gi, "ف"],
    [/oo/gi, "و"], [/ee/gi, "ي"], [/ea/gi, "ي"], [/ai/gi, "اي"],
    [/ay/gi, "اي"], [/ou/gi, "او"], [/ow/gi, "او"], [/qu/gi, "كو"],
    [/ck/gi, "ك"], [/c/gi, "ك"], [/g/gi, "ج"], [/j/gi, "ج"],
    [/v/gi, "ڤ"], [/p/gi, "ب"], [/x/gi, "كس"], [/w/gi, "و"],
    [/y/gi, "ي"], [/z/gi, "ز"], [/s/gi, "س"], [/r/gi, "ر"],
    [/t/gi, "ت"], [/d/gi, "د"], [/f/gi, "ف"], [/h/gi, "ه"],
    [/k/gi, "ك"], [/l/gi, "ل"], [/m/gi, "م"], [/n/gi, "ن"],
    [/b/gi, "ب"], [/a/gi, "ا"], [/e/gi, "ي"], [/i/gi, "ي"],
    [/o/gi, "و"], [/u/gi, "و"],
  ];
  return words.map((word) => {
    let value = word;
    for (const [pattern, letter] of map) value = value.replace(pattern, letter);
    return value;
  }).join(" ");
};
const arabicAppName = (name: string) =>
  APP_ARABIC_NAMES.find(([pattern]) => pattern.test(name))?.[1] || transliterateAppName(name);

const APP_GROUP_ALIASES: Array<[RegExp, string]> = [
  [/soul\s*chill/i, "سول تشيل"], [/soul\s*u\b/i, "سول يو"], [/soul\s*star/i, "سول ستار"],
  [/talk\s*talk/i, "توك توك"], [/up\s*live/i, "أب لايف"], [/party\s*star/i, "بارتي ستار"],
  [/light\s*chat/i, "لايت شات"], [/sky\s*chat/i, "سكاي شات"], [/honey\s*jar/i, "هاني جار"],
  [/our\s*talk/i, "أور توك"], [/hi\s*party/i, "هاي بارتي"], [/nice\s*chat/i, "نايس شات"],
  [/taj\s*star/i, "تاج ستار"], [/hay\s*bulala/i, "هاي بولالا"], [/lama\s*ludo/i, "لاما لودو"],
  [/pk\s*star/i, "بي كي ستار"], [/ti\s*live/i, "تي آي لايف"], [/we\s*party/i, "وي بارتي"],
  [/will\s*chill/i, "ويل تشيل"], [/we\s*chill/i, "وي تشيل"], [/up\s*fun/i, "أب فن"],
  [/game\s*live/i, "غيمت لايف"], [/haya/i, "هيا شات"], [/tiktok/i, "تيك توك"],
  [/tumile/i, "توميلي لايف"], [/meyo/i, "ميو لايف"], [/bigo/i, "بيجو لايف"],
  [/ahlan/i, "أهلًا شات"], [/likee/i, "لايكي لايف"], [/yalla/i, "يلا لايف"],
  [/kwai/i, "كواي"], [/mico/i, "ميكو لايف"], [/4fun/i, "فور فن شات"],
  [/haki/i, "هاكي شات"], [/yoyo/i, "يويو شات"], [/yoho/i, "يوهو واكا"],
  [/falla/i, "فالا شات"], [/lama/i, "لاما شات"], [/lami/i, "لامي شات"],
  [/azal/i, "أزال لايف"], [/beela/i, "بيلا شات"], [/hawa/i, "حوا شات"],
  [/migo/i, "ميغو لايف"], [/poppo/i, "بوبو لايف"], [/mr7ba/i, "مرحبا شات"],
  [/tango/i, "تانجو"], [/sugo/i, "سوغو"], [/soyo/i, "سويو شات"], [/imo/i, "إيمو"],
  [/livu/i, "ليف يو"], [/momo/i, "مومو لايف"], [/taka/i, "تاكا"], [/tada/i, "تادا شات"],
  [/yami/i, "يامي ستار"], [/laki/i, "لاكي شات"], [/doli/i, "دولي لايف"], [/hopi/i, "هوبي ستار"],
  [/yudo/i, "يودو"], [/salam/i, "سلام شات"], [/ditto/i, "ديتو لايف"], [/mango/i, "مانجو لايف"],
  [/allo/i, "ألو شات"], [/rostar/i, "روستار"], [/weso/i, "ويسو شات"], [/asha/i, "آشا لايف"],
  [/shila/i, "شيلا شات"], [/amisu/i, "أميسو بارتي"], [/sophia/i, "صوفيا شات"],
  [/nady/i, "نادي ستار"], [/lemi/i, "ليمي لايف"], [/wikoo/i, "ويكو"], [/yumi/i, "يومي شات"],
  [/halla/i, "هلا لايف"], [/halo/i, "هالو ستار"], [/hamster/i, "هامستر"], [/hoga/i, "هوغا شات"],
  [/maza/i, "مازا شات"], [/roka/i, "روكا لايف"], [/hiyoo/i, "هيو"], [/vone/i, "فون"],
  [/winko/i, "وينكو"], [/niu/i, "نيو شات"], [/arabstar/i, "عرب ستار"], [/ezzo/i, "إيزو"],
  [/bota/i, "بوتا شات"], [/niko/i, "نيكو شات"], [/pocoo/i, "بوكو شات"], [/kitta/i, "كيتا"],
];

const isGenericAppSection = (subcategory: string) =>
  /^(apps?\s+section|app\s+section)$/i.test(subcategory.trim());

const getAppGroupName = (product: StoreProduct) => {
  const subcategory = (product.subcategory || "").trim();
  if (subcategory && !isGenericAppSection(subcategory)) return subcategory;
  const match = APP_GROUP_ALIASES.find(([pattern]) => pattern.test(product.name));
  if (match) return match[1];
  const baseName = product.name
    .replace(/\s*[-–—|:]?\s*\d[\d,.\s]*(?:coins?|diamonds?|points?|beans?|credits?|gifts?|نقطة|نقاط|ماسة|ماسات|عملة|عملات|كوينز?)\b.*$/i, "")
    .replace(/\s*[-–—|:].*$/, "")
    .trim();
  return baseName || product.name.trim() || "تطبيق";
};

const money = (cents: number) =>
  `$ ${(Number(cents || 0) / 100).toFixed(2)}`;

const pointsPricing = (product: StoreProduct) => ({
  supplierPriceCents: product.supplierPriceCents ?? 0,
  markupPercent: product.markupPercent ?? 8,
  quantity: Number(product.quantity?.min || 1),
  points: product.points ?? null,
});

const isGameProduct = (
  category: string,
  name = "",
  subcategory = ""
) =>
  /(ألعاب|العاب|game|games)/i.test(category) ||
  /(pubg|ببجي|free\s*fire|فري\s*فاير|jawaker|جواكر|call\s*of\s*duty|كول\s*اوف\s*ديوتي|mobile\s*legends|mlbb|roblox|minecraft|clash\s*of\s*clans|efootball|فيفا|fortnite|steam|playstation|xbox)/i.test(
    `${name} ${subcategory}`
  );

const isFreeFireProduct = (name = "", subcategory = "") =>
  /(free\s*fire|فري\s*فاير)/i.test(`${name} ${subcategory}`);

const isPubgProduct = (name = "", subcategory = "") =>
  /(pubg|ببجي)/i.test(`${name} ${subcategory}`);

const isCodeProduct = (
  name = "",
  subcategory = "",
  description = ""
) =>
  /(code|redeem|voucher|gift|كود|بطاقة|كرت)/i.test(
    `${name} ${subcategory} ${description}`
  );

const isBlockedCodeProduct = (
  name = "",
  subcategory = "",
  description = ""
) =>
  (isFreeFireProduct(name, subcategory) ||
    isPubgProduct(name, subcategory)) &&
  isCodeProduct(name, subcategory, description);

const freeFireSection = (
  name: string,
  subcategory: string,
  description: string
) =>
  isCodeProduct(name, subcategory, description)
    ? "Free Fire أكواد"
    : "Free Fire شحن بالـID";

export default function Home() {
  const supplierQuery = trpc.supplier.catalog.useQuery(undefined, {
    staleTime: 60_000,
  });
  const manualProductsQuery = trpc.products.list.useQuery(undefined, { staleTime: 60_000 });
  const supplierCategoryOverridesQuery = trpc.supplier.publicCategories.useQuery(undefined, { staleTime: 60_000 });

  const customerQuery = trpc.customer.me.useQuery();
  const rewardsQuery = trpc.customer.rewards.useQuery(undefined, { enabled: Boolean(customerQuery.data), staleTime: 15_000 });
  const spinWheel = trpc.customer.spinWheel.useMutation({
    onSuccess: async (result) => {
      setActiveWheelSpinId(result.id);
      setWheelResult({ discountPercent: result.discountPercent, discountCategory: result.discountCategory });
      await rewardsQuery.refetch();
      window.setTimeout(() => setWheelSpinning(false), 1200);
      setToast(`مبروك! ربحت خصم ${result.discountPercent}% على ${result.discountCategory}`);
      setTimeout(() => setToast(""), 4200);
    },
    onError: (error) => { setWheelSpinning(false); setToast(error.message); setTimeout(() => setToast(""), 3200); },
  });

  const [active, setActive] =
    useState<StoreProduct["category"]>("التطبيقات");

  const [subcategory, setSubcategory] = useState("");
  const [selectedApp, setSelectedApp] = useState("");
  const [query, setQuery] = useState("");
  const [heroQuery, setHeroQuery] = useState("");
  const [selected, setSelected] = useState<StoreProduct | null>(null);
  const [targetId, setTargetId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [toast, setToast] = useState("");
  const [activeWheelSpinId, setActiveWheelSpinId] = useState<number | null>(null);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelResult, setWheelResult] = useState<{ discountPercent: number; discountCategory: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  // التصميم الداكن هو الافتراضي لأول زيارة، واختيار الوضع النهاري
  // يُحفظ في المتصفح حتى يبقى بعد تحديث الصفحة.
  const [lightMode, setLightMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("raseed-theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("raseed-theme", lightMode ? "light" : "dark");
    } catch {
      // التخزين غير متاح (وضع خاص)؛ يبقى الاختيار للجلسة الحالية فقط.
    }
    document.documentElement.classList.toggle("raseed-light", lightMode);
    return () => document.documentElement.classList.remove("raseed-light");
  }, [lightMode]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantDraft, setAssistantDraft] = useState("");
  const [assistantMessages, setAssistantMessages] = useState<Array<{ role: "assistant" | "customer"; text: string }>>([
    { role: "assistant", text: "أهلاً بك في مساعد رصيد 👋 اسألني عن المتجر أو أي موضوع عام، وسأحاول مساعدتك." },
  ]);
  const assistantChat = trpc.assistant.chat.useMutation();

  const directTopup = trpc.customer.directTopup.useMutation({
    onSuccess: async () => {
      setActiveWheelSpinId(null);
      setSelected(null);
      setTargetId("");
      setQuantity("");

      await customerQuery.refetch();

      setToast(
        "تم إرسال طلب الشحن إلى Fast4Top؛ لمتابعة الحالة تواصل معنا على رقم الدعم"
      );

      setTimeout(() => setToast(""), 3200);
    },

    onError: (error) => {
      setToast(error.message);
      setTimeout(() => setToast(""), 3200);
    },
  });

  // منتجات المورد المعتمدة والمفعّلة من قاعدة البيانات
  const supplierCategoryOverrides = supplierCategoryOverridesQuery.data ?? [];
  const supplierProducts: StoreProduct[] = (
  supplierQuery.data?.products ?? []
).map((p) => {
  const category = p.category ?? "";
  const subcategory = p.subcategory ?? "";
  const description = p.description ?? "";

  return {
    id: p.id,
    externalId: String(p.externalId),
    supplierDbId: p.id,

    name: p.name,

    category: (p.storeSection || (isGameProduct(category, p.name, subcategory) ? "الألعاب" : /(mtn|syriatel|سيريتل|سيرياتيل|اتصالات|رصيد الهاتف)/i.test(`${category} ${p.name} ${subcategory}`) ? "الخدمات والاتصالات" : /(بطاقات|كروت|voucher|gift.?card|اشتراك|subscription)/i.test(`${category} ${p.name} ${subcategory}`) ? "البطاقات الرقمية" : /(app|application|تطبيق|بث مباشر|social)/i.test(`${category} ${p.name} ${subcategory}`) ? "التطبيقات" : "خدمات رقمية")) as StoreProduct["category"],

    subcategory: (() => {
      const sourceName = isFreeFireProduct(p.name, subcategory)
        ? freeFireSection(p.name, subcategory, description)
        : /pubg|ببجي/i.test(`${p.name} ${subcategory}`) ? "PUBG" : subcategory;
      return supplierCategoryOverrides.find(item => item.sourceName === sourceName)?.displayName || sourceName;
    })(),

    delivery:
      isFreeFireProduct(p.name, subcategory) &&
      isCodeProduct(p.name, subcategory, description)
        ? "code"
        : "id",

    price: p.sellingPriceCents,
    stock: p.available ? 99 : 0,
    quantity: p.quantity ? {
      min: String(p.quantity),
      max: String(
        p.quantityValues && !Array.isArray(p.quantityValues)
          ? (p.quantityValues as { min?: number; max?: number }).max
          : p.quantity
      ),
    } : null,
    quantityValues: Array.isArray(p.quantityValues)
      ? p.quantityValues.map(Number).filter((value: number) => Number.isSafeInteger(value) && value > 0)
      : p.quantityValues && typeof p.quantityValues === "object"
        ? { min: Number((p.quantityValues as { min?: number; max?: number }).min), max: Number((p.quantityValues as { min?: number; max?: number }).max) }
        : null,

    points: p.points ?? null,
    markupPercent: p.markupPercent,
    supplierPriceCents: p.supplierPriceCents,

    description,
    imageUrl: p.imageUrl || supplierCategoryOverrides.find(item => item.sourceName === subcategory)?.imageUrl || null,

    accent: isGameProduct(category, p.name, subcategory)
      ? "blue"
      : "pink",

    icon: isGameProduct(category, p.name, subcategory)
      ? "game"
      : "app", 
    
    requires: Array.isArray(p.requires) ? p.requires : [],
  };
});

  // إخفاء منتجات الأكواد المحظورة من الشحن المباشر مع إبقاء بقية أقسام المورد.
  const supplierOnlyIdProducts = supplierProducts.filter(
    (product) =>
      !isBlockedCodeProduct(
        product.name,
        product.subcategory ?? "",
        product.description ?? ""
      )
  );

  // منتجات المورد الرقمية مع المنتجات اليدوية المنشورة من لوحة الإدارة.
  const manualProducts: StoreProduct[] = (manualProductsQuery.data ?? []).map((p) => ({
    id: p.id, externalId: "manual-" + p.id, name: p.name,
    category: (["التطبيقات", "الألعاب", "المنتجات", "الهواتف", "الإكسسوارات", "الخدمات والاتصالات", "البطاقات الرقمية", "خدمات رقمية"].includes(p.category) ? p.category : "المنتجات") as StoreProduct["category"],
    subcategory: p.category, delivery: "id",
    price: Number(p.priceUsdCents ?? p.price ?? 0), stock: Number(p.stock ?? 0),
    tag: p.tag ?? undefined, description: p.description ?? "", imageUrl: p.imageUrl ?? null,
    accent: "gold", icon: "product",
  }));
  // يعرض المتجر المنتجات التي اختارها المالك من Fast4Top إضافة إلى المنتجات اليدوية المنشورة.
  const products: StoreProduct[] = [...supplierOnlyIdProducts, ...manualProducts];

  const assistantStoreContext = useMemo(
    () => products.slice(0, 180).map((product) => [
      `المنتج: ${product.name}`,
      `القسم: ${product.category}`,
      product.subcategory ? `التصنيف: ${product.subcategory}` : "",
      `السعر الظاهر: ${money(product.price)}`,
      `التوفر: ${product.stock > 0 ? "متاح" : "غير متاح"}`,
      product.category === "التطبيقات" && product.points ? `النقاط: ${product.points}` : "",
    ].filter(Boolean).join(" | ")).join("\n"),
    [products]
  );

  const appGroups = useMemo(() => {
    if (active !== "التطبيقات") return [];
    const grouped = new Map<string, StoreProduct[]>();
    for (const product of products) {
      if (product.category !== "التطبيقات") continue;
      // بعض منتجات Fast4Top تصل بتصنيف عام اسمه Apps Section.
      // لا نجمعها كلها في بطاقة واحدة؛ كل اسم تطبيق يجب أن يظهر كبطاقة مستقلة
      // حتى تظهر صورته وباقاته بشكل صحيح على الهاتف والكمبيوتر.
      const key = getAppGroupName(product);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(product);
    }
    return Array.from(grouped.entries()).map(([name, items]) => ({
      name, items,
      imageUrl: supplierCategoryOverrides.find(item => item.displayName === name || item.sourceName === name)?.imageUrl || items.find(item => item.imageUrl)?.imageUrl || null,
      productCount: items.length,
      minPrice: Math.min(...items.map((item) => item.price).filter((price) => price > 0)),
    })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [products, active, supplierCategoryOverrides]);

  const subcategories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .filter((p) => p.category === active)
            .map((p) => p.subcategory)
            .filter(Boolean)
        )
      ),
    [products, active]
  );

  useEffect(() => {
    if (
      subcategory &&
      !subcategories.includes(subcategory)
    ) {
      setSubcategory("");
    }
  }, [subcategories, subcategory]);

  const filtered = useMemo(
    () =>
      products.filter(
        (p) =>
          p.category === active &&
          (active !== "التطبيقات" || !selectedApp || getAppGroupName(p) === selectedApp) &&
          (!subcategory || p.subcategory === subcategory) &&
          p.name.toLowerCase().includes(query.toLowerCase())
      ),
    [products, active, subcategory, selectedApp, query]
  );

  // أثناء تحميل الكتالوج لا نعرض رسائل "لا توجد منتجات" ولا نخفي الأقسام؛
  // تظهر حالة التحميل أولاً، وبعد اكتمال الطلبين فقط تُحسم الفراغات الحقيقية.
  const catalogLoading = supplierQuery.isPending || manualProductsQuery.isPending;
  const categoryProductCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const renderCatalogSkeleton = (label: string) => (
    <div className="catalog-skeleton" role="status" aria-label={label}>
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="catalog-skeleton-card" aria-hidden="true">
          <span />
          <b />
          <small />
        </div>
      ))}
      <p>{label}</p>
    </div>
  );

  const selectCategory = (
    value: StoreProduct["category"]
  ) => {
    setActive(value);
    setSubcategory("");
    setSelectedApp("");
    setQuery("");
  };

  const hasQuantity = (p: StoreProduct) =>
    Boolean(Array.isArray(p.quantityValues) && p.quantityValues.length) ||
    Boolean(p.quantityValues && !Array.isArray(p.quantityValues));

  const selectedPricing = selected ? pointsPricing(selected) : null;

  const selectedPoints = selectedPricing
    ? Math.max(1, Number(quantity) || appPointsValue(selectedPricing))
    : 1;

  const computedTotal = selected
    ? selected.category === "التطبيقات"
      ? selectedPoints === appPointsValue(pointsPricing(selected))
        ? selected.price
        : appPointsTotalCents(pointsPricing(selected), selectedPoints)
      : (() => {
          const min = Number(selected.quantity?.min || 1);

          const q = hasQuantity(selected)
            ? Math.max(min, Number(quantity) || min)
            : 1;

          return Math.max(
            1,
            Math.round(selected.price * (q / min))
          );
        })()
    : 0;

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 2800);
  };

  const startTopup = (product: StoreProduct) => {
    // المنتجات اليدوية لا يتم إرسالها إلى Fast4Top
    if (!product.supplierDbId) {
      showToast(
        "هذا المنتج غير متاح للشحن المباشر حاليًا"
      );
      return;
    }

    if (!customerQuery.data) {
      setAuthOpen(true);
      showToast("سجّل دخولك أولًا للشحن المباشر");
      return;
    }

    setSelected(product);
    setTargetId("");
    setQuantity(
      product.category === "التطبيقات"
        ? String(appPointsValue(pointsPricing(product)))
        : Array.isArray(product.quantityValues) && product.quantityValues.length
          ? String(product.quantityValues[0])
          : product.quantityValues && !Array.isArray(product.quantityValues)
            ? String(product.quantityValues.min)
            : ""
    );
  };

  const sendAssistantMessage = async (rawText: string) => {
    const message = rawText.trim();
    if (!message) return;
    setAssistantMessages((items) => [...items, { role: "customer", text: message }]);
    setAssistantDraft("");
    try {
      const result = await assistantChat.mutateAsync({ message, storeContext: assistantStoreContext });
      setAssistantMessages((items) => [...items, { role: "assistant", text: result.answer }]);
    } catch {
      setAssistantMessages((items) => [...items, { role: "assistant", text: "المساعد غير متاح مؤقتًا. جرّب بعد قليل أو تواصل مع الدعم البشري عبر واتساب." }]);
    }
  };

  const submitTopup = () => {
    if (!selected) return;

    if (!selected.supplierDbId) {
      showToast("معرّف منتج المورد غير موجود");
      return;
    }

    const target =
      selected.delivery === "code"
        ? undefined
        : targetId.trim();

    if (selected.delivery !== "code" && !target) {
      showToast("أدخل الـID المطلوب للشحن");
      return;
    }

    const q =
      selected.category === "التطبيقات"
        ? selectedPoints
        : hasQuantity(selected)
          ? Math.max(
              Number(selected.quantity?.min || 1),
              Number(quantity) || 1
            )
          : undefined;

    directTopup.mutate({
      // نرسل المعرّف الداخلي من قاعدة البيانات
      // وليس externalId الخاص بالمورد
      supplierProductId: selected.supplierDbId,

      name: selected.name,
      category: selected.subcategory,
      targetId: target,
      quantity: q,
      totalCents: computedTotal,
      wheelSpinId: activeWheelSpinId ?? undefined,
    });
  };
  // بحث شامل من الواجهة الرئيسية عبر كل الأقسام
  const heroSearchResults = useMemo(() => {
    const term = heroQuery.trim().toLowerCase();
    if (!term) return [];
    return products
      .filter((p) =>
        `${p.name} ${p.subcategory} ${p.category} ${arabicAppName(p.name)}`
          .toLowerCase()
          .includes(term)
      )
      .slice(0, 24);
  }, [products, heroQuery]);

  // الأكثر شعبية: أرخص باقة متاحة لكل لعبة/تطبيق، حتى يكون «يبدأ من» دقيقًا.
  // الألعاب والتطبيقات منفصلة تمامًا: كل قسم يعرض نوعه فقط ولا يخلطهما.
  const { popularGames, popularApps } = useMemo(() => {
    const pick = (category: StoreProduct["category"], limit: number) => {
      const cheapest = new Map<string, StoreProduct>();
      for (const product of products) {
        if (product.category !== category || product.stock <= 0 || !product.supplierDbId) continue;
        const key = (product.subcategory || product.name).toLowerCase();
        const current = cheapest.get(key);
        if (!current || product.price < current.price) cheapest.set(key, product);
      }
      return [...cheapest.values()].slice(0, limit);
    };
    return { popularGames: pick("الألعاب", 4), popularApps: pick("التطبيقات", 4) };
  }, [products]);

  const renderProductCard = (p: StoreProduct, startingPrice = false) => (
    <article className="legacy-card" key={`${p.id}-${p.name}`}>
      <div className={`legacy-card-art ${p.accent}`}>
        {p.tag && <b className="legacy-tag">{p.tag}</b>}
        <span className={`store-stock-badge ${p.stock > 0 ? "in" : "out"}`}>
          {p.stock > 0 ? "متاح" : "غير متاح"}
        </span>
        <ProductArtwork
          name={p.name}
          category={p.category}
          subcategory={p.subcategory}
          imageUrl={p.imageUrl}
          externalId={p.externalId}
          fit={p.icon === "product" ? "cover" : "contain"}
        />
      </div>
      <div className="legacy-card-info">
        <span>{p.subcategory}</span>
        <h3>{p.name}</h3>
        {p.category === "التطبيقات" && (
          <small className="legacy-arabic-name">{arabicAppName(p.name)}</small>
        )}
        {p.category === "التطبيقات" &&
          (p.points != null || Number(p.quantity?.min || 1) > 1) && (
            <span className="legacy-points-badge">
              {formatPoints(
                appPointsValue({
                  points: p.points,
                  quantity: Number(p.quantity?.min || 1),
                })
              )}{" "}
              نقطة
            </span>
          )}
        <p>{p.description}</p>
        <div className="legacy-card-bottom">
          <span className="legacy-card-price">
            {startingPrice && <small>يبدأ من</small>}
            <strong>{money(p.price)}</strong>
          </span>
          {p.supplierDbId ? (
            <button onClick={() => startTopup(p)} disabled={p.stock <= 0}>
              <Zap size={14} aria-hidden="true" />
              {p.stock > 0 ? "اشحن" : "غير متاح"}
            </button>
          ) : (
            <a
              className="legacy-manual-order"
              href={
                "https://wa.me/994408440648?text=" +
                encodeURIComponent("مرحباً، أريد الاستفسار وطلب: " + p.name)
              }
              target="_blank"
              rel="noreferrer"
            >
              اطلب عبر واتساب
            </a>
          )}
        </div>
      </div>
    </article>
  );

  return (
    <div
      className={`legacy-store ${lightMode ? "theme-light" : ""}`}
      dir="rtl"
    >
      
      <header className="legacy-header">
        <Link href="/" className="legacy-logo">
          <img className="raseed-logo-image" src="/icons/raseed-logo.svg" alt="رصيد" />
          <span className="raseed-wordmark"><b dir="rtl">رصيد</b><small dir="ltr">RASEED</small></span>
        </Link>

        <nav className={menuOpen ? "open" : ""}>
          <button onClick={() => window.scrollTo({top:0,behavior:"smooth"})}><HomeIcon size={17}/> الرئيسية</button>
          <button onClick={() => document.getElementById("category-links")?.scrollIntoView({behavior:"smooth"})}><Package size={17}/> الأقسام</button>
          <button onClick={() => document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"})}><Smartphone size={17}/> المنتجات</button>
        </nav>

        <div className="legacy-actions raseed-header-actions">
          <button type="button" className="store-theme-toggle" onClick={() => setLightMode(v => !v)} aria-label="تغيير المظهر">{lightMode ? <Sun size={19}/> : <Moon size={19}/>}</button>
          <button type="button" className="raseed-header-account" onClick={() => setAuthOpen(true)} aria-label="تسجيل الدخول أو إنشاء حساب">
            <UserRound size={21}/>
            <span>مرحباً بك</span>
            <ChevronLeft size={16}/>
          </button>
        </div>

      </header>

      <main>
        <div className="raseed-store-layout"><div className="raseed-main-column"><section className="legacy-hero store-hero">
          <div className="store-hero-copy">
            <span className="legacy-kicker">
              <Sparkles size={14} /> رصيد • متجر الشحن الرقمي
            </span>
            <h1>شو بدك <strong>تشحن</strong> اليوم؟</h1>
            <p>
              شحن ألعاب وتطبيقات لايف وبطاقات رقمية من رصيد حسابك،
              وتابع طلبك خطوة بخطوة من مكان واحد.
            </p>
            <form
              className="store-hero-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                document.getElementById("store-search-results")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <Search size={20} aria-hidden="true" />
              <input
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="شو بدك تشحن؟"
                aria-label="ابحث عن لعبة أو تطبيق"
              />
              {heroQuery && (
                <button type="button" className="store-search-clear" onClick={() => setHeroQuery("")} aria-label="مسح البحث">
                  <X size={17} />
                </button>
              )}
              <button type="submit" className="store-search-submit">ابحث</button>
            </form>
            <div className="store-hero-quick" aria-label="عمليات بحث سريعة">
              {["PUBG", "Free Fire", "بيجو", "تيك توك"].map((term) => (
                <button key={term} type="button" onClick={() => setHeroQuery(term)}>{term}</button>
              ))}
            </div>
            <div className="store-hero-points">
              <span><Zap size={15} /> شحن مباشر بالـ ID</span>
              <span><ShieldCheck size={15} /> رصيد حسابك محفوظ</span>
              <span><ClipboardList size={15} /> تتبّع واضح للطلب</span>
            </div>
          </div>
          <div className="store-hero-art" aria-hidden="true">
            <div className="store-hero-orb"><Gamepad2 size={54} /></div>
            <div className="store-hero-chip chip-a"><Smartphone size={18} /> تطبيقات لايف</div>
            <div className="store-hero-chip chip-b"><Gift size={18} /> عروض ومكافآت</div>
            <div className="store-hero-chip chip-c"><Wallet size={18} /> رصيد واحد لكل شي</div>
          </div>
        </section>

        {heroQuery.trim() && (
          <section className="store-section store-search-results" id="store-search-results" aria-label="نتائج البحث">
            <div className="store-section-head">
              <div>
                <span className="legacy-kicker">نتائج البحث</span>
                <h2>نتائج «{heroQuery.trim()}»</h2>
              </div>
              <button type="button" className="store-clear-link" onClick={() => setHeroQuery("")}>إلغاء البحث</button>
            </div>
            {catalogLoading ? (
              renderCatalogSkeleton("جارٍ تحميل المنتجات...")
            ) : heroSearchResults.length ? (
              <div className="legacy-grid">{heroSearchResults.map((p) => renderProductCard(p))}</div>
            ) : (
              <div className="legacy-empty">
                <Package size={32} />
                <p>ما لقينا منتجات مطابقة لبحثك. جرّب اسم اللعبة أو التطبيق بالإنجليزية أو العربية.</p>
              </div>
            )}
          </section>
        )}

        <section className="store-balance-row" aria-label="رصيدك وخدمات المتجر">
          <div className="raseed-wallet-card store-wallet-card">
            <button
              type="button"
              className="store-wallet-offers-badge"
              onClick={() => document.getElementById("raseed-offers")?.scrollIntoView({behavior:"smooth",block:"start"})}
            >
              <Gift size={17} aria-hidden="true" />
              <span>عروض ذهبية</span>
            </button>
            <div className="raseed-wallet-illustration" aria-hidden="true"><Wallet size={56}/><span>✦</span></div>
            <div className="raseed-wallet-summary">
              <span>رصيدي الحالي</span>
              <strong>{customerQuery.data ? money(customerQuery.data.balanceCents ?? 0) : "سجّل دخولك"}</strong>
              <small>{customerQuery.data ? "جاهز للشحن من رصيدك" : "عبّي رصيدك واشحن متى ما بدك"}</small>
            </div>
            <button className="raseed-wallet-add-button" onClick={() => setAuthOpen(true)} aria-label="إضافة رصيد"><i>＋</i><span>اشحن</span></button>
          </div>
          <div className="store-trust-strip">
            <div><ShieldCheck size={20}/><strong>حسابك ورصيدك</strong><small>رصيدك مرتبط بحسابك</small></div>
            <div><Zap size={20}/><strong>شحن بالـ ID</strong><small>اختر الباقة وأدخل معرّفك</small></div>
            <div><ClipboardList size={20}/><strong>متابعة الطلب</strong><small>شوف حالة شحنتك من حسابك</small></div>
            <div><Headphones size={20}/><strong>دعم متواصل</strong><small>مساعد داخل المتجر وواتساب</small></div>
          </div>
        </section>

<section className="legacy-category-row" id="category-links" aria-label="أقسام متجر رصيد">
  {([
    {category:"الألعاب",icon:<Gamepad2/>,title:"ألعاب",hint:"شحن الألعاب بالـ ID",kind:"games"},
    {category:"التطبيقات",icon:<Grid2X2/>,title:"تطبيقات",hint:"شحن تطبيقات اللايف",kind:"apps"},
    {category:"البطاقات الرقمية",icon:<CreditCard/>,title:"بطاقات",hint:"بطاقات رقمية واشتراكات",kind:"cards"},
    {category:"الخدمات والاتصالات",icon:<Gem/>,title:"الخدمات",hint:"MTN وسيريتل وخدمات رقمية",kind:"services"},
  ] as const).filter(item =>
    // بعد اكتمال التحميل نخفي بطاقات الأقسام الفارغة حتى لا نرسل الزائر لصفحة خالية.
    catalogLoading || active === item.category || (categoryProductCounts.get(item.category) ?? 0) > 0
  ).map(item => (
    <button key={item.category} className={`category-tile category-${item.kind} ${active === item.category ? "selected" : ""}`} onClick={() => selectCategory(item.category)}>
      <span className="category-card-icon">{item.icon}</span><strong>{item.title}</strong><small>{item.hint}</small>
    </button>
  ))}
  <button type="button" className="category-tile category-offers" onClick={() => document.getElementById("raseed-offers")?.scrollIntoView({behavior:"smooth",block:"start"})}>
    <span className="category-card-icon"><Gift/></span><strong>عروض</strong><small>هدايا وعروض رصيد</small>
  </button>
</section>

        {!heroQuery.trim() && (catalogLoading || popularGames.length > 0 || popularApps.length > 0) && (
          <section className="store-section store-popular" aria-label="الأكثر شعبية">
            <div className="store-section-head">
              <div>
                <h2 className="store-popular-title"><Flame size={24} aria-hidden="true" /> الأكثر شعبية</h2>
              </div>
            </div>
            {catalogLoading ? (
              renderCatalogSkeleton("جارٍ تحميل المنتجات...")
            ) : (
              <>
                {popularGames.length > 0 && (
                  <div className="store-popular-group" aria-label="ألعاب شعبية">
                    <div className="store-popular-subhead">
                      <h3><Gamepad2 size={19} aria-hidden="true" /> ألعاب شعبية</h3>
                      <button type="button" className="store-clear-link" onClick={() => { selectCategory("الألعاب"); document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"}); }}>
                        كل الألعاب <ChevronLeft size={15}/>
                      </button>
                    </div>
                    <div className="legacy-grid">{popularGames.map((p) => renderProductCard(p, true))}</div>
                  </div>
                )}
                {popularApps.length > 0 && (
                  <div className="store-popular-group" aria-label="تطبيقات شعبية">
                    <div className="store-popular-subhead">
                      <h3><Smartphone size={19} aria-hidden="true" /> تطبيقات شعبية</h3>
                      <button type="button" className="store-clear-link" onClick={() => { selectCategory("التطبيقات"); document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"}); }}>
                        كل التطبيقات <ChevronLeft size={15}/>
                      </button>
                    </div>
                    <div className="legacy-grid">{popularApps.map((p) => renderProductCard(p, true))}</div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

<section className="raseed-promo-banner" id="raseed-offers" aria-label="عروض رصيد">
          <div className="raseed-promo-copy">
            <span>العروض المميزة</span>
            <strong>هدايا وعروض رصيد مختارة</strong>
            <button type="button" onClick={() => document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"})}>تسوّق الآن <ChevronLeft size={17}/></button>
          </div>
          <div className="raseed-promo-art" aria-hidden="true"><Package/><Sparkles/><CreditCard/></div>
        </section>

                <section className="legacy-catalog" id="catalog">
          <div className="legacy-section-head">
            <div>
              <span className="legacy-kicker">DIRECT TOPUP / الشحن المباشر</span>
              <h2>{active === "التطبيقات" && selectedApp ? selectedApp : `قسم ${active}`}</h2>
              {active === "التطبيقات" && selectedApp && <small className="app-section-count">{filtered.length} منتج متاح</small>}
            </div>
            {(!(active === "التطبيقات" && !selectedApp)) && (
              <div className="legacy-search">
                <Search size={18}/>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث داخل هذا القسم..."/>
              </div>
            )}
          </div>
          {active === "التطبيقات" && !selectedApp ? (
            <div className="app-directory" aria-label="اختر التطبيق">
              {appGroups.map((app) => (
                <article key={app.name} className="app-directory-card">
                  <button type="button" className="app-directory-main" onClick={() => {setSelectedApp(app.name);setSubcategory("");setQuery("");}}>
                    <div className="app-directory-art">
                      {(() => {
                        // استخدم صورة أول باقة فعلية؛ اسم المجموعة العربي قد لا يطابق
                        // اسم ملف الصورة المحلي، وكان ذلك يعرض الغلاف البني الافتراضي.
                        const cover = app.items[0];
                        return <ProductArtwork
                          name={cover?.name || app.name}
                          category="التطبيقات"
                          subcategory={cover?.subcategory || app.name}
                          imageUrl={cover?.imageUrl || app.imageUrl}
                          externalId={cover?.externalId}
                          fit="contain"
                        />;
                      })()}
                    </div>
                    <div className="app-directory-heading">
                      <strong>{app.name}</strong>
                      <span>{app.productCount} باقات متاحة{Number.isFinite(app.minPrice) ? ` • ابتداءً من ${money(app.minPrice)}` : ""}</span>
                    </div>
                    <ChevronLeft size={18} aria-hidden="true"/>
                  </button>
                  <div className="app-package-strip" aria-label={`باقات ${app.name}`}>
                    {app.items.slice(0, 5).map((item, index) => (
                      <button
                        type="button"
                        key={`${item.id}-${item.name}-${index}`}
                        className="app-package-mini"
                        title={item.name}
                        onClick={() => startTopup(item)}
                      >
                        <span className="app-package-art">
                          <ProductArtwork
                            name={item.name}
                            category={item.category}
                            subcategory={item.subcategory}
                            imageUrl={item.imageUrl}
                            externalId={item.externalId}
                            fit="contain"
                          />
                        </span>
                        <small>{item.points != null ? formatPoints(item.points) : `باقة ${index + 1}`}</small>
                        <small className="app-package-price">{money(item.price)}</small>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="app-directory-action" onClick={() => {setSelectedApp(app.name);setSubcategory("");setQuery("");}}>
                    باقات التطبيق <ChevronLeft size={15}/>
                  </button>
                </article>
              ))}
              {appGroups.length === 0 && (catalogLoading
                ? renderCatalogSkeleton("جارٍ تحميل التطبيقات...")
                : <div className="legacy-empty"><Package size={32}/><p>لا توجد تطبيقات منشورة حالياً.</p></div>)}
            </div>
          ) : (
            <>
              {active === "التطبيقات" && selectedApp && (
                <button type="button" className="app-directory-back" onClick={() => {setSelectedApp("");setSubcategory("");setQuery("");}}>
                  <ChevronLeft size={17}/> العودة إلى كل التطبيقات
                </button>
              )}
              {active !== "التطبيقات" && (
                <div className="subcategory-row">
                  <button className={!subcategory ? "selected" : ""} onClick={() => setSubcategory("")}>كل المنتجات</button>
                  {subcategories.map((s) => (
                    <button key={s} className={subcategory === s ? "selected" : ""} onClick={() => setSubcategory(s)}>
                      <ProductArtwork variant="chip" name={s} category={active} subcategory={s} imageUrl={supplierCategoryOverrides.find(item => item.displayName === s)?.imageUrl}/>
                      {s}
                    </button>
                  ))}
                </div>
              )}
<div className="legacy-grid">
            {filtered.map((p) => renderProductCard(p))}
          </div>

          {filtered.length === 0 && (catalogLoading
            ? renderCatalogSkeleton("جارٍ تحميل المنتجات...")
            : (
            <div className="legacy-empty">
              <Package size={32} />
              <p>لا توجد منتجات في هذا القسم حالياً.</p>
            </div>
          ))}
            </> 
          )}
        </section></div></div>
      </main>

      <section className="store-section store-how" id="how-it-works" aria-label="كيف بيشتغل الشحن">
        <div className="store-section-head">
          <div>
            <span className="legacy-kicker">بثلاث خطوات</span>
            <h2>كيف بيشتغل الشحن؟</h2>
          </div>
        </div>
        <div className="store-steps">
          <article><span className="store-step-num">1</span><Wallet size={26}/><strong>عبّي رصيدك</strong><p>سجّل دخولك واطلب تعبئة رصيد حسابك بطرق الدفع المحلية المتاحة داخل حسابك.</p></article>
          <article><span className="store-step-num">2</span><Gamepad2 size={26}/><strong>اختر وحط الـ ID</strong><p>اختر اللعبة أو التطبيق والباقة، وأدخل معرّف حسابك بدقة قبل تأكيد الطلب.</p></article>
          <article><span className="store-step-num">3</span><BadgeCheck size={26}/><strong>استلم وتابع طلبك</strong><p>يُخصم المبلغ من رصيدك، وتقدر تتابع حالة طلبك من قسم تتبّع الطلبات.</p></article>
        </div>
      </section>

      <section className="store-section store-faq" id="faq" aria-label="أسئلة شائعة">
        <div className="store-section-head">
          <div>
            <span className="legacy-kicker">قبل ما تشحن</span>
            <h2>أسئلة شائعة</h2>
          </div>
        </div>
        <div className="store-faq-list">
          <details>
            <summary>كيف بعبّي رصيد حسابي؟</summary>
            <p>سجّل دخولك ثم افتح حسابك واطلب تعبئة الرصيد. بتظهر لك طريقة الدفع المحلية المتاحة وتعليماتها داخل الحساب، وبعد إرسال الطلب يتم اعتماده وإضافة الرصيد.</p>
          </details>
          <details>
            <summary>شو بحتاج حتى أشحن لعبة أو تطبيق؟</summary>
            <p>بتحتاج حسابًا بالمتجر ورصيدًا كافيًا ومعرّف الحساب (الـ ID) الصحيح للعبة أو التطبيق. تأكد من الـ ID قبل التأكيد، لأن الشحن بيروح للمعرّف اللي بتدخله.</p>
          </details>
          <details>
            <summary>كيف بتابع حالة طلبي؟</summary>
            <p>من قسم «تتبّع الطلبات» بعد تسجيل الدخول بتقدر تشوف طلباتك وحالة كل طلب. وإذا احتجت مساعدة، تواصل معنا عبر زر الدعم أو واتساب.</p>
          </details>
          <details>
            <summary>غلطت بالـ ID أو صار معي مشكلة بالطلب، شو أعمل؟</summary>
            <p>تواصل مع الدعم بأسرع وقت واذكر رقم الطلب والمعرّف اللي أدخلته، ومنراجع الحالة معك. لا تعيد إرسال الطلب نفسه قبل ما تتواصل معنا حتى ما يتكرر الخصم.</p>
          </details>
        </div>
      </section>

      <nav className="pearl-bottom-nav" aria-label="التنقل السفلي">
        <button className="active" type="button" onClick={() => window.scrollTo({top:0,behavior:"smooth"})}><HomeIcon size={22}/><span>الرئيسية</span></button>
        <button type="button" onClick={() => document.getElementById("category-links")?.scrollIntoView({behavior:"smooth"})}><Package size={22}/><span>الأقسام</span></button>
        <button type="button" onClick={() => customerQuery.data ? setTrackingOpen(true) : setAuthOpen(true)}><ClipboardList size={22}/><span>تتبّع الطلبات</span></button>
        <button type="button" onClick={() => customerQuery.data ? setRewardsOpen(true) : setAuthOpen(true)}><Gift size={22}/><span>مكافآت</span></button>
        <button type="button" onClick={() => setAuthOpen(true)} title="تسجيل الدخول / إنشاء حساب"><UserRound size={22}/><span>{customerQuery.data ? "حسابي" : "تسجيل الدخول"}</span></button>
      </nav>

      {rewardsOpen && rewardsQuery.data && (
        <div className="rewards-page-backdrop" role="dialog" aria-modal="true" aria-label="قسم المكافآت">
          <section className="rewards-page">
            <button type="button" className="rewards-page-close" onClick={() => setRewardsOpen(false)} aria-label="إغلاق المكافآت"><X size={20}/></button>
            <header className="rewards-page-header"><span className="legacy-kicker">رصيد • مكافآتك</span><h2>قسم المكافآت</h2><p>كل شحنة مؤكدة بقيمة 5$ تمنحك لفة واحدة في عجلة الحظ.</p></header>
            <div className="rewards-page-grid">
              <article className="rewards-wheel-box">
                <div className="rewards-box-heading"><div><span>عجلة الحظ</span><strong>5$ = لفة واحدة</strong></div><b>{rewardsQuery.data.spins.filter((spin) => spin.status === "available").length} لفات متاحة</b></div>
                <div className="rewards-wheel-stage">
                  <span className="rewards-wheel-pointer" aria-hidden="true" />
                  <div className={`rewards-wheel ${wheelSpinning ? "is-spinning" : ""}`} style={{ transform: `rotate(${wheelRotation}deg)` }}>
                    <span className="wheel-label wheel-label-one">2%</span><span className="wheel-label wheel-label-two">4%</span><span className="wheel-label wheel-label-three">2%</span><span className="wheel-label wheel-label-four">6%</span><span className="wheel-label wheel-label-five">2%</span><span className="wheel-label wheel-label-six">4%</span><span className="wheel-label wheel-label-seven">2%</span><span className="wheel-label wheel-label-eight">4%</span>
                    <div className="rewards-wheel-center"><Gift size={22}/><small>لفّ</small></div>
                  </div>
                </div>
                <p className="rewards-wheel-caption">تدور العجلة بعد الشحن المؤكد، والخصم يستخدم مرة واحدة على القسم الذي يظهر لك.</p>
                {wheelResult && <div className="wheel-result">آخر نتيجة: خصم {wheelResult.discountPercent}% على {wheelResult.discountCategory}</div>}
                {rewardsQuery.data.spins.some((spin) => spin.status === "available") ? <button type="button" className="rewards-wheel-button rewards-spin-action" disabled={spinWheel.isPending || wheelSpinning} onClick={() => { const spin = rewardsQuery.data?.spins.find((item) => item.status === "available"); if (spin) { setWheelResult(null); setWheelSpinning(true); setWheelRotation((current) => current + 1800 + Math.floor(Math.random() * 360)); spinWheel.mutate({ spinId: spin.id }); } }}>{spinWheel.isPending || wheelSpinning ? "العجلة تدور..." : "أدر العجلة"}</button> : <span className="wheel-empty-state">اشحن 5$ إضافية لتحصل على لفة جديدة</span>}
              </article>
              <article className="rewards-referral-box"><div className="rewards-box-heading"><div><span>برنامج الإحالة</span><strong>شارك واربح</strong></div><b>{rewardsQuery.data.referrals.length} إحالات مؤهلة</b></div><p>أرسل رابطك لصديق. تُحتسب الإحالة بعد أول شحن مؤكد بقيمة 10$ أو أكثر.</p><div className="referral-large-code">{rewardsQuery.data.referralCode}</div><button type="button" onClick={async () => { await navigator.clipboard?.writeText(`${window.location.origin}/?ref=${rewardsQuery.data?.referralCode}`); setToast("تم نسخ رابط الإحالة"); setTimeout(() => setToast(""), 2800); }}>نسخ رابط الإحالة</button></article>
            </div>
            <section className="rewards-levels-box"><div className="rewards-box-heading"><div><span>مستويات رصيد</span><strong>تقدمك ومزاياك</strong></div><b>مستواك: {rewardsQuery.data.level}</b></div><div className="rewards-level-list">{[
              ["برونزي", "bronze.svg", "البداية"], ["فضي", "silver.svg", "10$ شحن"], ["ذهبي", "gold.svg", "25$ شحن"], ["بلاتيني", "platinum.svg", "50$ شحن"], ["ماسي", "diamond.svg", "100$ شحن"],
            ].map(([name, image, note]) => <div key={name} className={`rewards-level-card ${rewardsQuery.data?.level === name ? "current" : ""}`}><img src={`/rewards/${image}`} alt={`المستوى ${name}`}/><strong>{name}</strong><small>{note}</small>{rewardsQuery.data?.level === name && <em>مستواك</em>}</div>)}</div></section>
          </section>
        </div>
      )}

      {selected && (
        <div className="legacy-modal-backdrop">
          <div className="legacy-modal">
            <button
              className="legacy-modal-close"
              onClick={() => setSelected(null)}
              aria-label="إغلاق"
            >
              <X size={20} />
            </button>

            <h2>تأكيد طلب الشحن</h2>
            <strong>{selected.name}</strong>
            <p>{selected.description}</p>

            {selected.delivery !== "code" && (
              <label>
                معرّف اللاعب أو الحساب
                <input
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="أدخل ID الحساب"
                />
              </label>
            )}

            {selected.category === "التطبيقات" ? (
              <label>
                عدد النقاط
                <div className="points-stepper">
                  <button
                    type="button"
                    className="points-step-btn"
                    aria-label="إنقاص النقاط"
                    onClick={() =>
                      setQuantity(
                        String(
                          Math.max(
                            1,
                            selectedPoints - appPointsStep(selectedPoints)
                          )
                        )
                      )
                    }
                    disabled={selectedPoints <= 1}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(e.target.value.replace(/[^\d]/g, ""))
                    }
                    onBlur={() => setQuantity(String(selectedPoints))}
                    aria-label="عدد النقاط"
                  />
                  <button
                    type="button"
                    className="points-step-btn"
                    aria-label="زيادة النقاط"
                    onClick={() =>
                      setQuantity(
                        String(
                          selectedPoints + appPointsStep(selectedPoints)
                        )
                      )
                    }
                  >
                    +
                  </button>
                </div>
                <small className="points-hint">
                  سعر النقطة: {formatPointPrice(appPointPriceCents(selectedPricing!))} — يمكنك إدخال أي عدد نقاط
                </small>
              </label>
            ) : (
              hasQuantity(selected) && (
                <label>
                  الكمية المتاحة لدى Fast4Top
                  {Array.isArray(selected.quantityValues) && selected.quantityValues.length ? (
                    <select
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    >
                      {selected.quantityValues.map((value) => (
                        <option key={value} value={value}>{value.toLocaleString("en-US")}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min={selected.quantity?.min || 1}
                      max={selected.quantity?.max || undefined}
                      step="1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder="أدخل كمية ضمن حدود المورد"
                    />
                  )}
                </label>
              )
            )}

            <div className="legacy-modal-total">
              المجموع: <strong>{money(computedTotal)}</strong>
            </div>

            <button
              className="legacy-primary"
              onClick={submitTopup}
              disabled={directTopup.isPending}
            >
              {directTopup.isPending ? "جارٍ إرسال الطلب..." : "تأكيد الشحن"}
            </button>
          </div>
        </div>
      )}

      {trackingOpen && <Suspense fallback={null}><CustomerOrderTracking onClose={() => setTrackingOpen(false)} /></Suspense>}

      {authOpen && (
        <Suspense fallback={null}>
          <CustomerAuth
            onClose={() => setAuthOpen(false)}
            onSuccess={async () => {
              setAuthOpen(false);
              await customerQuery.refetch();
            }}
          />
        </Suspense>
      )}

      {toast && <div className="legacy-toast">{toast}</div>}

      <div className="raseed-assistant-root" dir="rtl">
        {assistantOpen && (
          <section className="raseed-assistant-panel" aria-label="الدعم والمساعدة">
            <header className="raseed-assistant-head">
              <span className="raseed-assistant-avatar"><Bot size={21} /></span>
              <div><strong>الدعم والمساعدة</strong><small>مساعدة سريعة • الدعم البشري متاح</small></div>
              <button type="button" aria-label="إغلاق المحادثة" onClick={() => setAssistantOpen(false)}><X size={19} /></button>
            </header>
            <div className="raseed-assistant-messages" aria-live="polite">
              {assistantMessages.map((item, index) => (
                <div key={index} className={item.role === "customer" ? "raseed-chat-message customer" : "raseed-chat-message assistant"}>
                  {item.text.split("\n").map((line, lineIndex) => <span key={lineIndex}>{line}</span>)}
                </div>
              ))}
            </div>
            <div className="raseed-assistant-quick">
              <button type="button" onClick={() => sendAssistantMessage("أريد شحن ألعاب")}>شحن ألعاب</button>
              <button type="button" onClick={() => sendAssistantMessage("أريد شحن تطبيقات")}>شحن تطبيقات</button>
              <button type="button" onClick={() => sendAssistantMessage("كيف أتابع طلبي؟")}>متابعة طلب</button>
            </div>
            <form className="raseed-assistant-compose" onSubmit={(event) => { event.preventDefault(); sendAssistantMessage(assistantDraft); }}>
              <input value={assistantDraft} onChange={(event) => setAssistantDraft(event.target.value)} placeholder="اكتب سؤالك هنا..." aria-label="اكتب سؤالك" />
              <button type="submit" aria-label="إرسال السؤال" disabled={!assistantDraft.trim()}><Send size={18} /></button>
            </form>
            <a className="raseed-assistant-human" href={"https://wa.me/994408440648?text=" + encodeURIComponent("مرحباً، أحتاج مساعدة من فريق رصيد")} target="_blank" rel="noreferrer">تواصل مع الدعم البشري عبر واتساب</a>
            <small className="raseed-assistant-note">الإجابات آلية وتعتمد على المنتجات المنشورة؛ لا تنفّذ دفعاً أو طلب شحن نيابةً عنك.</small>
          </section>
        )}
        <button className="raseed-assistant-launcher" type="button" onClick={() => setAssistantOpen((open) => !open)} aria-label="افتح الدعم والمساعدة">
          {assistantOpen ? <X size={23} /> : <><MessageCircle size={22} /><span>الدعم والمساعدة</span></>}
        </button>
      </div>
      <style>{`
.app-directory{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:18px 0 26px}
        .app-directory-card{min-width:0;display:grid;gap:12px;padding:14px;border:1px solid #2b4776;border-radius:20px;background:linear-gradient(145deg,#172951,#101b38);color:#f7f1ff;text-align:right;box-shadow:0 10px 28px #0003;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
        .app-directory-card:hover{transform:translateY(-3px);border-color:#26c9e5;box-shadow:0 16px 34px #0005}
        .app-directory-main{min-width:0;display:grid;grid-template-columns:68px minmax(0,1fr) 20px;align-items:center;gap:12px;padding:0;border:0;background:transparent;color:inherit;text-align:right;cursor:pointer}
        .app-directory-art{position:relative;height:68px;overflow:hidden;border-radius:16px;background:linear-gradient(145deg,#202e5c,#10172f);display:grid;place-items:center;border:1px solid #38558a}
        .app-directory-art>*{width:100%;height:100%}
        .app-directory-art .pa-media,.app-package-art .pa-media{position:absolute;inset:0;width:100%;height:100%;z-index:3;object-fit:contain;padding:5px;background:transparent}
        .app-directory-art .pa-ready .pa-fallback,.app-package-art .pa-ready .pa-fallback{opacity:0}
        .app-directory-heading{min-width:0;display:grid;gap:4px}
        .app-directory-card strong{font-size:17px;font-weight:850;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .app-directory-heading span{font-size:11px;color:#a9c0e1}
        .app-package-strip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}
        .app-package-mini{min-width:0;display:grid;gap:5px;padding:5px 4px;border:1px solid #31558a;border-radius:11px;background:#102040;color:#d9ebff;cursor:pointer;transition:background .16s ease,border-color .16s ease,transform .16s ease}
        .app-package-mini:hover{transform:translateY(-2px);background:#1c3565;border-color:#35d1e9}
        .app-package-art{position:relative;height:40px;display:grid;place-items:center;overflow:hidden;border-radius:7px;background:#162952}
        .app-package-art>*{width:100%;height:100%}
        .app-package-mini small{font-size:9px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a9c9ed}
        .app-directory-action{justify-self:stretch;display:flex;align-items:center;justify-content:center;gap:5px;padding:9px 12px;border:0;border-radius:11px;background:linear-gradient(90deg,#a43cf1,#18c7df);color:#fff;font-weight:800;font-size:12px;cursor:pointer}
        .app-directory-back{display:flex;align-items:center;gap:7px;margin:14px 0;padding:10px 15px;border:1px solid #51406b;border-radius:999px;background:#1b1730;color:#f4d77d;font-weight:700;cursor:pointer}
        .app-section-count{display:block;margin-top:6px;color:#b9a9d2;font-size:12px}
        /* Pearl: لا بنفسجي ولا رمادي في بطاقات التطبيقات. */
        .theme-light .app-directory-card{border-color:#dbe6f3;background:#fff;color:#172b4d;box-shadow:0 10px 28px rgba(34,72,122,.10)}
        .theme-light .app-directory-card:hover{border-color:#19aeca;box-shadow:0 16px 34px rgba(34,72,122,.16)}
        .theme-light .app-directory-art{background:linear-gradient(145deg,#f5f9fd,#eaf2fa);border-color:#d5e2ef}
        .theme-light .app-directory-heading span{color:#6b7f99}
        .theme-light .app-package-mini{border-color:#d9e5f1;background:#f8fbfe;color:#203958}
        .theme-light .app-package-mini:hover{background:#eef8fc;border-color:#28b7cc}
        .theme-light .app-package-art{background:#eef4fa}
        .theme-light .app-package-mini small{color:#6b7f99}
        .theme-light .app-directory-action{background:linear-gradient(90deg,#164b7a,#1baabd);color:#fff}
        .theme-light .app-directory-back{border-color:#c9dbea;background:#fff;color:#22527a}
        .theme-light .app-section-count{color:#6b7f99}
        @media(max-width:850px){.app-directory{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:650px){.app-directory{gap:10px;margin:12px 0 20px}.app-directory-card{padding:10px;border-radius:15px;gap:9px}.app-directory-main{grid-template-columns:54px minmax(0,1fr) 18px;gap:9px}.app-directory-art{height:54px;border-radius:12px}.app-directory-card strong{font-size:14px}.app-package-strip{gap:4px}.app-package-mini{padding:4px 2px}.app-package-art{height:34px}.app-package-mini small{font-size:8px}}
                .raseed-assistant-root{position:fixed;right:16px;bottom:92px;left:auto;top:auto;z-index:90;font-family:Tahoma,"Segoe UI",Arial,sans-serif}
        .raseed-assistant-launcher{display:flex;align-items:center;gap:9px;padding:13px 17px;border-radius:999px;background:#19b8d2;color:#07152d;font-weight:800;box-shadow:0 8px 28px #0005}
        .raseed-assistant-panel{position:absolute;right:0;left:auto;bottom:66px;top:auto;width:min(365px,calc(100vw - 28px));height:min(540px,calc(100dvh - 180px));display:flex;flex-direction:column;overflow:hidden;border:1px solid #36517b;border-radius:19px;background:#091536;color:#eef5ff;box-shadow:0 18px 55px #0009}
        .raseed-assistant-head{display:flex;align-items:center;gap:10px;padding:13px;background:#112653;border-bottom:1px solid #29416e}
        .raseed-assistant-avatar{width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#19b8d2;color:#07152d}
        .raseed-assistant-head div{display:grid;gap:4px;flex:1}.raseed-assistant-head strong{font-size:13px}.raseed-assistant-head small{font-size:10px;color:#a9bddc}
        .raseed-assistant-head>button{background:transparent;color:#dce9ff;padding:6px}
        .raseed-assistant-messages{flex:1;overflow:auto;padding:13px;display:flex;flex-direction:column;gap:9px}
        .raseed-chat-message{max-width:90%;padding:10px 12px;border-radius:13px;font-size:11px;line-height:1.8;white-space:pre-wrap;display:grid;gap:2px}
        .raseed-chat-message.assistant{align-self:flex-start;background:#142b57;color:#e7f2ff;border-bottom-right-radius:4px}
        .raseed-chat-message.customer{align-self:flex-end;background:#087f9d;color:#fff;border-bottom-left-radius:4px}
        .raseed-assistant-quick{display:flex;gap:6px;overflow-x:auto;padding:0 11px 10px}
        .raseed-assistant-quick button{white-space:nowrap;border:1px solid #34517f;background:#10234a;color:#cde9ff;border-radius:999px;padding:7px 10px;font-size:10px}
        .raseed-assistant-compose{display:flex;gap:7px;padding:10px;border-top:1px solid #263c65}
        .raseed-assistant-compose input{min-width:0;flex:1;border:1px solid #344b75;border-radius:11px;background:#101f42;color:#fff;padding:11px;font-size:12px;outline:none}
        .raseed-assistant-compose button{width:42px;border-radius:11px;background:#19b8d2;color:#07152d;display:grid;place-items:center}.raseed-assistant-compose button:disabled{opacity:.45}
        .raseed-assistant-human{display:block;text-align:center;color:#75e4f2;text-decoration:none;font-size:10px;padding:8px}
        .raseed-assistant-note{display:block;text-align:center;color:#8297ba;font-size:9px;padding:0 10px 10px}
        @media(max-width:480px){.raseed-assistant-root{right:12px;bottom:88px;left:auto;top:auto}.raseed-assistant-panel{right:0;left:auto;bottom:58px;top:auto;width:min(365px,calc(100vw - 24px));height:min(520px,calc(100dvh - 170px))}.raseed-assistant-launcher{width:50px;height:50px;padding:0;justify-content:center;border-radius:50%;background:linear-gradient(135deg,#d83cff,#7516eb);color:#fff;box-shadow:0 8px 25px #8c24ff77}.raseed-assistant-launcher span{display:none}}
      `}</style>

      <footer className="legacy-footer store-footer">
        <div className="store-footer-brand">
          <strong>رصيد</strong>
          <span>متجرك الرقمي لشحن الألعاب والتطبيقات والبطاقات.</span>
        </div>
        <nav className="store-footer-links" aria-label="روابط المتجر">
          <button type="button" onClick={() => document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"})}>المنتجات</button>
          <button type="button" onClick={() => document.getElementById("how-it-works")?.scrollIntoView({behavior:"smooth"})}>كيف بيشتغل الشحن؟</button>
          <button type="button" onClick={() => document.getElementById("faq")?.scrollIntoView({behavior:"smooth"})}>أسئلة شائعة</button>
          <a href="https://wa.me/994408440648" target="_blank" rel="noreferrer">الدعم عبر واتساب</a>
        </nav>
        <small>تواصل: <a href="tel:+994408440648">+994408440648</a> · © {new Date().getFullYear()} رصيد</small>
      </footer>
    </div>
  );
}
