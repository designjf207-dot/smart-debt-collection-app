"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Building2,
  Check,
  Clipboard,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  Plus,
  Send,
  Upload,
  X,
} from "lucide-react";
import { createReminderMessage, type ReminderPlan } from "@/lib/analytics";
import { addDays, downloadFile, isoDate, money, shortDate } from "@/lib/format";
import type { Channel, ImportOutcome, MatchResult, Tone, Workspace, WorkspaceResponse } from "@/lib/types";

export type SubmitAction = (payload: Record<string, unknown>) => Promise<WorkspaceResponse>;

export function Dialog({ open, onClose, title, eyebrow, children, wide = false }: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handler = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", handler);
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
          <motion.section
            className={`dialog ${wide ? "dialog-wide" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 35, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <header className="dialog-header"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2 id="dialog-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={20} /></button></header>
            <div className="dialog-content">{children}</div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Field({ label, hint, children, full = false }: { label: string; hint?: string; children: ReactNode; full?: boolean }) {
  return <label className={`field ${full ? "field-full" : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function CustomerModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: SubmitAction }) {
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await onSubmit({ action: "createCustomer", ...Object.fromEntries(form) });
      formElement.reset();
      onClose();
    } catch { /* The shared action displays the server error and keeps the dialog open. */ }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onClose={onClose} title="إضافة عميل إلى دفتر الذمم" eyebrow="علاقة مالية جديدة">
      <form onSubmit={submit} className="form-grid">
        <Field label="اسم المنشأة" full><input name="name" required placeholder="مثال: شركة امتداد للتجارة" autoFocus /></Field>
        <Field label="مسؤول التواصل"><input name="contactName" required placeholder="الاسم والمسمى" /></Field>
        <Field label="النشاط"><select name="segment" defaultValue="خدمات"><option>خدمات</option><option>مقاولات</option><option>تجارة جملة</option><option>تجزئة</option><option>صناعة</option><option>توريدات</option><option>استشارات</option><option>ضيافة</option><option>اتصالات</option></select></Field>
        <Field label="جوال واتساب" hint="بالصيغة الدولية دون +"><input name="phone" inputMode="tel" required defaultValue="9665" dir="ltr" /></Field>
        <Field label="البريد الإلكتروني"><input name="email" type="email" required dir="ltr" placeholder="accounts@company.sa" /></Field>
        <Field label="الرقم الضريبي"><input name="taxNumber" inputMode="numeric" dir="ltr" placeholder="اختياري" /></Field>
        <Field label="ملاحظات دورة السداد" full><textarea name="notes" rows={3} placeholder="مثال: يحتاج أمر شراء، واعتماد الدفعات كل يوم أحد..." /></Field>
        <div className="form-note field-full"><Building2 size={17} /><span>يبدأ ملف السلوك محايداً. بعد أول سداد واستجابة تذكير، تتحدث القناة والساعة المقترحتان تلقائياً.</span></div>
        <div className="dialog-actions field-full"><button type="button" className="button button-secondary" onClick={onClose}>إلغاء</button><button className="button button-primary" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ العميل"}<Plus size={17} /></button></div>
      </form>
    </Dialog>
  );
}

