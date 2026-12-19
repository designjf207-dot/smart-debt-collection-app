"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import {
  BellRing,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  Cloud,
  FileText,
  LayoutDashboard,
  Menu,
  Plus,
  Settings2,
  Sparkles,
  Users,
  WalletCards,
  X,
  XCircle,
} from "lucide-react";
import Hero from "@/components/hero";
import { CustomerModal, ImportModal, InvoiceModal, PaymentModal, ReminderModal } from "@/components/modals";
import { CustomersView, InvoicesView, OverviewView } from "@/components/views-primary";
import { IntelligenceView, PaymentsView, ReportsView, SettingsView } from "@/components/views-secondary";
import { buildForecast, cashSummary } from "@/lib/analytics";
import { money, shortDate } from "@/lib/format";
import type { MatchResult, Workspace, WorkspaceResponse } from "@/lib/types";
import { usePersistentState, type ViewActions, type ViewKey } from "@/components/view-shared";

const navigation: Array<{ key: ViewKey; label: string; caption: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "نظرة اليوم", caption: "الأولويات والسيولة", icon: LayoutDashboard },
  { key: "invoices", label: "الفواتير", caption: "الذمم والمستحقات", icon: FileText },
  { key: "payments", label: "المدفوعات", caption: "التسجيل والمطابقة", icon: WalletCards },
  { key: "customers", label: "العملاء", caption: "أنماط السداد", icon: Users },
  { key: "intelligence", label: "ذكاء التحصيل", caption: "التذكير والتوقع", icon: Sparkles },
  { key: "reports", label: "التقارير", caption: "التدفق وأعمار الدين", icon: ChartNoAxesCombined },
  { key: "settings", label: "الإعدادات", caption: "الافتراضات والقنوات", icon: Settings2 },
];

