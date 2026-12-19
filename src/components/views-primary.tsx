"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Banknote,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  Clock3,
  Download,
  FilePlus2,
  FileText,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  agingBuckets,
  buildCustomerInsights,
  buildForecast,
  buildInvoiceViews,
  buildReminderPlans,
  cashSummary,
  paymentAllocated,
  remindersForInvoice,
  type CustomerInsight,
  type InvoiceView,
} from "@/lib/analytics";
import { csvCell, downloadFile, money, numberFormat, shortDate } from "@/lib/format";
import type { Workspace } from "@/lib/types";
import { AgingChart, Sparkline } from "@/components/charts";
import { EmptyState, MetricCard, PanelHeader, Reveal, StatusBadge, ViewHeader, printDocument, statusLabels, usePersistentState, type ViewActions } from "@/components/view-shared";

export function OverviewView(actions: ViewActions) {
  const { data, onNavigate, onNewInvoice, onNewPayment, onReminder } = actions;
  const invoices = buildInvoiceViews(data);
  const summary = cashSummary(data);
  const forecast = buildForecast(data);
  const insights = buildCustomerInsights(data, invoices);
  const plans = buildReminderPlans(data);
  const aging = agingBuckets(invoices);
  const now = new Date();
  const thisMonth = data.payments.filter((payment) => {
    const date = new Date(payment.paidAt);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).reduce((sum, payment) => sum + payment.amount, 0);
  const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonth = data.payments.filter((payment) => {
    const date = new Date(payment.paidAt);
    return date.getMonth() === previousDate.getMonth() && date.getFullYear() === previousDate.getFullYear();
  }).reduce((sum, payment) => sum + payment.amount, 0);
  const change = previousMonth ? Math.round(((thisMonth - previousMonth) / previousMonth) * 100) : 0;
  const collectionRate = Math.round((summary.allocated / Math.max(1, summary.allocated + summary.outstanding)) * 100);
  const avgDelay = insights.length ? insights.reduce((sum, item) => sum + Math.max(0, item.avgDelayDays), 0) / insights.length : 0;
  const firstDeficit = forecast.find((week) => week.deficit > 0);
  const recent = [
    ...data.payments.slice(0, 4).map((payment) => ({ id: `p-${payment.id}`, date: payment.paidAt, type: "payment", title: `دفعة ${money(payment.amount)}`, detail: `${data.customers.find((customer) => customer.id === payment.customerId)?.name ?? "عميل يحتاج تعريفاً"} · ${payment.reference}` })),
    ...data.reminders.filter((reminder) => reminder.sentAt).slice(0, 4).map((reminder) => ({ id: `r-${reminder.id}`, date: reminder.sentAt!, type: "reminder", title: reminder.responseAt ? "استجابة على تذكير" : "محاولة تذكير مسجلة", detail: `${data.customers.find((customer) => customer.id === reminder.customerId)?.name ?? "عميل"} · ${reminder.channel === "whatsapp" ? "واتساب" : "بريد"}` })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  return (
    <div className="view-stack">
      <ViewHeader eyebrow="مركز القرار المالي" title="ما الذي يحتاج تدخلك اليوم؟" description={`لديك ${numberFormat.format(plans.filter((plan) => plan.ready).length)} تذكيرات جاهزة، و${numberFormat.format(invoices.filter((invoice) => invoice.status === "overdue").length)} فواتير متأخرة. الأولوية محسوبة من المبلغ والتأخر وسلوك العميل.`} actions={<><button className="button button-secondary" onClick={onNewPayment}><Banknote size={17} /> تسجيل دفعة</button><button className="button button-primary" onClick={onNewInvoice}><FilePlus2 size={17} /> فاتورة جديدة</button></>} />
      <Reveal className="metrics-grid">
        <MetricCard label="إجمالي المستحقات" value={money(summary.outstanding)} note={`${numberFormat.format(invoices.filter((invoice) => invoice.outstanding > 0).length)} فاتورة مفتوحة أو جزئية`} icon={<Wallet size={20} />}><Sparkline values={forecast.slice(0, 7).map((point) => point.inflow)} /></MetricCard>
        <MetricCard label="مبالغ متأخرة" value={money(summary.overdue)} note={`${Math.round((summary.overdue / Math.max(1, summary.outstanding)) * 100)}٪ من محفظة الذمم`} icon={<CalendarClock size={20} />} tone="orange" />
        <MetricCard label="محصل هذا الشهر" value={money(thisMonth)} note={previousMonth ? `${change >= 0 ? "+" : ""}${numberFormat.format(change)}٪ عن الشهر السابق` : "أول شهر به مدفوعات مسجلة"} icon={<CircleDollarSign size={20} />} tone="green"><Sparkline values={[previousMonth, thisMonth]} /></MetricCard>
        <MetricCard label="نسبة إغلاق الذمم" value={`${numberFormat.format(collectionRate)}٪`} note={`متوسط التأخر المرجح ${numberFormat.format(Math.round(avgDelay))} أيام`} icon={<TrendingUp size={20} />}><div className="metric-progress"><i style={{ width: `${collectionRate}%` }} /></div></MetricCard>
      </Reveal>

      <div className="overview-grid">
        <Reveal className="panel priority-panel">
          <PanelHeader title="قائمة التحصيل الذكية" subtitle="مرتبة حسب الأثر النقدي واحتمال الاستجابة" action={<button className="text-button" onClick={() => onNavigate("intelligence")}>كل التوصيات <ArrowLeft size={15} /></button>} />
          <div className="priority-list">
            {plans.slice(0, 5).map((plan, index) => <div className="priority-row" key={plan.invoice.id}><span className={`priority-index ${index < 2 ? "hot" : ""}`}>{numberFormat.format(index + 1)}</span><div className="priority-client"><b>{plan.invoice.customerName}</b><span>{plan.invoice.number} · {plan.invoice.title}</span></div><div className="priority-amount"><b>{money(plan.invoice.outstanding)}</b><span>{plan.invoice.daysOverdue ? `تأخر ${plan.invoice.daysOverdue} يوماً` : `يستحق ${shortDate(plan.invoice.dueDate)}`}</span></div><div className="priority-channel">{plan.channel === "whatsapp" ? <MessageCircle size={15} /> : <Mail size={15} />}<span>{plan.ready ? `اليوم ${plan.scheduledFor.getHours()}:00` : shortDate(plan.scheduledFor)}</span></div><button className="button button-small button-secondary" onClick={() => onReminder(plan)}>مراجعة التذكير <ChevronLeft size={14} /></button></div>)}
            {!plans.length && <EmptyState title="لا توجد متابعات مستحقة" description="كل الفواتير بعيدة عن موعد التذكير أو تم سدادها." />}
          </div>
        </Reveal>
        <Reveal className="panel health-panel" delay={0.08}>
          <PanelHeader title="نبض السيولة" subtitle="توقع احتمالي لأقرب أربعة أسابيع" />
          <div className="health-balance"><span>الرصيد الحالي</span><strong>{money(data.settings.cashBalance)}</strong><small>الحد الآمن {money(data.settings.minimumCash)}</small></div>
          <div className="health-forecast"><div><span>تحصيل متوقع</span><b>+{money(forecast.slice(0, 4).reduce((sum, item) => sum + item.inflow, 0), true)}</b></div><div><span>مصروف متوقع</span><b>−{money(forecast.slice(0, 4).reduce((sum, item) => sum + item.outflow, 0), true)}</b></div></div>
          {firstDeficit ? <div className="health-warning"><CalendarClock size={18} /><div><b>احتمال ضغط في الأسبوع {firstDeficit.week}</b><span>فجوة عن الحد الآمن {money(firstDeficit.deficit)}</span></div></div> : <div className="health-safe"><CheckCircle2 size={18} /><div><b>لا عجز متوقع في 12 أسبوعاً</b><span>وفق الافتراضات الحالية وسلوك السداد</span></div></div>}
          <button className="button button-dark button-full" onClick={() => onNavigate("intelligence")}>اختبر سيناريو التحصيل <ArrowLeft size={16} /></button>
        </Reveal>
      </div>

      <div className="overview-grid lower-grid">
        <Reveal className="panel aging-panel"><PanelHeader title="أعمار الذمم" subtitle="أين تتراكم السيولة المحجوزة؟" action={<button className="text-button" onClick={() => onNavigate("reports")}>التقرير الكامل <ArrowLeft size={15} /></button>} /><AgingChart buckets={aging} /><div className="aging-insight"><Sparkles size={17} /><p><b>{money(aging.slice(2).reduce((sum, bucket) => sum + bucket.amount, 0))}</b> تجاوزت 30 يوماً. ابدأ بالمبالغ الكبيرة ذات الموثوقية المنخفضة قبل زيادة وتيرة التذكير للجميع.</p></div></Reveal>
        <Reveal className="panel activity-panel" delay={0.08}><PanelHeader title="آخر الحركة" subtitle="مدفوعات ومحاولات تواصل من السجل" /><div className="activity-list">{recent.map((item) => <div className="activity-item" key={item.id}><i className={item.type}>{item.type === "payment" ? <Banknote size={16} /> : <BellRing size={16} />}</i><div><b>{item.title}</b><span>{item.detail}</span></div><time>{shortDate(item.date)}</time></div>)}</div></Reveal>
      </div>
    </div>
  );
}

export function InvoicesView(actions: ViewActions) {
  const { data, onNewInvoice, onReminder } = actions;
  const invoices = buildInvoiceViews(data);
  const plans = buildReminderPlans(data);
  const [query, setQuery] = usePersistentState("wafeer-invoice-query", "");
  const [status, setStatus] = usePersistentState("wafeer-invoice-status", "all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const filtered = invoices.filter((invoice) => {
    const matchesQuery = `${invoice.number} ${invoice.customerName} ${invoice.title}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = status === "all" || (status === "unpaid" ? invoice.outstanding > 0 : invoice.status === status);
    return matchesQuery && matchesStatus;
  });
  const selected = invoices.find((invoice) => invoice.id === selectedId) ?? null;
  const counts = Object.fromEntries(["open", "partial", "overdue", "paid"].map((key) => [key, invoices.filter((invoice) => invoice.status === key).length]));

  function exportInvoices() {
    const rows = [["رقم الفاتورة", "العميل", "البيان", "الإجمالي", "المدفوع", "المتبقي", "الإصدار", "الاستحقاق", "الحالة"], ...filtered.map((invoice) => [invoice.number, invoice.customerName, invoice.title, invoice.amount, invoice.paid, invoice.outstanding, invoice.issueDate, invoice.dueDate, statusLabels[invoice.status]])];
    downloadFile(`wafeer-invoices-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    actions.onNotify(`تم تصدير ${filtered.length} فاتورة بصيغة CSV`);
  }

  return (
    <div className="view-stack">
      <ViewHeader eyebrow="دفتر الذمم" title="الفواتير والمستحقات" description="المتبقي محسوب من توزيعات الدفعات الفعلية؛ لا توجد حالة مدفوعة يدوية يمكن أن تتعارض مع النقد الوارد." actions={<><button className="button button-secondary" onClick={exportInvoices}><Download size={16} /> تصدير CSV</button><button className="button button-primary" onClick={onNewInvoice}><Plus size={17} /> فاتورة جديدة</button></>} />
      <Reveal className="ledger-summary"><div><span>قيمة النتائج</span><b>{money(filtered.reduce((sum, invoice) => sum + invoice.amount, 0))}</b></div><div><span>المتبقي</span><b>{money(filtered.reduce((sum, invoice) => sum + invoice.outstanding, 0))}</b></div><div><span>تم تحصيله</span><b>{money(filtered.reduce((sum, invoice) => sum + invoice.paid, 0))}</b></div><div><span>عدد الفواتير</span><b>{numberFormat.format(filtered.length)}</b></div></Reveal>
      <Reveal className="panel ledger-panel">
        <div className="ledger-toolbar"><div className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالرقم أو العميل أو البيان…" />{query && <button onClick={() => setQuery("")} aria-label="مسح البحث"><X size={15} /></button>}</div><div className="filter-tabs">{[["all", "الكل", invoices.length], ["unpaid", "غير مسددة", invoices.filter((item) => item.outstanding > 0).length], ["overdue", "متأخرة", counts.overdue], ["partial", "جزئية", counts.partial], ["paid", "مدفوعة", counts.paid]].map(([key, label, count]) => <button key={String(key)} className={status === key ? "active" : ""} onClick={() => setStatus(String(key))}>{label}<span>{numberFormat.format(Number(count))}</span></button>)}</div></div>
        <div className="table-scroll"><table className="data-table invoice-table"><thead><tr><th>الفاتورة</th><th>العميل</th><th>الإجمالي / المتبقي</th><th>التحصيل</th><th>الاستحقاق</th><th>الحالة</th><th><span className="sr-only">إجراءات</span></th></tr></thead><tbody>{filtered.map((invoice) => { const plan = plans.find((item) => item.invoice.id === invoice.id); return <tr key={invoice.id} className={selectedId === invoice.id ? "selected-row" : ""} onClick={() => setSelectedId(invoice.id)}><td><b dir="ltr">{invoice.number}</b><span>{invoice.title}</span></td><td><b>{invoice.customerName}</b><span>{data.customers.find((customer) => customer.id === invoice.customerId)?.segment}</span></td><td><b>{money(invoice.outstanding)}</b><span>من {money(invoice.amount)}</span></td><td><div className="collection-progress"><i><span style={{ width: `${Math.min(100, (invoice.paid / invoice.amount) * 100)}%` }} /></i><small>{Math.round((invoice.paid / invoice.amount) * 100)}٪</small></div></td><td><b>{shortDate(invoice.dueDate)}</b><span className={invoice.daysOverdue ? "late-text" : ""}>{invoice.daysOverdue ? `متأخرة ${invoice.daysOverdue} يوماً` : `أصدرت ${shortDate(invoice.issueDate)}`}</span></td><td><StatusBadge status={invoice.status} /></td><td><div className="row-actions">{plan && <button className="icon-button" title="إعداد تذكير" onClick={(event) => { event.stopPropagation(); onReminder(plan); }}><BellRing size={16} /></button>}<button className="icon-button" title="تفاصيل الفاتورة" onClick={(event) => { event.stopPropagation(); setSelectedId(invoice.id); }}><ChevronLeft size={17} /></button></div></td></tr>; })}</tbody></table>{!filtered.length && <EmptyState title="لا توجد نتائج بهذه المواصفات" description="غيّر البحث أو مرشح الحالة لعرض فواتير أخرى." action="عرض كل الفواتير" onAction={() => { setQuery(""); setStatus("all"); }} />}</div>
      </Reveal>
      <AnimatePresence>{selected && <InvoiceInspector key={selected.id} invoice={selected} data={data} plan={plans.find((plan) => plan.invoice.id === selected.id) ?? null} onClose={() => setSelectedId(null)} onReminder={onReminder} onNotify={actions.onNotify} />}</AnimatePresence>
    </div>
  );
}

function InvoiceInspector({ invoice, data, plan, onClose, onReminder, onNotify }: { invoice: InvoiceView; data: Workspace; plan: ReturnType<typeof buildReminderPlans>[number] | null; onClose: () => void; onReminder: (plan: ReturnType<typeof buildReminderPlans>[number]) => void; onNotify: (message: string) => void }) {
  const allocations = data.allocations.filter((allocation) => allocation.invoiceId === invoice.id);
  const reminders = remindersForInvoice(data.reminders, invoice.id);
  function printInvoice() {
    const customer = data.customers.find((item) => item.id === invoice.customerId)!;
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]!);
    const ok = printDocument(`فاتورة ${invoice.number}`, `<header><div><h1>${escape(data.settings.businessName)}</h1><p class="muted">فاتورة مستحقة / كشف تحصيل</p></div><div><h2>${escape(invoice.number)}</h2><p>الإصدار: ${shortDate(invoice.issueDate)}<br>الاستحقاق: ${shortDate(invoice.dueDate)}</p></div></header><h2>فاتورة إلى</h2><p><b>${escape(customer.name)}</b><br>${escape(customer.contactName)}<br>${escape(customer.email)}<br>الرقم الضريبي: ${escape(customer.taxNumber || "—")}</p><table><thead><tr><th>البيان</th><th>الإجمالي</th><th>المحصل</th><th>المتبقي</th></tr></thead><tbody><tr><td>${escape(invoice.title)}</td><td>${money(invoice.amount)}</td><td>${money(invoice.paid)}</td><td>${money(invoice.outstanding)}</td></tr></tbody></table><h2>ملاحظات</h2><p>${escape(invoice.notes || "لا توجد ملاحظات.")}</p><div class="note"><span>صافي المستحق</span><p class="total">${money(invoice.outstanding)}</p><p class="muted">هذا المستند صادر من سجل وافر، ويُطبع أو يُحفظ PDF من نافذة الطباعة.</p></div>`);
    onNotify(ok ? "فُتحت نسخة الفاتورة للطباعة أو الحفظ PDF" : "اسمح بالنوافذ المنبثقة لطباعة الفاتورة");
  }
  return (
    <motion.aside className="inspector" initial={{ opacity: 0, x: -35 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -25 }}>
      <div className="inspector-head"><div><span className="eyebrow">ملف الفاتورة</span><h2 dir="ltr">{invoice.number}</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div>
      <div className="inspector-client"><span className="invoice-monogram">{invoice.customerName.slice(0, 1)}</span><div><b>{invoice.customerName}</b><span>{invoice.title}</span></div><StatusBadge status={invoice.status} /></div>
      <div className="inspector-money"><div><span>الإجمالي</span><b>{money(invoice.amount)}</b></div><div><span>المحصل</span><b>{money(invoice.paid)}</b></div><div className="outstanding"><span>المتبقي</span><b>{money(invoice.outstanding)}</b></div></div>
      <p className="inspector-notes">{invoice.notes || "لا توجد ملاحظات على هذه الفاتورة."}</p>
      <div className="inspector-actions"><button className="button button-secondary" onClick={printInvoice}><Printer size={16} /> طباعة / PDF</button>{plan && <button className="button button-primary" onClick={() => onReminder(plan)}><BellRing size={16} /> تذكير ذكي</button>}</div>
      <div className="inspector-section"><h3>توزيع المدفوعات <span>{allocations.length}</span></h3>{allocations.length ? allocations.map((allocation) => { const payment = data.payments.find((item) => item.id === allocation.paymentId); return <div className="inspector-ledger-row" key={allocation.id}><div><b>{money(allocation.amount)}</b><span>{payment?.reference} · {payment?.method}</span></div><time>{payment ? shortDate(payment.paidAt) : "—"}</time></div>; }) : <p className="muted-copy">لم تُطابق أي دفعة مع هذه الفاتورة بعد.</p>}</div>
      <div className="inspector-section"><h3>سجل التواصل <span>{reminders.length}</span></h3>{reminders.length ? reminders.slice(0, 5).map((reminder) => <div className="inspector-ledger-row" key={reminder.id}><div><b>{reminder.responseAt ? "تمت الاستجابة" : reminder.status === "sent" ? "محاولة مسجلة" : "مسودة"}</b><span>{reminder.channel === "whatsapp" ? "واتساب" : "بريد"} · نبرة {reminder.tone === "gentle" ? "ودّية" : reminder.tone === "firm" ? "حازمة" : "متوازنة"}</span></div><time>{shortDate(reminder.sentAt ?? reminder.createdAt)}</time></div>) : <p className="muted-copy">لم تبدأ المتابعة. سيظهر الاقتراح عند اقتراب الاستحقاق.</p>}</div>
    </motion.aside>
  );
}

export function CustomersView(actions: ViewActions) {
  const { data, onNewCustomer, onReminder } = actions;
  const invoices = buildInvoiceViews(data);
  const insights = buildCustomerInsights(data, invoices);
  const plans = buildReminderPlans(data);
  const [query, setQuery] = useState("");
  const [risk, setRisk] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const filtered = insights.filter((insight) => (risk === "all" || insight.risk === risk) && `${insight.customer.name} ${insight.customer.contactName} ${insight.customer.segment}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.outstanding - a.outstanding);
  const selected = insights.find((insight) => insight.customer.id === selectedId);
  return (
    <div className="view-stack">
      <ViewHeader eyebrow="ذاكرة العلاقات" title="العملاء وأنماط السداد" description="الملف لا يكتفي ببيانات الاتصال: يتعلم من تاريخ إغلاق الفواتير وساعة التحويل والاستجابة لكل قناة." actions={<button className="button button-primary" onClick={onNewCustomer}><UserPlus size={17} /> إضافة عميل</button>} />
      <Reveal className="customer-learning-strip"><Sparkles size={22} /><div><b>كيف يتعلم وافر دون إزعاج العميل؟</b><p>الالتزام من تواريخ إغلاق الفواتير، والساعة من وسيط مدفوعاته، والقناة من الاستجابات المسجلة. إذا لم توجد بيانات كافية يظل الاقتراح محايداً ويخبرك بذلك.</p></div><span>{insights.reduce((sum, item) => sum + item.paidInvoiceCount, 0)} إغلاقاً مستخدماً في التعلم</span></Reveal>
      <Reveal className="panel customer-panel"><div className="ledger-toolbar"><div className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن عميل أو مسؤول…" /></div><div className="filter-tabs"><button className={risk === "all" ? "active" : ""} onClick={() => setRisk("all")}>كل العملاء <span>{insights.length}</span></button><button className={risk === "low" ? "active" : ""} onClick={() => setRisk("low")}>منخفض المخاطر</button><button className={risk === "medium" ? "active" : ""} onClick={() => setRisk("medium")}>متوسط</button><button className={risk === "high" ? "active" : ""} onClick={() => setRisk("high")}>يحتاج انتباهاً</button></div></div><div className="customer-list">{filtered.map((insight) => { const plan = plans.find((item) => item.insight.customer.id === insight.customer.id); return <div className="customer-row" key={insight.customer.id} onClick={() => setSelectedId(insight.customer.id)}><div className="customer-identity"><span>{insight.customer.name.replace(/شركة|مؤسسة|مصنع|مجموعة|متاجر|مكتب/g, "").trim().slice(0, 1)}</span><div><b>{insight.customer.name}</b><small>{insight.customer.contactName} · {insight.customer.segment}</small></div></div><div className="customer-stat"><span>المستحق</span><b>{money(insight.outstanding)}</b></div><div className="customer-stat"><span>الالتزام بالموعد</span><b>{Math.round(insight.onTimeRate * 100)}٪</b><small>{insight.paidInvoiceCount} فواتير مغلقة</small></div><div className="customer-stat"><span>متوسط التأخر</span><b>{Math.round(insight.avgDelayDays)} أيام</b><small>موثوقية {insight.reliability}٪</small></div><div className="learned-channel">{insight.preferredChannel === "whatsapp" ? <MessageCircle size={16} /> : <Mail size={16} />}<div><b>{insight.preferredChannel === "whatsapp" ? "واتساب" : "بريد"} · {insight.preferredHour}:00</b><span>التوقيت المتعلّم</span></div></div><span className={`risk-badge risk-${insight.risk}`}>{insight.risk === "low" ? "مستقر" : insight.risk === "medium" ? "متابعة" : "مرتفع المخاطر"}</span><div className="row-actions">{plan && <button className="icon-button" title="تذكير" onClick={(event) => { event.stopPropagation(); onReminder(plan); }}><BellRing size={16} /></button>}<ChevronLeft size={17} /></div></div>; })}{!filtered.length && <EmptyState title="لا يوجد عملاء مطابقون" description="جرّب تصنيف مخاطر آخر أو امسح عبارة البحث." />}</div></Reveal>
      <AnimatePresence>{selected && <CustomerInspector insight={selected} data={data} onClose={() => setSelectedId(null)} onReminder={onReminder} plan={plans.find((plan) => plan.insight.customer.id === selected.customer.id) ?? null} />}</AnimatePresence>
    </div>
  );
}

function CustomerInspector({ insight, data, onClose, onReminder, plan }: { insight: CustomerInsight; data: Workspace; onClose: () => void; onReminder: (plan: ReturnType<typeof buildReminderPlans>[number]) => void; plan: ReturnType<typeof buildReminderPlans>[number] | null }) {
  const invoices = buildInvoiceViews(data).filter((invoice) => invoice.customerId === insight.customer.id);
  const payments = data.payments.filter((payment) => payment.customerId === insight.customer.id);
  return <motion.aside className="inspector customer-inspector" initial={{ opacity: 0, x: -35 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -25 }}><div className="inspector-head"><div><span className="eyebrow">بروفايل السداد</span><h2>{insight.customer.name}</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div><div className="contact-card"><b>{insight.customer.contactName}</b><span dir="ltr">+{insight.customer.phone}</span><span dir="ltr">{insight.customer.email}</span><p>{insight.customer.notes}</p></div><div className="behavior-score"><div className="score-ring" style={{ "--score": `${insight.reliability * 3.6}deg` } as React.CSSProperties}><strong>{insight.reliability}٪</strong></div><div><b>موثوقية السداد</b><p>درجة تفسيرية من الالتزام ومتوسط أيام التأخر، وليست تقييماً ائتمانياً خارجياً.</p></div></div><div className="learned-facts"><div><Clock3 size={17} /><span>الساعة المفضلة</span><b>{insight.preferredHour}:00</b></div><div>{insight.preferredChannel === "whatsapp" ? <MessageCircle size={17} /> : <Mail size={17} />}<span>القناة الأنسب</span><b>{insight.preferredChannel === "whatsapp" ? "واتساب" : "البريد"}</b></div></div><p className="evidence-copy">{insight.channelEvidence}</p>{plan && <button className="button button-primary button-full" onClick={() => onReminder(plan)}><BellRing size={16} /> مراجعة التذكير المقترح</button>}<div className="inspector-section"><h3>فواتير العميل <span>{invoices.length}</span></h3>{invoices.map((invoice) => <div className="inspector-ledger-row" key={invoice.id}><div><b>{invoice.number} · {money(invoice.outstanding)}</b><span>{invoice.title}</span></div><StatusBadge status={invoice.status} /></div>)}</div><div className="inspector-section"><h3>أحدث المدفوعات <span>{payments.length}</span></h3>{payments.slice(0, 4).map((payment) => <div className="inspector-ledger-row" key={payment.id}><div><b>{money(payment.amount)}</b><span>{payment.reference} · موزع {money(paymentAllocated(data, payment.id))}</span></div><time>{shortDate(payment.paidAt)}</time></div>)}</div></motion.aside>;
}