export function InvoiceModal({ open, onClose, onSubmit, data }: { open: boolean; onClose: () => void; onSubmit: SubmitAction; data: Workspace }) {
  const [busy, setBusy] = useState(false);
  const nextNumber = useMemo(() => {
    const max = data.invoices.reduce((value, invoice) => Math.max(value, Number(invoice.number.match(/\d+/)?.[0] ?? 0)), 2400);
    return `INV-${max + 1}`;
  }, [data.invoices, open]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await onSubmit({ action: "createInvoice", ...Object.fromEntries(new FormData(event.currentTarget)) });
      onClose();
    } catch { /* Keep entered invoice data available after a validation error. */ }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onClose={onClose} title="إنشاء فاتورة مستحقة" eyebrow="ذمم جديدة" wide>
      <form onSubmit={submit} className="form-grid">
        <Field label="العميل" full><select name="customerId" required defaultValue=""><option value="" disabled>اختر العميل</option>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} — {customer.contactName}</option>)}</select></Field>
        <Field label="رقم الفاتورة"><input name="number" required defaultValue={nextNumber} dir="ltr" /></Field>
        <Field label="المبلغ شامل الضريبة"><div className="input-suffix"><input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" dir="ltr" /><span>ر.س</span></div></Field>
        <Field label="تاريخ الإصدار"><input name="issueDate" type="date" required defaultValue={isoDate(new Date())} dir="ltr" /></Field>
        <Field label="تاريخ الاستحقاق"><input name="dueDate" type="date" required defaultValue={isoDate(addDays(new Date(), 30))} dir="ltr" /></Field>
        <Field label="وصف الأعمال أو التوريد" full><input name="title" required placeholder="مثال: الدفعة الثانية من عقد التشغيل والصيانة" /></Field>
        <Field label="بيان الفاتورة وملاحظات المطابقة" full><textarea name="notes" rows={3} placeholder="رقم أمر الشراء، المستخلص، أو أي مستند يحتاجه العميل للسداد" /></Field>
        <div className="invoice-form-summary field-full"><span>بعد الحفظ</span><b>تدخل الفاتورة في أعمار الديون والتوقع النقدي</b><p>وعند اقتراب الاستحقاق يظهر تذكير ملائم لسلوك العميل تلقائياً.</p></div>
        <div className="dialog-actions field-full"><button type="button" className="button button-secondary" onClick={onClose}>إلغاء</button><button className="button button-primary" disabled={busy}>{busy ? "جارٍ الإنشاء…" : "إنشاء الفاتورة"}<ArrowLeft size={17} /></button></div>
      </form>
    </Dialog>
  );
}

function localDateTime() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export function PaymentModal({ open, onClose, onSubmit, data, onMatched }: {
  open: boolean;
  onClose: () => void;
  onSubmit: SubmitAction;
  data: Workspace;
  onMatched: (result: MatchResult) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await onSubmit({ action: "recordPayment", ...Object.fromEntries(new FormData(event.currentTarget)) });
      if (response.results) onMatched(response.results as MatchResult);
      onClose();
    } catch { /* Keep the payment form open so a rejected reference is not lost. */ }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onClose={onClose} title="تسجيل دفعة ومطابقتها" eyebrow="نقد وارد" wide>
      <form onSubmit={submit} className="form-grid">
        <Field label="المرجع البنكي"><input name="reference" required placeholder="TRF-905612" dir="ltr" autoFocus /></Field>
        <Field label="المبلغ الوارد"><div className="input-suffix"><input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" dir="ltr" /><span>ر.س</span></div></Field>
        <Field label="العميل" hint="اتركه غير محدد ليحاول النظام استنتاجه من البيان والمبلغ"><select name="customerId" defaultValue=""><option value="">غير محدد — مطابقة تلقائية</option>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></Field>
        <Field label="تاريخ ووقت الدفعة"><input name="paidAt" type="datetime-local" required defaultValue={localDateTime()} dir="ltr" /></Field>
        <Field label="طريقة الدفع"><select name="method"><option>تحويل بنكي</option><option>شبكة مدى</option><option>شيك</option><option>نقدي</option><option>شريك مدفوعات مرخّص</option></select></Field>
        <Field label="بيان الحوالة" full><textarea name="note" rows={3} placeholder="مثال: سداد INV-2404، أو حوالة واردة من مؤسسة آفاق التجارية" /></Field>
        <div className="matching-explainer field-full"><b>كيف تعمل المطابقة؟</b><ol><li>رقم الفاتورة في البيان أولاً</li><li>ثم تطابق فريد مع المتبقي</li><li>ثم التوزيع على الأقدم استحقاقاً</li></ol><span>أي رصيد زائد يبقى غير موزع ولا يُنسب لفاتورة بشكل افتراضي.</span></div>
        <div className="dialog-actions field-full"><button type="button" className="button button-secondary" onClick={onClose}>إلغاء</button><button className="button button-primary" disabled={busy}>{busy ? "جارٍ التسجيل والمطابقة…" : "تسجيل ومطابقة"}<Check size={17} /></button></div>
      </form>
    </Dialog>
  );
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { cells.push(cell.trim()); cell = ""; }
    else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

