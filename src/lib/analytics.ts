import { addDays, clamp } from "@/lib/format";
import type { Channel, Customer, Invoice, Reminder, Settings, Tone, Workspace } from "@/lib/types";

export type InvoiceStatus = "paid" | "overdue" | "partial" | "open";

export interface InvoiceView extends Invoice {
  customerName: string;
  paid: number;
  outstanding: number;
  status: InvoiceStatus;
  daysOverdue: number;
}

export interface CustomerInsight {
  customer: Customer;
  invoiceCount: number;
  outstanding: number;
  paidInvoiceCount: number;
  onTimeRate: number;
  avgDelayDays: number;
  reliability: number;
  preferredChannel: Channel;
  preferredHour: number;
  channelEvidence: string;
  lastPaymentAt: string | null;
  lastReminderAt: string | null;
  risk: "low" | "medium" | "high";
}

export interface ReminderPlan {
  invoice: InvoiceView;
  insight: CustomerInsight;
  channel: Channel;
  tone: Tone;
  scheduledFor: Date;
  ready: boolean;
  priority: number;
  reason: string;
  message: string;
}

export interface ForecastPoint {
  week: number;
  start: Date;
  end: Date;
  opening: number;
  inflow: number;
  outflow: number;
  closing: number;
  deficit: number;
  invoiceCount: number;
}

