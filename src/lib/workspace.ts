import "server-only";

import { asc, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  customers,
  invoices,
  paymentAllocations,
  payments,
  reminders,
  workspaceSettings,
} from "@/db/schema";
import type { Settings, Tone, Workspace } from "@/lib/types";

function dateOffset(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function timeOffset(days: number, riyadhHour = 11) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours((riyadhHour - 3 + 24) % 24, 15, 0, 0);
  return date;
}

async function seedWorkspace() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(719304)`);
    await tx
      .insert(workspaceSettings)
      .values({
        id: 1,
        businessName: "مؤسسة مدى للأعمال",
        cashBalance: "165000",
        monthlyCosts: "92000",
        minimumCash: "60000",
        reminderStartHour: 9,
        reminderEndHour: 18,
        maxRemindersPerWeek: 2,
        defaultTone: "balanced",
      })
      .onConflictDoNothing();

    const existing = await tx.select({ id: customers.id }).from(customers).limit(1);
    if (existing.length) return;

    const customerRows = await tx
      .insert(customers)
      .values([
        { name: "شركة الرواد للمقاولات", contactName: "م. خالد العتيبي", phone: "966501112233", email: "accounts@alrowad-contracting.sa", segment: "مقاولات", taxNumber: "310145879600003", notes: "اعتماد الدفعات يمر بإدارة المشاريع ثم الحسابات." },
        { name: "مؤسسة آفاق التجارية", contactName: "سارة القحطاني", phone: "966502223344", email: "finance@afaq-trading.sa", segment: "تجارة جملة", taxNumber: "310778451200003", notes: "تفضّل ملخصاً واحداً لكل الفواتير المفتوحة." },
        { name: "مصنع مدار للصناعات", contactName: "عبدالله الحربي", phone: "966503334455", email: "ap@madar-industrial.sa", segment: "صناعة", taxNumber: "311020458700003", notes: "دفعات كبيرة وتحتاج مطابقة أمر الشراء قبل التحويل." },
        { name: "شركة لمسة للتصميم", contactName: "نورة السالم", phone: "966504445566", email: "hello@lamsa.design", segment: "خدمات إبداعية", taxNumber: "310998421500003", notes: "عميل ملتزم، يرد عادة في نفس اليوم." },
        { name: "مؤسسة سنام للتوريدات", contactName: "فهد الدوسري", phone: "966505556677", email: "payments@sanam.sa", segment: "توريدات", taxNumber: "310634782100003", notes: "يحتاج تذكيراً قبل اجتماع اعتماد المدفوعات الأسبوعي." },
        { name: "متاجر وفرة", contactName: "ريم الشهري", phone: "966506667788", email: "finance@wafra-retail.sa", segment: "تجزئة", taxNumber: "310885412600003", notes: "تسدد أحياناً دفعة مجمعة لأكثر من فرع." },
        { name: "شركة أثير للاتصالات", contactName: "تركي المطيري", phone: "966507778899", email: "vendors@atheer.sa", segment: "اتصالات", taxNumber: "310442785300003", notes: "دورة سداد شهرية؛ لا ترسل تذكيراً في عطلة الأسبوع." },
        { name: "مجموعة واحة الضيافة", contactName: "ليان الغامدي", phone: "966508889900", email: "accounts@waha-hospitality.sa", segment: "ضيافة", taxNumber: "310771458200003", notes: "الفواتير التشغيلية تحتاج موافقة مدير المنشأة." },
        { name: "مكتب نقطة للاستشارات", contactName: "د. ماجد الزهراني", phone: "966509990011", email: "admin@nuqta.sa", segment: "استشارات", taxNumber: "310225874100003", notes: "سداد إلكتروني سريع بعد استخدام رابط الحوالة البنكية." },
        { name: "مؤسسة بناء المستقبل", contactName: "سلطان الشمري", phone: "966500101202", email: "finance@binaa-future.sa", segment: "مقاولات", taxNumber: "310558964700003", notes: "تأخر متكرر بسبب مستخلصات المالك؛ التصعيد الهادئ أكثر فاعلية." },
      ])
      .returning({ id: customers.id });

    const invoiceSeed = [
      [0, "INV-2401", "مستخلص أعمال تأسيس المشروع", 84000, -48, "يشمل الأعمال المنجزة والمعتمدة حتى نهاية المرحلة الأولى."],
      [0, "INV-2402", "توريد وتركيب ألواح الواجهة", 32500, -12, "مرفق محضر الاستلام الابتدائي."],
      [1, "INV-2403", "توريد أجهزة نقاط البيع", 48600, -75, "طلب شراء PO-8831."],
      [1, "INV-2404", "ملحق أجهزة وملحقات تشغيل", 27500, 5, "شحنة الفرع الشمالي."],
      [2, "INV-2405", "عقد صيانة خط الإنتاج", 119000, -96, "الدفعة الأولى من عقد الصيانة السنوي."],
      [2, "INV-2406", "قطع غيار وحدات التبريد", 64000, -22, "أمر شراء PO-9018."],
      [3, "INV-2407", "تطوير الهوية الرقمية", 18500, -8, "الدفعة الختامية بعد اعتماد الدليل."],
      [3, "INV-2408", "إدارة المحتوى — الربع الحالي", 22800, 18, "اشتراك خدمات إبداعية لثلاثة أشهر."],
      [4, "INV-2409", "توريد مواد كهربائية", 76300, -34, "توريد دفعة المشروع الثاني."],
      [4, "INV-2410", "شحن عاجل ومواد إضافية", 29500, -4, "مطابق لمحضر الاستلام رقم 552."],
      [5, "INV-2411", "تجهيزات ثلاثة فروع", 43200, -58, "دفعة مجمعة قابلة للتوزيع على الفروع."],
      [5, "INV-2412", "رفوف وأنظمة عرض", 38900, 2, "فرع الرياض بارك والفرع الشمالي."],
      [6, "INV-2413", "ربط وتشغيل شبكات المواقع", 98000, -16, "يشمل 12 موقعاً ومحاضر الفحص."],
      [6, "INV-2414", "دعم فني خارج الضمان", 15600, 12, "ساعات دعم إضافية معتمدة."],
      [7, "INV-2415", "تجهيز قاعة المناسبات", 55700, -40, "المتبقي بعد دفعة الحجز."],
      [7, "INV-2416", "توريد مستلزمات تشغيلية", 31200, -3, "فاتورة شهرية قابلة للسداد مع المستخلص."],
      [8, "INV-2417", "دراسة جدوى التوسع", 17400, 25, "الدفعة الثانية عند التسليم النهائي."],
      [8, "INV-2418", "ورشة الحوكمة والتشغيل", 14200, -65, "تم تسليم الحقائب والتقارير."],
      [9, "INV-2419", "مستخلص أعمال التشطيبات", 88500, -28, "بانتظار اعتماد مستخلص المالك."],
      [9, "INV-2420", "أعمال إضافية بأمر تغيير", 24750, 7, "أمر التغيير VO-17 موقع من الطرفين."],
      [0, "INV-2421", "أعمال ترميم المستودع", 19300, -120, "أغلق المشروع واستلمت الأعمال."],
      [2, "INV-2422", "معايرة أجهزة القياس", 36200, -10, "شهادات المعايرة مرفقة بالفاتورة."],
    ] as const;

    const invoiceRows = await tx
      .insert(invoices)
      .values(
        invoiceSeed.map(([customerIndex, number, title, amount, dueOffset, notes]) => ({
          customerId: customerRows[customerIndex].id,
          number,
          title,
          amount: String(amount),
          issueDate: dateOffset(dueOffset - 30),
          dueDate: dateOffset(dueOffset),
          notes,
        })),
      )
      .returning({ id: invoices.id });

    const paymentSeed: Array<{
      reference: string;
      customer: number | null;
      amount: number;
      day: number;
      hour: number;
      method: string;
      source?: string;
      note: string;
      allocations: Array<[number, number]>;
    }> = [
      { reference: "TRF-884102", customer: 0, amount: 40000, day: -18, hour: 13, method: "تحويل بنكي", note: "دفعة أولى على مستخلص التأسيس", allocations: [[0, 40000]] },
      { reference: "TRF-879421", customer: 1, amount: 48600, day: -68, hour: 10, method: "تحويل بنكي", note: "سداد أمر الشراء PO-8831", allocations: [[2, 48600]] },
      { reference: "TRF-861220", customer: 2, amount: 70000, day: -52, hour: 15, method: "تحويل بنكي", note: "دفعة مجدولة من عقد الصيانة", allocations: [[4, 70000]] },
      { reference: "TRF-902184", customer: 3, amount: 18500, day: -5, hour: 11, method: "تحويل بنكي", note: "إغلاق مشروع الهوية", allocations: [[6, 18500]] },
      { reference: "TRF-903771", customer: 4, amount: 29500, day: -1, hour: 16, method: "تحويل بنكي", note: "سداد الشحنة العاجلة", allocations: [[9, 29500]] },
      { reference: "TRF-844115", customer: 5, amount: 60000, day: -28, hour: 12, method: "تحويل بنكي", note: "دفعة مجمعة موزعة على فاتورتين", allocations: [[10, 43200], [11, 16800]] },
      { reference: "TRF-899018", customer: 7, amount: 25700, day: -14, hour: 14, method: "تحويل بنكي", note: "دفعة على تجهيز القاعة", allocations: [[14, 25700]] },
      { reference: "TRF-811904", customer: 8, amount: 14200, day: -64, hour: 9, method: "تحويل بنكي", note: "سداد ورشة الحوكمة", allocations: [[17, 14200]] },
      { reference: "TRF-734412", customer: 0, amount: 19300, day: -100, hour: 13, method: "تحويل بنكي", note: "إغلاق أعمال المستودع", allocations: [[20, 19300]] },
      { reference: "TRF-905610", customer: 2, amount: 36200, day: -8, hour: 15, method: "تحويل بنكي", note: "سداد شهادات المعايرة", allocations: [[21, 36200]] },
      { reference: "PAY-101288", customer: 1, amount: 8000, day: -35, hour: 10, method: "شبكة مدى", source: "partner_import", note: "دفعة جزئية على الملحق", allocations: [[3, 8000]] },
      { reference: "TRF-889001", customer: 6, amount: 30000, day: -6, hour: 12, method: "تحويل بنكي", note: "دفعة أولى على ربط الشبكات", allocations: [[12, 30000]] },
      { reference: "TRF-906411", customer: null, amount: 15000, day: -1, hour: 17, method: "تحويل بنكي", source: "bank_import", note: "حوالة واردة — المرسل مؤسسة آفاق التجارية", allocations: [] },
    ];

    const paymentIds: number[] = [];
    for (const item of paymentSeed) {
      const [payment] = await tx
        .insert(payments)
        .values({
          reference: item.reference,
          customerId: item.customer === null ? null : customerRows[item.customer].id,
          amount: String(item.amount),
          paidAt: timeOffset(item.day, item.hour),
          method: item.method,
          source: item.source ?? "manual",
          note: item.note,
        })
        .returning({ id: payments.id });
      paymentIds.push(payment.id);
      if (item.allocations.length) {
        await tx.insert(paymentAllocations).values(
          item.allocations.map(([invoiceIndex, amount]) => ({
            paymentId: payment.id,
            invoiceId: invoiceRows[invoiceIndex].id,
            amount: String(amount),
          })),
        );
      }
    }

    const reminderSeed: Array<[number, number, "whatsapp" | "email", Tone, number, number, number | null]> = [
      [0, 0, "whatsapp", "balanced", -24, 13, -23],
      [0, 0, "email", "gentle", -34, 10, null],
      [2, 1, "email", "gentle", -80, 10, -79],
      [4, 2, "email", "balanced", -45, 15, -44],
      [4, 2, "whatsapp", "balanced", -58, 15, -56],
      [6, 3, "whatsapp", "gentle", -10, 11, -10],
      [8, 4, "whatsapp", "firm", -25, 16, null],
      [10, 5, "email", "balanced", -40, 12, -38],
      [12, 6, "email", "balanced", -14, 12, null],
      [14, 7, "whatsapp", "balanced", -20, 14, -18],
      [17, 8, "email", "gentle", -67, 9, -66],
      [18, 9, "whatsapp", "firm", -18, 10, -17],
      [18, 9, "email", "balanced", -11, 10, null],
    ];
    for (const [invoiceIndex, customerIndex, channel, tone, sentDay, sentHour, responseDay] of reminderSeed) {
      const invoice = invoiceSeed[invoiceIndex];
      await tx.insert(reminders).values({
        invoiceId: invoiceRows[invoiceIndex].id,
        customerId: customerRows[customerIndex].id,
        channel,
        tone,
        message: `تذكير بالفاتورة ${invoice[1]} بقيمة ${invoice[3]} ر.س. نرجو تأكيد موعد السداد أو مشاركة أي ملاحظات.`,
        status: responseDay === null ? "sent" : "responded",
        scheduledFor: timeOffset(sentDay, sentHour),
        sentAt: timeOffset(sentDay, sentHour),
        responseAt: responseDay === null ? null : timeOffset(responseDay, sentHour + 1),
      });
    }
  });
}

export async function getWorkspace(): Promise<Workspace> {
  await seedWorkspace();
  const [customerRows, invoiceRows, paymentRows, allocationRows, reminderRows, settingsRows] = await Promise.all([
    db.select().from(customers).orderBy(asc(customers.name)),
    db.select().from(invoices).orderBy(desc(invoices.createdAt)),
    db.select().from(payments).orderBy(desc(payments.paidAt)),
    db.select().from(paymentAllocations).orderBy(asc(paymentAllocations.id)),
    db.select().from(reminders).orderBy(desc(reminders.createdAt)),
    db.select().from(workspaceSettings).where(sql`${workspaceSettings.id} = 1`).limit(1),
  ]);
  const settings = settingsRows[0];
  if (!settings) throw new Error("Workspace settings could not be initialized");
  return {
    customers: customerRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    invoices: invoiceRows.map((row) => ({
      ...row,
      amount: Number(row.amount),
      createdAt: row.createdAt.toISOString(),
    })),
    payments: paymentRows.map((row) => ({
      ...row,
      amount: Number(row.amount),
      paidAt: row.paidAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
    allocations: allocationRows.map((row) => ({
      ...row,
      amount: Number(row.amount),
      createdAt: row.createdAt.toISOString(),
    })),
    reminders: reminderRows.map((row) => ({
      ...row,
      channel: row.channel as "whatsapp" | "email",
      tone: row.tone as Tone,
      status: row.status as "draft" | "sent" | "responded" | "skipped",
      scheduledFor: row.scheduledFor.toISOString(),
      sentAt: row.sentAt?.toISOString() ?? null,
      responseAt: row.responseAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    settings: {
      ...settings,
      cashBalance: Number(settings.cashBalance),
      monthlyCosts: Number(settings.monthlyCosts),
      minimumCash: Number(settings.minimumCash),
      defaultTone: settings.defaultTone as Settings["defaultTone"],
      updatedAt: settings.updatedAt.toISOString(),
    },
    generatedAt: new Date().toISOString(),
  };
}
