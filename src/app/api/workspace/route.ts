import { and, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  customers,
  invoices,
  paymentAllocations,
  payments,
  reminders,
  workspaceSettings,
} from "@/db/schema";
import type { MatchResult, PaymentImportRow } from "@/lib/types";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

type Body = Record<string, unknown>;
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function text(value: unknown, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function amount(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replaceAll(",", ""));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error("أدخل مبلغاً صحيحاً أكبر من صفر");
  return Math.round(parsed * 100) / 100;
}

function id(value: unknown) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error("المعرّف المحدد غير صالح");
  return parsed;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[أإآ]/g, "ا").replace(/\s+/g, " ").trim();
}

async function allocateInTransaction(
  tx: DbTransaction,
  payment: { id: number; reference: string; amount: string; customerId: number | null; note: string },
  previouslyAllocated = 0,
): Promise<MatchResult> {
  const allInvoices = await tx.select().from(invoices);
  const allAllocations = await tx.select().from(paymentAllocations);
  const allCustomers = await tx.select().from(customers);
  const paidByInvoice = new Map<number, number>();
  allAllocations.forEach((allocation) => {
    paidByInvoice.set(allocation.invoiceId, (paidByInvoice.get(allocation.invoiceId) ?? 0) + Number(allocation.amount));
  });
  const candidates = allInvoices
    .map((invoice) => ({
      ...invoice,
      outstanding: Math.max(0, Number(invoice.amount) - (paidByInvoice.get(invoice.id) ?? 0)),
    }))
    .filter((invoice) => invoice.outstanding > 0.009);
  let customerId = payment.customerId;
  if (!customerId) {
    const note = normalize(`${payment.note} ${payment.reference}`);
    const matches = allCustomers.filter((customer) => note.includes(normalize(customer.name)));
    if (matches.length === 1) customerId = matches[0].id;
  }
  const scoped = customerId ? candidates.filter((invoice) => invoice.customerId === customerId) : candidates;
  const referenced = scoped.filter((invoice) =>
    normalize(`${payment.note} ${payment.reference}`).includes(normalize(invoice.number)),
  );
  let remaining = Math.max(0, Number(payment.amount) - previouslyAllocated);
  const originalRemaining = remaining;
  const made: MatchResult["allocations"] = [];
  let strategy = "لم تُوزع الدفعة؛ راجع العميل أو اربطها يدوياً";
  let plan: Array<(typeof scoped)[number]> = [];

  if (referenced.length) {
    plan = referenced;
    strategy = "مطابقة برقم الفاتورة المذكور في البيان";
  } else {
    const exact = scoped.filter((invoice) => Math.abs(invoice.outstanding - remaining) < 0.01);
    if (exact.length === 1) {
      plan = exact;
      strategy = "مطابقة دقيقة بالمبلغ المتبقي";
    } else if (customerId) {
      plan = [...scoped].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      strategy = "توزيع على فواتير العميل بدءاً بالأقدم استحقاقاً";
    } else {
      const globalExact = candidates.filter((invoice) => Math.abs(invoice.outstanding - remaining) < 0.01);
      if (globalExact.length === 1) {
        plan = globalExact;
        customerId = globalExact[0].customerId;
        strategy = "مطابقة فريدة بالمبلغ عبر جميع العملاء";
      }
    }
  }

  for (const invoice of plan) {
    if (remaining <= 0.009) break;
    const value = Math.min(remaining, invoice.outstanding);
    if (value <= 0) continue;
    await tx.insert(paymentAllocations).values({
      paymentId: payment.id,
      invoiceId: invoice.id,
      amount: value.toFixed(2),
    }).onConflictDoUpdate({
      target: [paymentAllocations.paymentId, paymentAllocations.invoiceId],
      set: { amount: sql`${paymentAllocations.amount} + excluded.amount` },
    });
    made.push({ invoiceId: invoice.id, invoiceNumber: invoice.number, amount: Math.round(value * 100) / 100 });
    remaining -= value;
  }
  if (customerId && customerId !== payment.customerId) {
    await tx.update(payments).set({ customerId }).where(eq(payments.id, payment.id));
  }
  if (originalRemaining > 0 && made.length === 0 && customerId && scoped.length === 0) {
    strategy = "تم ربط الدفعة بالعميل، ولا توجد فواتير مفتوحة له";
  }
  return {
    paymentId: payment.id,
    reference: payment.reference,
    amount: Number(payment.amount),
    allocated: Math.round((previouslyAllocated + originalRemaining - remaining) * 100) / 100,
    unallocated: Math.round(Math.max(0, remaining) * 100) / 100,
    allocations: made,
    strategy,
  };
}