const DAY = 86_400_000;

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function dateOnly(value: string) {
  return new Date(`${value}T12:00:00`);
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function buildInvoiceViews(data: Workspace, asOf = new Date()): InvoiceView[] {
  const today = startOfDay(asOf).getTime();
  return data.invoices
    .map((invoice) => {
      const paid = round2(
        data.allocations
          .filter((allocation) => allocation.invoiceId === invoice.id)
          .reduce((sum, allocation) => sum + allocation.amount, 0),
      );
      const outstanding = round2(Math.max(0, invoice.amount - paid));
      const daysOverdue = Math.max(0, Math.floor((today - startOfDay(dateOnly(invoice.dueDate)).getTime()) / DAY));
      const status: InvoiceStatus =
        outstanding <= 0.009 ? "paid" : daysOverdue > 0 ? "overdue" : paid > 0 ? "partial" : "open";
      return {
        ...invoice,
        customerName: data.customers.find((customer) => customer.id === invoice.customerId)?.name ?? "عميل غير معروف",
        paid,
        outstanding,
        status,
        daysOverdue,
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function buildCustomerInsights(data: Workspace, invoices = buildInvoiceViews(data)): CustomerInsight[] {
  return data.customers.map((customer) => {
    const customerInvoices = invoices.filter((invoice) => invoice.customerId === customer.id);
    const settled = customerInvoices
      .filter((invoice) => invoice.status === "paid")
      .map((invoice) => {
        const paymentIds = data.allocations
          .filter((allocation) => allocation.invoiceId === invoice.id)
          .map((allocation) => allocation.paymentId);
        const dates = data.payments.filter((payment) => paymentIds.includes(payment.id)).map((payment) => payment.paidAt);
        const settledAt = dates.sort().at(-1);
        if (!settledAt) return null;
        return Math.round((new Date(settledAt).getTime() - dateOnly(invoice.dueDate).getTime()) / DAY);
      })
      .filter((days): days is number => days !== null);
    const onTimeRate = settled.length ? settled.filter((days) => days <= 2).length / settled.length : 0.55;
    const avgDelayDays = settled.length ? settled.reduce((sum, days) => sum + days, 0) / settled.length : 3;
    const customerReminders = data.reminders.filter(
      (reminder) => reminder.customerId === customer.id && (reminder.status === "sent" || reminder.status === "responded"),
    );
    const channelScores = (["whatsapp", "email"] as Channel[]).map((channel) => {
      const sent = customerReminders.filter((reminder) => reminder.channel === channel);
      const responses = sent.filter((reminder) => reminder.responseAt).length;
      return { channel, sent: sent.length, responses, score: sent.length ? responses / sent.length : -1 };
    });
    const bestChannel = [...channelScores].sort((a, b) => b.score - a.score || b.sent - a.sent)[0];
    const customerPayments = data.payments.filter((payment) => payment.customerId === customer.id);
    const paymentHours = customerPayments
      .map((payment) => (new Date(payment.paidAt).getUTCHours() + 3) % 24)
      .filter((hour) => hour >= 7 && hour <= 22)
      .sort((a, b) => a - b);
    const preferredHour = paymentHours.length ? paymentHours[Math.floor(paymentHours.length / 2)] : 10;
    const outstanding = customerInvoices.reduce((sum, invoice) => sum + invoice.outstanding, 0);
    const reliability = Math.round(clamp(48 + onTimeRate * 48 - Math.max(0, avgDelayDays) * 1.5, 12, 98));
    const lastReminderAt = customerReminders.map((reminder) => reminder.sentAt).filter(Boolean).sort().at(-1) ?? null;
    return {
      customer,
      invoiceCount: customerInvoices.length,
      paidInvoiceCount: settled.length,
      outstanding,
      onTimeRate,
      avgDelayDays,
      reliability,
      preferredChannel: bestChannel?.score >= 0 ? bestChannel.channel : "whatsapp",
      preferredHour,
      channelEvidence: bestChannel?.sent
        ? `${bestChannel.responses} استجابات من ${bestChannel.sent} محاولات عبر ${bestChannel.channel === "whatsapp" ? "واتساب" : "البريد"}`
        : "لا يوجد سجل كافٍ؛ نبدأ بواتساب ونحدّث التوصية مع كل استجابة",
      lastPaymentAt: customerPayments.map((payment) => payment.paidAt).sort().at(-1) ?? null,
      lastReminderAt,
      risk: reliability >= 75 ? "low" : reliability >= 50 ? "medium" : "high",
    };
  });
}

function chooseTone(insight: CustomerInsight, daysOverdue: number, settings: Settings): Tone {
  if (daysOverdue > 30 || insight.risk === "high") return "firm";
  if (daysOverdue > 7) return settings.defaultTone === "gentle" ? "balanced" : settings.defaultTone;
  return insight.reliability >= 75 ? "gentle" : "balanced";
}

export function createReminderMessage(
  invoice: InvoiceView,
  insight: CustomerInsight,
  settings: Settings,
  tone: Tone,
) {
  const amount = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 }).format(invoice.outstanding);
  const due = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { day: "numeric", month: "long" }).format(
    dateOnly(invoice.dueDate),
  );
  const name = insight.customer.contactName || insight.customer.name;
  const opening = `مرحباً ${name}، معك فريق ${settings.businessName}.`;
  if (tone === "firm") {
    return `${opening}\nنود تسوية الفاتورة ${invoice.number} بمبلغ ${amount} ر.س، وقد مضى على استحقاقها ${invoice.daysOverdue} يوماً. نرجو تأكيد موعد السداد اليوم أو مشاركة أي ملاحظة تعيق الإغلاق، حتى نحدّث الحساب ونتجنب تصعيد المتابعة. شكراً لتعاونكم.`;
  }
  if (tone === "gentle") {
    return `${opening}\nنأمل أن تكون الأمور على ما يرام. تذكير ودّي بشأن الفاتورة ${invoice.number} بقيمة ${amount} ر.س${invoice.daysOverdue > 0 ? `، وكان موعد استحقاقها ${due}` : ` المستحقة في ${due}`}. إذا تم السداد فتجاهل الرسالة، وإن احتجتم أي مستند أو ترتيب للسداد يسعدني مساعدتكم.`;
  }
  return `${opening}\nتذكير بسداد المتبقي من الفاتورة ${invoice.number}: ${amount} ر.س، وتاريخ الاستحقاق ${due}. هل يمكنكم تأكيد تاريخ التحويل المتوقع؟ إذا كان هناك اعتراض أو مستند ناقص، أرسله لي لنعالجه مباشرة. شكراً لكم.`;
}

function nextAllowedTime(date: Date, preferredHour: number, settings: Settings) {
  const next = new Date(date);
  const hour = clamp(Math.round(preferredHour), settings.reminderStartHour, settings.reminderEndHour);
  next.setMinutes(0, 0, 0);
  if (next.getHours() >= settings.reminderEndHour || next.getHours() < hour) next.setHours(hour);
  if (next.getTime() < date.getTime()) next.setDate(next.getDate() + 1);
  if (next.getDay() === 5) next.setDate(next.getDate() + 1);
  next.setHours(hour, 0, 0, 0);
  return next;
}

export function buildReminderPlans(data: Workspace, asOf = new Date()): ReminderPlan[] {
  const invoices = buildInvoiceViews(data, asOf);
  const insights = buildCustomerInsights(data, invoices);
  return invoices
    .filter((invoice) => {
      const daysToDue = Math.ceil((dateOnly(invoice.dueDate).getTime() - startOfDay(asOf).getTime()) / DAY);
      return invoice.outstanding > 0 && (invoice.daysOverdue > 0 || daysToDue <= 10);
    })
    .map((invoice) => {
      const insight = insights.find((item) => item.customer.id === invoice.customerId)!;
      const tone = chooseTone(insight, invoice.daysOverdue, data.settings);
      const lastSent = insight.lastReminderAt ? new Date(insight.lastReminderAt) : null;
      const minGapDays = Math.max(2, Math.ceil(7 / data.settings.maxRemindersPerWeek));
      const earliest = lastSent ? addDays(lastSent, minGapDays) : asOf;
      const scheduledFor = nextAllowedTime(earliest > asOf ? earliest : asOf, insight.preferredHour, data.settings);
      const priority = Math.round(
        clamp(invoice.daysOverdue * 2 + invoice.outstanding / 5000 + (100 - insight.reliability) / 5, 1, 100),
      );
      const channelName = insight.preferredChannel === "whatsapp" ? "واتساب" : "البريد";
      const reason = lastSent && scheduledFor.getTime() > asOf.getTime() + 60_000
        ? `مهلة احترام العميل: آخر تواصل منذ ${Math.max(1, Math.floor((asOf.getTime() - lastSent.getTime()) / DAY))} أيام؛ الحد الأقصى ${data.settings.maxRemindersPerWeek} تذكيرين أسبوعياً.`
        : scheduledFor.getHours() === insight.preferredHour
          ? `${channelName} هو الأفضل وفق السجل، والساعة ${insight.preferredHour}:00 الأقرب لمواعيد مدفوعاته السابقة. متوسط التأخر ${Math.round(insight.avgDelayDays)} أيام.`
          : `${channelName} هو الأفضل وفق السجل، وموعد السداد المعتاد قرب ${insight.preferredHour}:00؛ حان وقت المتابعة الآن ضمن ساعات العمل. متوسط التأخر ${Math.round(insight.avgDelayDays)} أيام.`;
      return {
        invoice,
        insight,
        channel: insight.preferredChannel,
        tone,
        scheduledFor,
        ready: scheduledFor.getTime() <= asOf.getTime() + 60_000,
        priority,
        reason,
        message: createReminderMessage(invoice, insight, data.settings, tone),
      };
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || b.priority - a.priority);
}

export function buildForecast(
  data: Workspace,
  collectionBoost = 0,
  costChange = 0,
  asOf = new Date(),
): ForecastPoint[] {
  const invoices = buildInvoiceViews(data, asOf);
  const insights = buildCustomerInsights(data, invoices);
  const start = startOfDay(asOf);
  const weeks: ForecastPoint[] = [];
  let cash = data.settings.cashBalance;
  for (let week = 0; week < 12; week += 1) {
    const weekStart = addDays(start, week * 7);
    const weekEnd = addDays(start, (week + 1) * 7);
    let inflow = 0;
    let invoiceCount = 0;
    invoices
      .filter((invoice) => invoice.outstanding > 0)
      .forEach((invoice) => {
        const insight = insights.find((item) => item.customer.id === invoice.customerId);
        const delay = Math.max(0, Math.round(insight?.avgDelayDays ?? 3));
        const learnedDate = addDays(dateOnly(invoice.dueDate), delay);
        const expectedDate = invoice.status === "overdue"
          ? addDays(start, clamp(Math.ceil(delay / 2), 2, 21))
          : learnedDate < start
            ? addDays(start, 3)
            : learnedDate;
        if (expectedDate >= weekStart && expectedDate < weekEnd) {
          const baseProbability = clamp(0.35 + (insight?.onTimeRate ?? 0.55) * 0.55 - invoice.daysOverdue * 0.003, 0.2, 0.94);
          const probability = clamp(baseProbability + collectionBoost / 100, 0.1, 0.99);
          inflow += invoice.outstanding * probability;
          invoiceCount += 1;
        }
      });
    const outflow = (data.settings.monthlyCosts * (1 + costChange / 100) * 7) / 30.4375;
    const opening = cash;
    cash = round2(cash + inflow - outflow);
    weeks.push({
      week: week + 1,
      start: weekStart,
      end: weekEnd,
      opening: round2(opening),
      inflow: round2(inflow),
      outflow: round2(outflow),
      closing: cash,
      deficit: round2(Math.max(0, data.settings.minimumCash - cash)),
      invoiceCount,
    });
  }
  return weeks;
}

export function agingBuckets(invoices: InvoiceView[]) {
  const buckets = [
    { key: "current", label: "لم تستحق", min: -Infinity, max: 0, amount: 0, count: 0 },
    { key: "1-30", label: "1–30 يوماً", min: 1, max: 30, amount: 0, count: 0 },
    { key: "31-60", label: "31–60 يوماً", min: 31, max: 60, amount: 0, count: 0 },
    { key: "61-90", label: "61–90 يوماً", min: 61, max: 90, amount: 0, count: 0 },
    { key: "90+", label: "أكثر من 90", min: 91, max: Infinity, amount: 0, count: 0 },
  ];
  invoices.filter((invoice) => invoice.outstanding > 0).forEach((invoice) => {
    const bucket = buckets.find((item) => invoice.daysOverdue >= item.min && invoice.daysOverdue <= item.max);
    if (bucket) {
      bucket.amount += invoice.outstanding;
      bucket.count += 1;
    }
  });
  return buckets.map((bucket) => ({ ...bucket, amount: round2(bucket.amount) }));
}

export function cashSummary(data: Workspace) {
  const invoices = buildInvoiceViews(data);
  const outstanding = invoices.reduce((sum, invoice) => sum + invoice.outstanding, 0);
  const overdue = invoices.filter((invoice) => invoice.status === "overdue").reduce((sum, invoice) => sum + invoice.outstanding, 0);
  const collected = data.payments.reduce((sum, payment) => sum + payment.amount, 0);
  const allocated = data.allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
  const dueSoon = invoices.filter((invoice) => {
    const days = Math.ceil((dateOnly(invoice.dueDate).getTime() - startOfDay(new Date()).getTime()) / DAY);
    return invoice.outstanding > 0 && days >= 0 && days <= 7;
  }).reduce((sum, invoice) => sum + invoice.outstanding, 0);
  return { outstanding, overdue, collected, allocated, unallocated: collected - allocated, dueSoon };
}

export function paymentAllocated(data: Workspace, paymentId: number) {
  return data.allocations.filter((item) => item.paymentId === paymentId).reduce((sum, item) => sum + item.amount, 0);
}

export function remindersForInvoice(reminders: Reminder[], invoiceId: number) {
  return reminders.filter((reminder) => reminder.invoiceId === invoiceId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