export default function ReceivablesApp({ initialData }: { initialData: Workspace }) {
  const [data, setData] = useState(initialData);
  const [activeView, setActiveView] = usePersistentState<ViewKey>("wafeer-active-view", "overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [activePlan, setActivePlan] = useState<Parameters<ViewActions["onReminder"]>[0] | null>(null);
  const [lastMatch, setLastMatch] = useState<MatchResult | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; error?: boolean } | null>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const toastCounter = useRef(0);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 25, mass: 0.2 });

  useEffect(() => setData(initialData), [initialData]);
  useEffect(() => {
    if (!navigation.some((item) => item.key === activeView)) setActiveView("overview");
  }, [activeView, setActiveView]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const notify = useCallback((message: string, error = false) => {
    toastCounter.current += 1;
    setToast({ id: toastCounter.current, message, error });
  }, []);

  const perform = useCallback(async (payload: Record<string, unknown>): Promise<WorkspaceResponse> => {
    setSyncing(true);
    try {
      const response = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as WorkspaceResponse & { error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || "تعذر الاتصال بمساحة العمل");
      setData(result.workspace);
      if (payload.action === "createInvoice") notify("أُنشئت الفاتورة وأُضيفت إلى الذمم والتوقع النقدي");
      if (payload.action === "createCustomer") notify("حُفظ العميل وبدأ ملف سلوك السداد الخاص به");
      return result;
    } catch (error) {
      notify(error instanceof Error ? error.message : "حدث خطأ غير متوقع", true);
      throw error;
    } finally {
      setSyncing(false);
    }
  }, [notify]);

  function scrollToWorkspace(view?: ViewKey) {
    if (view) setActiveView(view);
    window.setTimeout(() => workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function navigate(view: ViewKey) {
    setActiveView(view);
    setMobileNav(false);
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function matchPayment(paymentId: number) {
    const response = await perform({ action: "matchPayment", paymentId });
    if (response.results) setLastMatch(response.results as MatchResult);
    notify("اكتمل فحص الدفعة وتحدّثت التوزيعات");
  }

  const summary = cashSummary(data);
  const fourWeekBalance = buildForecast(data)[3]?.closing ?? data.settings.cashBalance;
  const shared: ViewActions = {
    data,
    onNewInvoice: () => setInvoiceOpen(true),
    onNewCustomer: () => setCustomerOpen(true),
    onNewPayment: () => setPaymentOpen(true),
    onImport: () => setImportOpen(true),
    onReminder: setActivePlan,
    onMatch: matchPayment,
    onSubmit: perform,
    onNotify: notify,
    onNavigate: navigate,
    lastMatch,
  };

  return (
    <main>
      <motion.div className="page-progress" style={{ scaleX: progress }} />
      <Hero data={data} onOpen={() => scrollToWorkspace("overview")} onForecast={() => scrollToWorkspace("intelligence")} />
      <section className="workspace" ref={workspaceRef} aria-label="مساحة عمل وافر">
        <div className="workspace-topbar">
          <button className="brand" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="العودة إلى الأعلى"><span className="brand-mark"><span /><span /><span /></span><span>وافر<span className="brand-dot">.</span></span></button>
          <div className="workspace-title"><span>مساحة العمل /</span><b>{navigation.find((item) => item.key === activeView)?.label}</b></div>
          <div className="topbar-actions"><span className={`save-state ${syncing ? "syncing" : ""}`}><Cloud size={15} />{syncing ? "جارٍ الحفظ…" : "محفوظ في قاعدة البيانات"}</span><button className="button button-primary button-small topbar-new" onClick={() => setInvoiceOpen(true)}><Plus size={16} /> فاتورة</button><button className="icon-button mobile-menu-button" onClick={() => setMobileNav(!mobileNav)} aria-label="فتح التنقل">{mobileNav ? <X size={20} /> : <Menu size={20} />}</button></div>
        </div>
        <div className="workspace-frame">
          <aside className={`workspace-sidebar ${mobileNav ? "mobile-open" : ""}`}>
            <div className="sidebar-business"><span>{data.settings.businessName.slice(0, 1)}</span><div><b>{data.settings.businessName}</b><small>الريال السعودي · ذمم مدينة</small></div><ChevronLeft size={15} /></div>
            <nav aria-label="أقسام التطبيق">{navigation.map((item) => { const Icon = item.icon; return <button key={item.key} className={activeView === item.key ? "active" : ""} onClick={() => navigate(item.key)}><i><Icon size={19} /></i><span><b>{item.label}</b><small>{item.caption}</small></span>{item.key === "intelligence" && <em>ذكي</em>}</button>; })}</nav>
            <div className="sidebar-cash"><span>الرصيد المتوقع بعد 4 أسابيع</span><b>{money(fourWeekBalance, true)}</b><div><i style={{ width: `${Math.min(100, (summary.allocated / Math.max(1, summary.allocated + summary.outstanding)) * 100)}%` }} /></div><small>{money(summary.outstanding, true)} ما زال قيد التحصيل</small></div>
            <div className="sidebar-footer"><span className="avatar">م</span><div><b>مدير الحسابات</b><small>صلاحية كاملة</small></div><CheckCircle2 size={16} /></div>
          </aside>
          <div className="workspace-content">
            <div className="content-context"><span>{shortDate(new Date())}</span><span>آخر مزامنة {new Intl.DateTimeFormat("ar-SA", { hour: "2-digit", minute: "2-digit" }).format(new Date(data.generatedAt))}</span></div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={activeView} initial={{ opacity: 0, y: 18, clipPath: "inset(0 0 4% 0)" }} animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
                {activeView === "overview" && <OverviewView {...shared} />}
                {activeView === "invoices" && <InvoicesView {...shared} />}
                {activeView === "payments" && <PaymentsView {...shared} />}
                {activeView === "customers" && <CustomersView {...shared} />}
                {activeView === "intelligence" && <IntelligenceView {...shared} />}
                {activeView === "reports" && <ReportsView {...shared} />}
                {activeView === "settings" && <SettingsView {...shared} />}
              </motion.div>
            </AnimatePresence>
            <footer className="workspace-footer"><div className="brand footer-brand"><span className="brand-mark"><span /><span /><span /></span><span>وافر<span className="brand-dot">.</span></span></div><p>كل ريال له فاتورة، وكل دفعة لها أثر، وكل تذكير له سبب.</p><span>بياناتك محفوظة · تصديرك متاح · قرارك لك</span></footer>
          </div>
        </div>
      </section>

      <CustomerModal open={customerOpen} onClose={() => setCustomerOpen(false)} onSubmit={perform} />
      <InvoiceModal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} onSubmit={perform} data={data} />
      <PaymentModal open={paymentOpen} onClose={() => setPaymentOpen(false)} onSubmit={perform} data={data} onMatched={(result) => { setLastMatch(result); notify(`سُجلت الدفعة: ${result.strategy}`); }} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onSubmit={perform} />
      <ReminderModal plan={activePlan} onClose={() => setActivePlan(null)} onSubmit={perform} onNotice={notify} />
      <AnimatePresence>{toast && <motion.div key={toast.id} className={`toast ${toast.error ? "toast-error" : ""}`} role="status" initial={{ opacity: 0, y: 25, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}><span>{toast.error ? <XCircle size={20} /> : <CheckCircle2 size={20} />}</span><p>{toast.message}</p><button onClick={() => setToast(null)} aria-label="إغلاق"><X size={16} /></button></motion.div>}</AnimatePresence>
    </main>
  );
}
