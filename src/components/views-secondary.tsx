"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Banknote,
  BellRing,
  Building2,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  Clock3,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Gauge,
  Info,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
  WalletCards,
} from "lucide-react";
import {
  agingBuckets,
  buildCustomerInsights,
  buildForecast,
  buildInvoiceViews,
  buildReminderPlans,
  cashSummary,
  paymentAllocated,
} from "@/lib/analytics";
import { csvCell, downloadFile, money, numberFormat, shortDate } from "@/lib/format";
import { ForecastChart, MonthlyBars } from "@/components/charts";
import { EmptyState, MatchBanner, MetricCard, PanelHeader, Reveal, ViewHeader, printDocument, usePersistentState, type ViewActions } from "@/components/view-shared";

export function PaymentsView(actions: ViewActions) {
  const { data, onNewPayment, onImport, onMatch, lastMatch } = actions;
  const [dismissedMatch, setDismissedMatch] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "unallocated" | "allocated">("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const rows = data.payments.map((payment) => ({ payment, allocated: paymentAllocated(data, payment.id), unallocated: Math.max(0, payment.amount - paymentAllocated(data, payment.id)) }));
  const filtered = rows.filter((row) => filter === "all" || (filter === "unallocated" ? row.unallocated > 0.009 : row.unallocated <= 0.009));
  const unallocated = rows.reduce((sum, row) => sum + row.unallocated, 0);
  const thisMonth = rows.filter(({ payment }) => { const date = new Date(payment.paidAt); const now = new Date(); return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear(); }).reduce((sum, row) => sum + row.payment.amount, 0);
  const imported = data.payments.filter((payment) => payment.source === "bank_import").length;
  const openInvoices = buildInvoiceViews(data).filter((invoice) => invoice.outstanding > 0.009).sort((a, b) => b.daysOverdue - a.daysOverdue);

  async function match(paymentId: number) {
    setBusyId(paymentId);
    try { await onMatch(paymentId); }
    catch { /* The shared action has already shown why matching failed. */ }
    finally { setBusyId(null); setDismissedMatch(null); }
  }

  async function manualAllocate(event: FormEvent<HTMLFormElement>, paymentId: number) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusyId(paymentId);
    try {
      await actions.onSubmit({ action: "manualAllocate", paymentId, ...Object.fromEntries(new FormData(form)) });
      actions.onNotify("تم ربط الدفعة بالفاتورة وتحديث المتبقي في السجل");
    } catch { /* Server limits are shown without closing the manual allocation controls. */ }
    finally { setBusyId(null); }
  }

  function exportPayments() {
    const content = [["المرجع", "العميل", "القيمة", "الموزع", "غير الموزع", "التاريخ", "الطريقة", "البيان"], ...filtered.map(({ payment, allocated, unallocated: remaining }) => [payment.reference, data.customers.find((customer) => customer.id === payment.customerId)?.name ?? "غير محدد", payment.amount, allocated, remaining, payment.paidAt, payment.method, payment.note])].map((row) => row.map(csvCell).join(",")).join("\n");
    downloadFile("wafeer-payments.csv", content);
    actions.onNotify("تم تصدير سجل الدفعات والتوزيعات");
  }

  return <div className="view-stack">
    <ViewHeader eyebrow="من البنك إلى الفاتورة" title="المدفوعات والمطابقة" description="سجّل دفعة واحدة أو استورد كشفاً كاملاً. التوزيع قابل للتتبع، وأي مبلغ غير مؤكد يبقى ظاهراً بدلاً من إخفائه." actions={<><button className="button button-secondary" onClick={onImport}><Upload size={16} /> استيراد كشف CSV</button><button className="button button-primary" onClick={onNewPayment}><Plus size={17} /> تسجيل دفعة</button></>} />
    <Reveal className="metrics-grid three-metrics"><MetricCard label="إجمالي النقد الوارد" value={money(data.payments.reduce((sum, payment) => sum + payment.amount, 0))} note={`${data.payments.length} دفعة مسجلة في دفتر الأستاذ`} icon={<WalletCards size={20} />} tone="green" /><MetricCard label="بانتظار التوزيع" value={money(unallocated)} note={`${rows.filter((row) => row.unallocated > 0).length} دفعات تحتاج مراجعة أو بها رصيد زائد`} icon={<ArrowRightLeft size={20} />} tone={unallocated ? "orange" : "default"} /><MetricCard label="وارد هذا الشهر" value={money(thisMonth)} note={`${imported} دفعات مصدرها كشف بنكي مستورد`} icon={<CircleDollarSign size={20} />} /></Reveal>
    {lastMatch && dismissedMatch !== lastMatch.paymentId && <MatchBanner result={lastMatch} onClose={() => setDismissedMatch(lastMatch.paymentId)} />}
    {unallocated > 0 && <Reveal className="panel unmatched-panel"><PanelHeader title="دفعات تحتاج انتباهك" subtitle="أعد تشغيل المطابقة بعد إضافة فاتورة أو تصحيح بيان العميل" /><div className="unmatched-list">{rows.filter((row) => row.unallocated > 0.009).map(({ payment, unallocated: remaining }) => <div key={payment.id}><span className="payment-icon"><Banknote size={18} /></span><div><b>{payment.reference} · {money(remaining)} غير موزع</b><span>{payment.note || "لا يوجد بيان"} · {data.customers.find((customer) => customer.id === payment.customerId)?.name ?? "العميل غير محدد"}</span><details className="manual-match"><summary>أو اربطها يدوياً بفاتورة محددة</summary><form onSubmit={(event) => manualAllocate(event, payment.id)}><select name="invoiceId" required defaultValue="" aria-label="الفاتورة المطلوب ربطها"><option value="" disabled>اختر الفاتورة والمتبقي</option>{openInvoices.filter((invoice) => !payment.customerId || invoice.customerId === payment.customerId).map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.number} — {invoice.customerName} — {money(invoice.outstanding)}</option>)}</select><input name="amount" type="number" min="0.01" max={remaining} step="0.01" defaultValue={remaining.toFixed(2)} required aria-label="المبلغ المطلوب توزيعه" dir="ltr" /><button className="button button-small button-primary" disabled={busyId === payment.id}>تأكيد الربط</button></form></details></div><button className="button button-small button-secondary" disabled={busyId === payment.id} onClick={() => match(payment.id)}>{busyId === payment.id ? "جارٍ الفحص…" : "تشغيل المطابقة"}<ArrowRightLeft size={14} /></button></div>)}</div></Reveal>}
    <Reveal className="panel ledger-panel"><div className="ledger-toolbar"><div><h2 className="toolbar-title">سجل الدفعات</h2><p className="toolbar-subtitle">كل توزيع مرتبط بدفعته وفاتورته في قاعدة البيانات</p></div><div className="filter-tabs"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>الكل <span>{rows.length}</span></button><button className={filter === "unallocated" ? "active" : ""} onClick={() => setFilter("unallocated")}>غير مكتملة <span>{rows.filter((row) => row.unallocated > 0).length}</span></button><button className={filter === "allocated" ? "active" : ""} onClick={() => setFilter("allocated")}>مكتملة</button></div><button className="icon-button" onClick={exportPayments} title="تصدير النتائج"><Download size={17} /></button></div><div className="table-scroll"><table className="data-table payments-table"><thead><tr><th>المرجع / البيان</th><th>العميل</th><th>الوارد</th><th>التوزيع على الفواتير</th><th>التاريخ</th><th>المصدر</th></tr></thead><tbody>{filtered.map(({ payment, allocated, unallocated: remaining }) => { const allocations = data.allocations.filter((allocation) => allocation.paymentId === payment.id); return <tr key={payment.id}><td><b dir="ltr">{payment.reference}</b><span>{payment.note || payment.method}</span></td><td><b>{data.customers.find((customer) => customer.id === payment.customerId)?.name ?? "غير محدد"}</b><span>{payment.method}</span></td><td><b>{money(payment.amount)}</b><span className={remaining > 0 ? "late-text" : "success-text"}>{remaining > 0 ? `${money(remaining)} غير موزع` : "موزعة بالكامل"}</span></td><td><div className="allocation-chips">{allocations.map((allocation) => { const invoice = data.invoices.find((item) => item.id === allocation.invoiceId); return <span key={allocation.id}>{invoice?.number} · {money(allocation.amount)}</span>; })}{!allocations.length && <span className="empty-chip">لا توجد توزيعات</span>}</div><small className="allocation-total">الإجمالي الموزع {money(allocated)}</small></td><td><b>{shortDate(payment.paidAt)}</b><span>{new Date(payment.paidAt).toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}</span></td><td><span className="source-badge">{payment.source === "bank_import" ? <FileSpreadsheet size={14} /> : payment.source === "partner_import" ? <ShieldCheck size={14} /> : <FileText size={14} />}{payment.source === "bank_import" ? "كشف بنكي" : payment.source === "partner_import" ? "شريك مرخّص" : "إدخال يدوي"}</span></td></tr>; })}</tbody></table>{!filtered.length && <EmptyState title="لا توجد دفعات في هذا التصنيف" description="غيّر المرشح أو سجّل دفعة جديدة." />}</div></Reveal>
  </div>;
}