const headerAliases: Record<string, string> = {
  reference: "reference", "المرجع": "reference", "المرجع البنكي": "reference",
  amount: "amount", "المبلغ": "amount",
  paidAt: "paidAt", "التاريخ": "paidAt", "تاريخ الدفعة": "paidAt",
  customerName: "customerName", "customer:": "customerName", "العميل": "customerName", "اسم العميل": "customerName",
  method: "method", "طريقة الدفع": "method",
  note: "note", "البيان": "note", "الوصف": "note",
};

export function ImportModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: SubmitAction }) {
  const [raw, setRaw] = useState("reference,amount,paidAt,customerName,method,note\nTRF-NEW-001,19500,2026-01-15T11:30,مؤسسة آفاق التجارية,تحويل بنكي,دفعة على ملحق الأجهزة");
  const [busy, setBusy] = useState(false);
  const [outcomes, setOutcomes] = useState<ImportOutcome[]>([]);
  const parsed = useMemo(() => {
    const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) return { rows: [], errors: ["أضف سطر العناوين وصفاً واحداً على الأقل"] };
    const headers = parseCsvLine(lines[0]).map((header) => headerAliases[header.trim()] ?? header.trim());
    const errors: string[] = [];
    if (!headers.includes("reference") || !headers.includes("amount") || !headers.includes("paidAt")) errors.push("العناوين المطلوبة: reference, amount, paidAt");
    const rows = lines.slice(1).map((line, index) => {
      const cells = parseCsvLine(line);
      const row = Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex] ?? ""]));
      const value = Number(String(row.amount).replaceAll(",", ""));
      if (!row.reference) errors.push(`الصف ${index + 2}: المرجع مفقود`);
      if (!Number.isFinite(value) || value <= 0) errors.push(`الصف ${index + 2}: المبلغ غير صالح`);
      let paidAt = String(row.paidAt ?? "");
      if (/^\d{4}-\d{2}-\d{2}$/.test(paidAt)) paidAt += "T12:00";
      if (Number.isNaN(new Date(paidAt).getTime())) errors.push(`الصف ${index + 2}: التاريخ غير صالح`);
      return { reference: String(row.reference ?? ""), amount: value, paidAt, customerName: String(row.customerName ?? ""), method: String(row.method ?? "تحويل بنكي"), note: String(row.note ?? "") };
    });
    if (rows.length > 250) errors.push("الحد الأقصى 250 دفعة في كل عملية");
    return { rows, errors: [...new Set(errors)] };
  }, [raw]);

  async function importRows() {
    setBusy(true);
    try {
      const response = await onSubmit({ action: "importPayments", rows: parsed.rows });
      setOutcomes((response.results as ImportOutcome[]) ?? []);
    } catch { /* Row-level errors are returned; request-level errors stay visible in the toast. */ }
    finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onClose={onClose} title="استيراد كشف حساب بنكي" eyebrow="CSV → دفعات موزعة" wide>
      <div className="import-layout">
        <div className="import-main">
          <div className="import-toolbar"><label className="button button-secondary file-button"><Upload size={16} /> اختيار ملف CSV<input type="file" accept=".csv,text/csv" onChange={async (event) => { const file = event.target.files?.[0]; if (file) { setRaw(await file.text()); setOutcomes([]); } }} /></label><button className="text-button" onClick={() => downloadFile("wafeer-payments-template.csv", "reference,amount,paidAt,customerName,method,note\nTRF-001,1000,2026-01-15T11:30,اسم العميل,تحويل بنكي,بيان الحوالة")}><FileSpreadsheet size={16} /> تنزيل قالب صحيح</button></div>
          <Field label="أو الصق محتوى الكشف هنا" full><textarea className="csv-input" dir="ltr" rows={7} value={raw} onChange={(event) => { setRaw(event.target.value); setOutcomes([]); }} spellCheck={false} /></Field>
          {parsed.errors.length > 0 && <div className="validation-box"><b>راجع الملف قبل الاستيراد</b>{parsed.errors.slice(0, 5).map((error) => <span key={error}>{error}</span>)}</div>}
          <div className="import-preview-head"><b>معاينة {parsed.rows.length} دفعات</b><span>لن يُحفظ شيء حتى تضغط استيراد</span></div>
          <div className="table-scroll import-preview"><table><thead><tr><th>المرجع</th><th>العميل</th><th>المبلغ</th><th>التاريخ</th></tr></thead><tbody>{parsed.rows.slice(0, 5).map((row, index) => <tr key={`${row.reference}-${index}`}><td dir="ltr">{row.reference || "—"}</td><td>{row.customerName || "استنتاج تلقائي"}</td><td>{money(row.amount || 0)}</td><td dir="ltr">{row.paidAt}</td></tr>)}</tbody></table></div>
          {outcomes.length > 0 && <div className="import-outcomes"><b>نتيجة الاستيراد الفعلية</b>{outcomes.map((outcome, index) => <div key={`${outcome.reference}-${index}`} className={outcome.ok ? "outcome-success" : "outcome-error"}><span>{outcome.ok ? <Check size={15} /> : <X size={15} />}{outcome.reference}</span><p>{outcome.ok ? `${outcome.result?.strategy} · غير موزع ${money(outcome.result?.unallocated ?? 0)}` : outcome.error}</p></div>)}</div>}
        </div>
        <aside className="import-aside"><FileSpreadsheet size={26} /><h3>مطابقة قابلة للمراجعة</h3><p>تُحفظ كل دفعة بمرجع فريد. الصف المكرر يُرفض دون إيقاف بقية الصفوف.</p><ul><li>مطابقة الاسم داخل بيان الحوالة</li><li>دعم الدفعة المجمعة لأكثر من فاتورة</li><li>إبقاء الزائد غير موزع بوضوح</li></ul><div className="dialog-actions"><button className="button button-primary" disabled={busy || parsed.errors.length > 0 || !parsed.rows.length} onClick={importRows}>{busy ? "جارٍ الاستيراد…" : `استيراد ${parsed.rows.length} دفعات`}<ArrowLeft size={16} /></button><button className="button button-secondary" onClick={onClose}>إغلاق</button></div></aside>
      </div>
    </Dialog>
  );
}