async function recordAndMatch(input: {
  reference: string;
  amount: number;
  paidAt: string;
  customerId?: number | null;
  method?: string;
  source?: string;
  note?: string;
}) {
  if (!input.reference) throw new Error("المرجع البنكي مطلوب");
  if (input.amount <= 0) throw new Error("مبلغ الدفعة يجب أن يكون أكبر من صفر");
  const paidAt = new Date(input.paidAt);
  if (Number.isNaN(paidAt.getTime())) throw new Error("تاريخ الدفعة غير صالح");
  return db.transaction(async (tx) => {
    const [payment] = await tx
      .insert(payments)
      .values({
        reference: input.reference,
        customerId: input.customerId ?? null,
        amount: input.amount.toFixed(2),
        paidAt,
        method: input.method || "تحويل بنكي",
        source: input.source || "manual",
        note: input.note || "",
      })
      .returning();
    const result = await allocateInTransaction(tx, payment);
    if (payment.customerId || result.allocations.length) {
      const effectiveCustomerId = payment.customerId ?? (
        await tx.select({ customerId: payments.customerId }).from(payments).where(eq(payments.id, payment.id)).limit(1)
      )[0]?.customerId;
      if (effectiveCustomerId) {
        await tx
          .update(reminders)
          .set({ responseAt: paidAt, status: "responded" })
          .where(and(eq(reminders.customerId, effectiveCustomerId), isNull(reminders.responseAt), eq(reminders.status, "sent")));
      }
    }
    return result;
  });
}

async function createCustomer(body: Body) {
  const name = text(body.name);
  if (!name) throw new Error("اسم العميل مطلوب");
  await db.insert(customers).values({
    name,
    contactName: text(body.contactName, "مسؤول الحساب"),
    phone: text(body.phone).replace(/[^0-9+]/g, ""),
    email: text(body.email),
    segment: text(body.segment, "خدمات"),
    taxNumber: text(body.taxNumber),
    notes: text(body.notes),
  });
}

async function createInvoice(body: Body) {
  const number = text(body.number) || `INV-${Date.now().toString().slice(-7)}`;
  const title = text(body.title);
  if (!title) throw new Error("وصف الفاتورة مطلوب");
  const issueDate = text(body.issueDate);
  const dueDate = text(body.dueDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw new Error("تاريخا الإصدار والاستحقاق مطلوبان");
  }
  if (dueDate < issueDate) throw new Error("تاريخ الاستحقاق يجب أن يكون بعد الإصدار");
  const invoiceAmount = amount(body.amount);
  if (invoiceAmount <= 0) throw new Error("قيمة الفاتورة يجب أن تكون أكبر من صفر");
  await db.insert(invoices).values({
    number,
    customerId: id(body.customerId),
    title,
    amount: invoiceAmount.toFixed(2),
    issueDate,
    dueDate,
    notes: text(body.notes),
  });
}