export function IntelligenceView(actions: ViewActions) {
  const { data, onReminder, onSubmit, onNotify } = actions;
  const [boost, setBoost] = usePersistentState("wafeer-scenario-boost", 0);
  const [costChange, setCostChange] = usePersistentState("wafeer-scenario-cost", 0);
  const [queueFilter, setQueueFilter] = useState<"all" | "ready" | "scheduled">("all");
  const invoices = buildInvoiceViews(data);
  const insights = buildCustomerInsights(data, invoices);
  const plans = buildReminderPlans(data);
  const forecast = useMemo(() => buildForecast(data, boost, costChange), [data, boost, costChange]);
  const baseline = useMemo(() => buildForecast(data), [data]);
  const firstDeficit = forecast.find((week) => week.deficit > 0);
  const minimumBalance = Math.min(...forecast.map((week) => week.closing));
  const totalExpected = forecast.reduce((sum, week) => sum + week.inflow, 0);
  const baselineTotal = baseline.reduce((sum, week) => sum + week.inflow, 0);
  const visiblePlans = plans.filter((plan) => queueFilter === "all" || (queueFilter === "ready" ? plan.ready : !plan.ready));
  const history = data.reminders.filter((reminder) => reminder.status !== "draft");

  async function recordResponse(reminderId: number) {
    try {
      await onSubmit({ action: "markReminderResponse", reminderId });
      onNotify("سُجلت الاستجابة وستدخل في ترتيب القنوات المقترحة");
    } catch { /* Keep the response action available after a failed request. */ }
  }

  return <div className="view-stack">
    <ViewHeader eyebrow="قرارات لا رسائل عشوائية" title="ذكاء التحصيل والسيولة" description="راجع سبب كل توصية، ثم اختبر أثر تحسن التحصيل أو ارتفاع المصروفات قبل أن يظهر العجز في الحساب البنكي." />
    <Reveal className="intelligence-summary"><div><Sparkles size={22} /><span>تذكيرات جاهزة الآن</span><b>{plans.filter((plan) => plan.ready).length}</b></div><div><Gauge size={22} /><span>متوسط موثوقية المحفظة</span><b>{Math.round(insights.reduce((sum, item) => sum + item.reliability, 0) / Math.max(1, insights.length))}٪</b></div><div><CalendarRange size={22} /><span>تحصيل مرجّح خلال 12 أسبوعاً</span><b>{money(totalExpected, true)}</b></div><div className={firstDeficit ? "danger" : "safe"}>{firstDeficit ? <TrendingDown size={22} /> : <TrendingUp size={22} />}<span>{firstDeficit ? `ضغط محتمل في الأسبوع ${firstDeficit.week}` : "الرصيد فوق الحد الآمن"}</span><b>{firstDeficit ? money(firstDeficit.deficit, true) : "12 أسبوعاً"}</b></div></Reveal>
    <Reveal className="panel forecast-panel"><PanelHeader title="مختبر التدفق النقدي — 12 أسبوعاً" subtitle="التحصيل = المتبقي × احتمال السداد في التاريخ المتعلّم؛ المصروف موزع على أيام الفترة" action={(boost !== 0 || costChange !== 0) ? <button className="text-button" onClick={() => { setBoost(0); setCostChange(0); }}><RotateCcw size={15} /> إعادة الافتراضات</button> : undefined} /><div className="scenario-layout"><div className="scenario-controls"><div className="scenario-title"><SlidersHorizontal size={18} /><b>افتراضات السيناريو</b></div><label><span>تحسن احتمال التحصيل <b>{boost > 0 ? "+" : ""}{boost} نقطة</b></span><input type="range" min="-20" max="30" step="5" value={boost} onChange={(event) => setBoost(Number(event.target.value))} /><small>اختبر −20 للتشاؤم أو +30 لحملة تحصيل ناجحة</small></label><label><span>التغير في المصروفات <b>{costChange > 0 ? "+" : ""}{costChange}٪</b></span><input type="range" min="-20" max="50" step="5" value={costChange} onChange={(event) => setCostChange(Number(event.target.value))} /><small>المصروف الأساسي {money(data.settings.monthlyCosts)} شهرياً</small></label><div className="scenario-impact"><span>أثر السيناريو على التحصيل</span><b className={totalExpected >= baselineTotal ? "success-text" : "late-text"}>{totalExpected - baselineTotal >= 0 ? "+" : ""}{money(totalExpected - baselineTotal)}</b><span>أدنى رصيد متوقع</span><b>{money(minimumBalance)}</b></div><p className="model-disclosure"><Info size={15} /> التوقع تقدير تشغيلي وليس ضماناً للسداد أو تقريراً ائتمانياً. عدّل الرصيد والمصروفات من الإعدادات.</p></div><ForecastChart points={forecast} minimumCash={data.settings.minimumCash} /></div>{firstDeficit && <div className="deficit-action"><AlertTriangle size={20} /><div><b>إجراء مقترح قبل {shortDate(firstDeficit.start)}</b><p>تحتاج {money(firstDeficit.deficit)} فوق الحد الآمن. تحصيل الفواتير ذات الأولوية في قائمة اليوم أو تعديل مصروف قابل للتأجيل يقلل الفجوة قبل حدوثها.</p></div><button className="button button-small button-dark" onClick={() => actions.onNavigate("invoices")}>مراجعة الفواتير <ArrowLeft size={14} /></button></div>}</Reveal>
    <Reveal className="panel smart-queue-panel"><PanelHeader title="جدول التواصل الذكي" subtitle="لا تتجاوز وتيرة المنشأة، حتى لو كان العميل متأخراً" action={<div className="filter-tabs small-tabs"><button className={queueFilter === "all" ? "active" : ""} onClick={() => setQueueFilter("all")}>الكل {plans.length}</button><button className={queueFilter === "ready" ? "active" : ""} onClick={() => setQueueFilter("ready")}>جاهز {plans.filter((plan) => plan.ready).length}</button><button className={queueFilter === "scheduled" ? "active" : ""} onClick={() => setQueueFilter("scheduled")}>مهدّأ</button></div>} /><div className="smart-queue">{visiblePlans.map((plan) => <article className="smart-plan" key={plan.invoice.id}><div className="plan-top"><span className={`plan-status ${plan.ready ? "ready" : "waiting"}`}>{plan.ready ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{plan.ready ? "جاهز للمراجعة" : `مؤجل إلى ${shortDate(plan.scheduledFor)}`}</span><span className="priority-score">أولوية {plan.priority}/100</span></div><div className="plan-client"><div><b>{plan.invoice.customerName}</b><span>{plan.invoice.number} · {plan.invoice.title}</span></div><strong>{money(plan.invoice.outstanding)}</strong></div><p className="plan-message">{plan.message.split("\n")[1]}</p><div className="plan-reason"><Sparkles size={15} /><span>{plan.reason}</span></div><div className="plan-bottom"><span>{plan.channel === "whatsapp" ? <MessageCircle size={15} /> : <Mail size={15} />}{plan.channel === "whatsapp" ? "واتساب" : "بريد"} · {plan.tone === "gentle" ? "ودّية" : plan.tone === "firm" ? "حازمة" : "متوازنة"} · {plan.scheduledFor.getHours()}:00</span><button className="button button-small button-secondary" onClick={() => onReminder(plan)}>مراجعة وتعديل <ChevronLeft size={14} /></button></div></article>)}{!visiblePlans.length && <EmptyState title="لا توجد رسائل في هذه القائمة" description="قد تكون التذكيرات في فترة تهدئة مقصودة أو لا توجد فواتير قريبة." />}</div></Reveal>
    <div className="overview-grid intelligence-lower"><Reveal className="panel model-panel"><PanelHeader title="المنطق مكشوف، وليس صندوقاً أسود" subtitle="ثلاث إشارات مستقلة يمكن مراجعة مصدرها" /><div className="model-rules"><div><span>01</span><div><b>موعد السداد المتوقع</b><p>تاريخ الاستحقاق + متوسط تأخر الفواتير المغلقة للعميل. للمتأخر نافذة استجابة بين يومين و21 يوماً.</p></div></div><div><span>02</span><div><b>احتمال التحصيل</b><p>يبدأ من 35٪ ويتأثر بنسبة الالتزام وطول التأخر، ثم يطبق سيناريو المستخدم كتعديل صريح.</p></div></div><div><span>03</span><div><b>تهدئة التواصل</b><p>فاصل لا يقل عن يومين، وحد أسبوعي {data.settings.maxRemindersPerWeek}، وساعات بين {data.settings.reminderStartHour}:00 و{data.settings.reminderEndHour}:00 مع تجنب الجمعة.</p></div></div></div></Reveal><Reveal className="panel response-panel" delay={0.08}><PanelHeader title="سجل الاستجابة" subtitle="سجّل رداً هاتفياً أو نصياً لتحسين القناة" /><div className="response-list">{history.slice(0, 7).map((reminder) => <div key={reminder.id}><i>{reminder.channel === "whatsapp" ? <MessageCircle size={15} /> : <Mail size={15} />}</i><div><b>{data.customers.find((customer) => customer.id === reminder.customerId)?.name}</b><span>{reminder.responseAt ? `استجاب ${shortDate(reminder.responseAt)}` : reminder.sentAt ? `محاولة ${shortDate(reminder.sentAt)}` : "مسودة"}</span></div>{reminder.sentAt && !reminder.responseAt && <button className="text-button" onClick={() => recordResponse(reminder.id)}>تسجيل استجابة</button>}{reminder.responseAt && <Check size={16} className="success-text" />}</div>)}</div></Reveal></div>
  </div>;
}

export function ReportsView(actions: ViewActions) {
  const { data } = actions;
  const invoices = buildInvoiceViews(data);
  const summary = cashSummary(data);
  const forecast = buildForecast(data);
  const aging = agingBuckets(invoices);
  const monthly = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const inMonth = (value: string) => { const item = new Date(value.length === 10 ? `${value}T12:00:00` : value); return item.getMonth() === date.getMonth() && item.getFullYear() === date.getFullYear(); };
    return {
      label: new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { month: "short" }).format(date),
      fullLabel: new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { month: "long", year: "numeric" }).format(date),
      collected: data.payments.filter((payment) => inMonth(payment.paidAt)).reduce((sum, payment) => sum + payment.amount, 0),
      invoiced: data.invoices.filter((invoice) => inMonth(invoice.issueDate)).reduce((sum, invoice) => sum + invoice.amount, 0),
      paymentsCount: data.payments.filter((payment) => inMonth(payment.paidAt)).length,
    };
  }), [data]);
  const net = monthly.reduce((sum, month) => sum + month.collected, 0) - data.settings.monthlyCosts * 6;

  function exportAging() {
    const rows = [["الفئة", "عدد الفواتير", "القيمة المستحقة"], ...aging.map((bucket) => [bucket.label, bucket.count, bucket.amount]), ["الإجمالي", invoices.filter((invoice) => invoice.outstanding > 0).length, summary.outstanding]];
    downloadFile("wafeer-aging-report.csv", rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    actions.onNotify("تم تنزيل تقرير أعمار الذمم");
  }
  function exportCashflow() {
    const rows = [["الأسبوع", "من", "إلى", "الرصيد الافتتاحي", "التحصيل المرجح", "المصروف", "الرصيد الختامي", "الفجوة عن الحد الآمن"], ...forecast.map((week) => [week.week, week.start.toISOString().slice(0, 10), week.end.toISOString().slice(0, 10), week.opening, week.inflow, week.outflow, week.closing, week.deficit])];
    downloadFile("wafeer-cashflow-forecast.csv", rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    actions.onNotify("تم تنزيل توقع التدفق النقدي لاثني عشر أسبوعاً");
  }
  function printReport() {
    const ok = printDocument("التقرير المالي للذمم والتدفق النقدي", `<header><div><h1>${data.settings.businessName}</h1><p>تقرير الذمم والتدفق النقدي</p></div><div><b>وافر</b><p class="muted">صدر في ${shortDate(new Date())}</p></div></header><h2>المركز الحالي</h2><table><tbody><tr><th>إجمالي المستحقات</th><td>${money(summary.outstanding)}</td><th>المتأخر</th><td>${money(summary.overdue)}</td></tr><tr><th>النقد الوارد المسجل</th><td>${money(summary.collected)}</td><th>غير الموزع</th><td>${money(summary.unallocated)}</td></tr></tbody></table><h2>أعمار الذمم</h2><table><thead><tr><th>الفئة</th><th>الفواتير</th><th>القيمة</th></tr></thead><tbody>${aging.map((bucket) => `<tr><td>${bucket.label}</td><td>${bucket.count}</td><td>${money(bucket.amount)}</td></tr>`).join("")}</tbody></table><h2>التدفق المتوقع — أول 6 أسابيع</h2><table><thead><tr><th>الأسبوع</th><th>الوارد المرجح</th><th>المصروف</th><th>الختامي</th></tr></thead><tbody>${forecast.slice(0, 6).map((week) => `<tr><td>${week.week}</td><td>${money(week.inflow)}</td><td>${money(week.outflow)}</td><td>${money(week.closing)}</td></tr>`).join("")}</tbody></table><p class="note">الأرقام المستقبلية مرجحة باحتمالات مستخلصة من سلوك السداد، وليست التزامات بنكية مؤكدة.</p>`);
    actions.onNotify(ok ? "فُتح التقرير للطباعة أو الحفظ PDF" : "اسمح بالنوافذ المنبثقة لفتح التقرير");
  }

  return <div className="view-stack"><ViewHeader eyebrow="تقارير قابلة للاستخدام" title="التدفق النقدي وأعمار الديون" description="صدّر الأرقام إلى المحاسب، اطبع ملخصاً للإدارة، وراجع الفرق بين المفوتر والمحصل فعلياً." actions={<><button className="button button-secondary" onClick={printReport}><Printer size={16} /> طباعة / PDF</button><button className="button button-primary" onClick={exportCashflow}><FileDown size={16} /> تصدير التوقع</button></>} />
    <Reveal className="metrics-grid"><MetricCard label="المفوتر — 6 أشهر" value={money(monthly.reduce((sum, month) => sum + month.invoiced, 0))} note="حسب تاريخ إصدار الفاتورة" icon={<FileText size={20} />} /><MetricCard label="المحصل — 6 أشهر" value={money(monthly.reduce((sum, month) => sum + month.collected, 0))} note={`${monthly.reduce((sum, month) => sum + month.paymentsCount, 0)} دفعة واردة`} icon={<Banknote size={20} />} tone="green" /><MetricCard label="صافي ما بعد المصروف" value={money(net)} note="المحصل ناقص المصروف الشهري الحالي × 6" icon={<TrendingUp size={20} />} tone={net < 0 ? "orange" : "default"} /><MetricCard label="المتأخر الآن" value={money(summary.overdue)} note={`${Math.round((summary.overdue / Math.max(1, summary.outstanding)) * 100)}٪ من الذمم المفتوحة`} icon={<AlertTriangle size={20} />} tone="orange" /></Reveal>
    <div className="overview-grid report-main"><Reveal className="panel monthly-panel"><PanelHeader title="المفوتر مقابل المحصل" subtitle="آخر ستة أشهر من السجل الفعلي" /><MonthlyBars data={monthly} /><div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>الشهر</th><th>المفوتر</th><th>المحصل</th><th>فجوة التحصيل</th></tr></thead><tbody>{monthly.map((month) => <tr key={month.fullLabel}><td><b>{month.fullLabel}</b></td><td>{money(month.invoiced)}</td><td>{money(month.collected)}</td><td className={month.invoiced - month.collected > 0 ? "late-text" : "success-text"}>{money(month.invoiced - month.collected)}</td></tr>)}</tbody></table></div></Reveal><Reveal className="panel aging-report-panel" delay={0.08}><PanelHeader title="توزيع المخاطر" subtitle="المتبقي حسب عمر الاستحقاق" action={<button className="icon-button" onClick={exportAging} title="تصدير أعمار الذمم"><Download size={17} /></button>} /><div className="aging-report-list">{aging.map((bucket, index) => <div key={bucket.key}><span className={`aging-dot aging-${index}`} /><div><b>{bucket.label}</b><span>{bucket.count} فواتير</span></div><strong>{money(bucket.amount)}</strong><small>{Math.round((bucket.amount / Math.max(1, summary.outstanding)) * 100)}٪</small></div>)}</div><div className="report-callout"><Info size={17} /><p>الفواتير غير المستحقة ضمن المحفظة، لكنها ليست متأخرة. لا تُدرج في وتيرة التصعيد قبل موعدها.</p></div></Reveal></div>
    <Reveal className="panel forecast-table-panel"><PanelHeader title="كشف التدفق النقدي المتوقع" subtitle="الأسابيع الاثنا عشر القادمة — افتراضات السيناريو الأساسية" action={<button className="text-button" onClick={exportCashflow}><Download size={15} /> CSV</button>} /><div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>الفترة</th><th>افتتاحي</th><th>تحصيل مرجح</th><th>مصروف</th><th>ختامي</th><th>فجوة الأمان</th><th>فواتير متوقعة</th></tr></thead><tbody>{forecast.map((week) => <tr key={week.week}><td><b>الأسبوع {week.week}</b><span>{shortDate(week.start)} — {shortDate(week.end)}</span></td><td>{money(week.opening)}</td><td className="success-text">+{money(week.inflow)}</td><td>−{money(week.outflow)}</td><td><b>{money(week.closing)}</b></td><td className={week.deficit ? "late-text" : "success-text"}>{week.deficit ? money(week.deficit) : "ضمن الحد"}</td><td>{week.invoiceCount}</td></tr>)}</tbody></table></div></Reveal>
  </div>;
}

export function SettingsView(actions: ViewActions) {
  const { data, onSubmit, onNotify } = actions;
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try { await onSubmit({ action: "saveSettings", ...Object.fromEntries(new FormData(event.currentTarget)) }); onNotify("حُفظت الإعدادات وأُعيد حساب التوقعات والتوصيات"); }
    catch { /* Invalid or unsaved settings remain in the form for correction. */ }
    finally { setBusy(false); }
  }
  return <div className="view-stack"><ViewHeader eyebrow="إعدادات المنشأة" title="افتراضاتك وسياسة التواصل" description="هذه القيم محفوظة في قاعدة البيانات وتؤثر مباشرة في التوقع النقدي وجدولة التذكيرات." />
    <form key={data.settings.updatedAt} onSubmit={save} className="settings-layout"><Reveal className="panel settings-panel"><PanelHeader title="المنشأة والسيولة" subtitle="مدخلات التقرير والتنبؤ بالعجز" /><div className="form-grid"><label className="field field-full"><span>اسم المنشأة في الرسائل والمستندات</span><input name="businessName" required defaultValue={data.settings.businessName} /></label><label className="field"><span>الرصيد النقدي الحالي</span><div className="input-suffix"><input name="cashBalance" type="number" min="0" step="100" required defaultValue={data.settings.cashBalance} dir="ltr" /><span>ر.س</span></div></label><label className="field"><span>المصروف التشغيلي الشهري</span><div className="input-suffix"><input name="monthlyCosts" type="number" min="0" step="100" required defaultValue={data.settings.monthlyCosts} dir="ltr" /><span>ر.س</span></div></label><label className="field field-full"><span>الحد الأدنى الآمن للنقد</span><div className="input-suffix"><input name="minimumCash" type="number" min="0" step="100" required defaultValue={data.settings.minimumCash} dir="ltr" /><span>ر.س</span></div><small>يظهر تنبيه العجز عندما ينخفض الرصيد المتوقع تحت هذا الحد، وليس فقط تحت الصفر.</small></label></div></Reveal>
      <Reveal className="panel settings-panel" delay={0.06}><PanelHeader title="سياسة التذكير" subtitle="حدود تمنع الإفراط في التواصل" /><div className="form-grid"><label className="field"><span>بداية ساعات التواصل</span><select name="reminderStartHour" defaultValue={data.settings.reminderStartHour}>{Array.from({ length: 15 }, (_, index) => index + 6).map((hour) => <option key={hour} value={hour}>{hour}:00</option>)}</select></label><label className="field"><span>نهاية ساعات التواصل</span><select name="reminderEndHour" defaultValue={data.settings.reminderEndHour}>{Array.from({ length: 15 }, (_, index) => index + 9).map((hour) => <option key={hour} value={hour}>{hour}:00</option>)}</select></label><label className="field"><span>أقصى تذكيرات أسبوعياً للعميل</span><select name="maxRemindersPerWeek" defaultValue={data.settings.maxRemindersPerWeek}><option value="1">واحد</option><option value="2">اثنان</option><option value="3">ثلاثة</option><option value="4">أربعة</option></select></label><label className="field"><span>النبرة الافتراضية</span><select name="defaultTone" defaultValue={data.settings.defaultTone}><option value="gentle">ودّية</option><option value="balanced">متوازنة</option><option value="firm">حازمة ومهنية</option></select></label></div><div className="quiet-policy"><Clock3 size={18} /><p>يتجنب الجدول يوم الجمعة ويحترم آخر تواصل لكل عميل. يمكنك تعديل الموعد يدوياً قبل فتح القناة.</p></div></Reveal>
      <Reveal className="panel settings-panel integrations-panel" delay={0.1}><PanelHeader title="القنوات والتكاملات" subtitle="حالة صريحة بلا مؤشرات إرسال وهمية" /><div className="integration-row"><MessageCircle size={20} /><div><b>واتساب</b><span>فتح محادثة بالنص الجاهز</span></div><span className="integration-status">متاح عبر جهازك</span></div><div className="integration-row"><Mail size={20} /><div><b>البريد الإلكتروني</b><span>فتح تطبيق البريد بالنص والموضوع</span></div><span className="integration-status">متاح عبر جهازك</span></div><div className="integration-row"><Building2 size={20} /><div><b>الإرسال الآلي وشريك المدفوعات</b><span>يتطلب مزوداً مرخصاً وبيانات اعتماد محلية</span></div><span className="integration-status disconnected">غير مربوط</span></div><p className="model-disclosure"><ShieldCheck size={15} /> لا يدّعي وافر تسليم الرسائل أو تنفيذ مدفوعات. عند ربط شريك مرخص مستقبلاً يجب تفعيله وفق القوانين المحلية وعقد المنشأة.</p></Reveal>
      <Reveal className="panel settings-panel data-panel" delay={0.14}><PanelHeader title="بيانات مساحة العمل" subtitle="سجل محفوظ في PostgreSQL" /><div className="data-counts"><div><Database size={18} /><b>{data.customers.length}</b><span>عملاء</span></div><div><FileText size={18} /><b>{data.invoices.length}</b><span>فواتير</span></div><div><Banknote size={18} /><b>{data.payments.length}</b><span>دفعات</span></div><div><BellRing size={18} /><b>{data.reminders.length}</b><span>تذكيرات</span></div></div><button type="button" className="text-button" onClick={() => actions.onNavigate("reports")}><Download size={15} /> انتقل إلى التقارير لتصدير بياناتك</button></Reveal>
      <div className="settings-savebar"><div><Save size={18} /><span>تُعاد الحسابات فور الحفظ دون تعديل الفواتير أو الدفعات.</span></div><button className="button button-primary" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ كل الإعدادات"}<Check size={17} /></button></div>
    </form>
  </div>;
}