export function ReminderModal({ plan, onClose, onSubmit, onNotice }: {
  plan: ReminderPlan | null;
  onClose: () => void;
  onSubmit: SubmitAction;
  onNotice: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [tone, setTone] = useState<Tone>("balanced");
  const [message, setMessage] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  useEffect(() => {
    if (!plan) return;
    setChannel(plan.channel);
    setTone(plan.tone);
    setMessage(plan.message);
    const date = new Date(plan.scheduledFor);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    setScheduledFor(date.toISOString().slice(0, 16));
  }, [plan]);
  if (!plan) return null;

  async function createReminder() {
    const response = await onSubmit({
      action: "createReminder",
      invoiceId: plan!.invoice.id,
      customerId: plan!.insight.customer.id,
      channel,
      tone,
      message,
      scheduledFor: new Date(scheduledFor).toISOString(),
    });
    return (response.results as { reminderId: number }).reminderId;
  }

  async function saveDraft() {
    setBusy(true);
    try { await createReminder(); onNotice("حُفظت الرسالة كمسودة في سجل الفاتورة"); onClose(); }
    catch { /* The draft remains editable when persistence fails. */ }
    finally { setBusy(false); }
  }

  async function openChannel() {
    const customer = plan!.insight.customer;
    const subject = `تذكير بالفاتورة ${plan!.invoice.number} — ${plan!.invoice.customerName}`;
    const url = channel === "whatsapp"
      ? `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`
      : `mailto:${customer.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setBusy(true);
    try {
      const reminderId = await createReminder();
      await onSubmit({ action: "markReminderSent", reminderId });
      onNotice(`طُلب فتح ${channel === "whatsapp" ? "واتساب" : "تطبيق البريد"} وسُجلت المحاولة. أكمل الإرسال بنفسك من القناة.`);
      onClose();
    } catch { /* The external channel may be open, but no successful log is claimed. */ }
    finally { setBusy(false); }
  }

  return (
    <Dialog open={Boolean(plan)} onClose={onClose} title={`تذكير ${plan.invoice.customerName}`} eyebrow={`${plan.invoice.number} · متبقٍ ${money(plan.invoice.outstanding)}`} wide>
      <div className="reminder-layout">
        <div className="reminder-editor">
          <div className="channel-switch"><button className={channel === "whatsapp" ? "active" : ""} onClick={() => setChannel("whatsapp")}><MessageCircle size={17} /> واتساب</button><button className={channel === "email" ? "active" : ""} onClick={() => setChannel("email")}><Mail size={17} /> بريد إلكتروني</button></div>
          <div className="form-grid compact-grid">
            <Field label="نبرة الرسالة"><select value={tone} onChange={(event) => { const next = event.target.value as Tone; setTone(next); setMessage(createReminderMessage(plan.invoice, plan.insight, planMessageSettings(plan), next)); }}><option value="gentle">ودّية</option><option value="balanced">متوازنة</option><option value="firm">حازمة ومهنية</option></select></Field>
            <Field label="الموعد المقترح"><input type="datetime-local" dir="ltr" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} /></Field>
            <Field label="نص الرسالة" full><textarea className="message-editor" rows={10} value={message} onChange={(event) => setMessage(event.target.value)} /></Field>
          </div>
          <div className="dialog-actions"><button className="button button-secondary" disabled={busy} onClick={saveDraft}>حفظ كمسودة</button><button className="button button-secondary" onClick={async () => { try { await navigator.clipboard.writeText(message); onNotice("نُسخ نص التذكير"); } catch { onNotice("تعذر النسخ التلقائي؛ يمكنك تحديد النص ونسخه يدوياً"); } }}><Clipboard size={16} /> نسخ</button><button className="button button-primary" disabled={busy || message.length < 15} onClick={openChannel}><Send size={16} />{busy ? "جارٍ التسجيل…" : `فتح ${channel === "whatsapp" ? "واتساب" : "البريد"} وتسجيل المحاولة`}</button></div>
        </div>
        <aside className="reminder-rationale"><span className="smart-icon"><MessageCircle size={20} /></span><h3>لماذا هذا التوقيت؟</h3><p>{plan.reason}</p><dl><div><dt>موثوقية السداد</dt><dd>{plan.insight.reliability}٪</dd></div><div><dt>متوسط التأخر</dt><dd>{Math.round(plan.insight.avgDelayDays)} أيام</dd></div><div><dt>السداد في الموعد</dt><dd>{Math.round(plan.insight.onTimeRate * 100)}٪</dd></div><div><dt>الاستحقاق</dt><dd>{shortDate(plan.invoice.dueDate)}</dd></div></dl><div className="channel-disclosure">لا يوجد مزود رسائل مربوط. وافر يفتح القناة بالنص الجاهز؛ أنت تراجع وترسل، ولا نسجل الرسالة كمُسلّمة.</div></aside>
      </div>
    </Dialog>
  );
}

function planMessageSettings(plan: ReminderPlan): Workspace["settings"] {
  return {
    id: 1,
    businessName: plan.message.match(/معك فريق (.*?)\./)?.[1] ?? "منشأتي",
    currency: "SAR",
    cashBalance: 0,
    monthlyCosts: 0,
    minimumCash: 0,
    reminderStartHour: 9,
    reminderEndHour: 18,
    maxRemindersPerWeek: 2,
    defaultTone: plan.tone,
    updatedAt: new Date().toISOString(),
  };
}