export async function GET() {
  return NextResponse.json({ ok: true, workspace: await getWorkspace() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Body;
    const action = text(body.action);
    let results: unknown;

    if (action === "createCustomer") {
      await createCustomer(body);
    } else if (action === "createInvoice") {
      await createInvoice(body);
    } else if (action === "recordPayment") {
      results = await recordAndMatch({
        reference: text(body.reference),
        amount: amount(body.amount),
        paidAt: text(body.paidAt),
        customerId: body.customerId ? id(body.customerId) : null,
        method: text(body.method, "تحويل بنكي"),
        source: "manual",
        note: text(body.note),
      });
    } else if (action === "importPayments") {
      const rows = Array.isArray(body.rows) ? (body.rows as PaymentImportRow[]) : [];
      if (!rows.length || rows.length > 250) throw new Error("أدخل بين صف واحد و250 صفاً في كشف الحساب");
      const outcomes: Array<{ ok: boolean; reference: string; result?: MatchResult; error?: string }> = [];
      for (const row of rows) {
        try {
          const customerName = normalize(text(row.customerName));
          const matchedCustomer = customerName
            ? (await db.select().from(customers)).find((customer) => {
                const name = normalize(customer.name);
                return name.includes(customerName) || customerName.includes(name);
              })
            : undefined;
          const result = await recordAndMatch({
            reference: text(row.reference),
            amount: amount(row.amount),
            paidAt: text(row.paidAt),
            customerId: matchedCustomer?.id ?? null,
            method: text(row.method, "تحويل بنكي"),
            source: "bank_import",
            note: text(row.note, customerName ? `كشف بنكي — ${customerName}` : "كشف بنكي مستورد"),
          });
          outcomes.push({ ok: true, reference: row.reference, result });
        } catch (error) {
          outcomes.push({
            ok: false,
            reference: text(row.reference, "صف بدون مرجع"),
            error: error instanceof Error ? error.message : "تعذر استيراد الصف",
          });
        }
      }
      results = outcomes;
    } else if (action === "matchPayment") {
      const paymentId = id(body.paymentId);
      results = await db.transaction(async (tx) => {
        const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
        if (!payment) throw new Error("الدفعة غير موجودة");
        const allocations = await tx.select().from(paymentAllocations).where(eq(paymentAllocations.paymentId, paymentId));
        const allocated = allocations.reduce((sum, allocation) => sum + Number(allocation.amount), 0);
        return allocateInTransaction(tx, payment, allocated);
      });
    } else if (action === "manualAllocate") {
      results = await db.transaction(async (tx) => {
        const paymentId = id(body.paymentId);
        const invoiceId = id(body.invoiceId);
        const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
        const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
        if (!payment || !invoice) throw new Error("الدفعة أو الفاتورة غير موجودة");
        if (payment.customerId && payment.customerId !== invoice.customerId) throw new Error("لا يمكن ربط دفعة عميل بفاتورة عميل آخر");
        const existing = await tx.select().from(paymentAllocations);
        const paymentAllocated = existing.filter((item) => item.paymentId === paymentId).reduce((sum, item) => sum + Number(item.amount), 0);
        const invoiceAllocated = existing.filter((item) => item.invoiceId === invoiceId).reduce((sum, item) => sum + Number(item.amount), 0);
        const paymentRemaining = Math.max(0, Number(payment.amount) - paymentAllocated);
        const invoiceRemaining = Math.max(0, Number(invoice.amount) - invoiceAllocated);
        const value = amount(body.amount);
        if (value <= 0 || value > paymentRemaining + 0.009) throw new Error(`المبلغ يتجاوز غير الموزع من الدفعة (${paymentRemaining.toFixed(2)})`);
        if (value > invoiceRemaining + 0.009) throw new Error(`المبلغ يتجاوز المتبقي من الفاتورة (${invoiceRemaining.toFixed(2)})`);
        await tx.insert(paymentAllocations).values({ paymentId, invoiceId, amount: value.toFixed(2) }).onConflictDoUpdate({
          target: [paymentAllocations.paymentId, paymentAllocations.invoiceId],
          set: { amount: sql`${paymentAllocations.amount} + excluded.amount` },
        });
        if (!payment.customerId) await tx.update(payments).set({ customerId: invoice.customerId }).where(eq(payments.id, paymentId));
        return {
          paymentId,
          reference: payment.reference,
          amount: Number(payment.amount),
          allocated: paymentAllocated + value,
          unallocated: Math.max(0, paymentRemaining - value),
          allocations: [{ invoiceId, invoiceNumber: invoice.number, amount: value }],
          strategy: "ربط يدوي راجعه المستخدم",
        } satisfies MatchResult;
      });
    } else if (action === "createReminder") {
      const channel = text(body.channel);
      const tone = text(body.tone);
      if (!['whatsapp', 'email'].includes(channel)) throw new Error("قناة التذكير غير صالحة");
      const message = text(body.message);
      if (message.length < 15) throw new Error("نص الرسالة قصير جداً");
      const scheduledFor = new Date(text(body.scheduledFor));
      if (Number.isNaN(scheduledFor.getTime())) throw new Error("موعد التذكير غير صالح");
      const [reminder] = await db.insert(reminders).values({
        invoiceId: id(body.invoiceId),
        customerId: id(body.customerId),
        channel,
        tone,
        message,
        scheduledFor,
        status: "draft",
      }).returning();
      results = { reminderId: reminder.id };
    } else if (action === "markReminderSent") {
      const reminderId = id(body.reminderId);
      await db.update(reminders).set({ status: "sent", sentAt: new Date() }).where(eq(reminders.id, reminderId));
    } else if (action === "markReminderResponse") {
      const reminderId = id(body.reminderId);
      await db.update(reminders).set({ status: "responded", responseAt: new Date() }).where(eq(reminders.id, reminderId));
    } else if (action === "saveSettings") {
      const start = Math.round(amount(body.reminderStartHour));
      const end = Math.round(amount(body.reminderEndHour));
      if (start < 0 || end > 23 || start >= end) throw new Error("نطاق ساعات التواصل غير صالح");
      const tone = text(body.defaultTone);
      if (!["gentle", "balanced", "firm"].includes(tone)) throw new Error("نبرة التذكير غير صالحة");
      await db.update(workspaceSettings).set({
        businessName: text(body.businessName, "منشأتي"),
        cashBalance: amount(body.cashBalance).toFixed(2),
        monthlyCosts: amount(body.monthlyCosts).toFixed(2),
        minimumCash: amount(body.minimumCash).toFixed(2),
        reminderStartHour: start,
        reminderEndHour: end,
        maxRemindersPerWeek: Math.min(4, Math.max(1, Math.round(amount(body.maxRemindersPerWeek)))),
        defaultTone: tone,
        updatedAt: new Date(),
      }).where(eq(workspaceSettings.id, 1));
    } else {
      throw new Error("الإجراء المطلوب غير معروف");
    }

    return NextResponse.json({ ok: true, workspace: await getWorkspace(), results });
  } catch (error) {
    const databaseError = error as { code?: string };
    const message = databaseError.code === "23505"
      ? "المرجع أو رقم الفاتورة مستخدم مسبقاً"
      : error instanceof Error
        ? error.message
        : "تعذر تنفيذ العملية";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
