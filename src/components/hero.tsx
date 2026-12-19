"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowLeft, Check, Clock3, Sparkles, TrendingUp, WalletCards } from "lucide-react";
import { buildCustomerInsights, buildForecast, buildInvoiceViews, buildReminderPlans, cashSummary } from "@/lib/analytics";
import { dayMonth, money, numberFormat } from "@/lib/format";
import type { Workspace } from "@/lib/types";

export default function Hero({ data, onOpen, onForecast }: { data: Workspace; onOpen: () => void; onForecast: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const visualScale = useTransform(scrollYProgress, [0, 0.85], reduceMotion ? [1, 1] : [0.91, 1.04]);
  const visualRotate = useTransform(scrollYProgress, [0, 0.85], reduceMotion ? [0, 0] : [7, 0]);
  const visualY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -55]);
  const copyY = useTransform(scrollYProgress, [0, 0.8], reduceMotion ? [0, 0] : [0, -100]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0]);
  const summary = cashSummary(data);
  const invoices = buildInvoiceViews(data);
  const insights = buildCustomerInsights(data);
  const plans = buildReminderPlans(data);
  const forecast = buildForecast(data);
  const next30 = forecast.slice(0, 4).reduce((sum, week) => sum + week.inflow, 0);
  const urgent = invoices.filter((invoice) => invoice.status === "overdue").sort((a, b) => b.outstanding - a.outstanding).slice(0, 3);
  const bestPlan = plans.find((plan) => plan.ready) ?? plans[0];

  const entrance = (delay: number) => ({
    initial: reduceMotion ? false : { y: "110%" },
    animate: { y: 0 },
    transition: { duration: 0.85, delay, ease: [0.16, 1, 0.3, 1] as const },
  });

  return (
    <section ref={ref} className="hero-shell" aria-labelledby="hero-title">
      <div className="hero-grid" />
      <motion.div className="hero-orb hero-orb-one" animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: "linear" }} />
      <motion.div className="hero-orb hero-orb-two" animate={reduceMotion ? undefined : { rotate: -360 }} transition={{ duration: 55, repeat: Infinity, ease: "linear" }} />
      <header className="hero-nav">
        <button className="brand brand-on-dark" onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" })} aria-label="وافر — الصفحة الرئيسية">
          <span className="brand-mark"><span /><span /><span /></span>
          <span>وافر<span className="brand-dot">.</span></span>
        </button>
        <div className="hero-nav-center"><span className="live-dot" /> ذكاء تحصيل يحترم علاقتك بعميلك</div>
        <button className="hero-login" onClick={onOpen}>مساحة العمل <ArrowLeft size={16} /></button>
      </header>

      <div className="hero-layout">
        <motion.div className="hero-copy" style={{ y: copyY, opacity: copyOpacity }}>
          <motion.div className="eyebrow hero-eyebrow" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <Sparkles size={15} /> نظام ذمم وتحصيل للشركات الطموحة
          </motion.div>
          <h1 id="hero-title">
            <span className="line-mask"><motion.span {...entrance(0.08)}>لا تطارد المال.</motion.span></span>
            <span className="line-mask accent-line"><motion.span {...entrance(0.2)}>أدر لحظته.</motion.span></span>
          </h1>
          <motion.p className="hero-description" initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.7 }}>
            من الفاتورة إلى التحويل البنكي: سجّل مستحقاتك، افهم نمط سداد كل عميل، وذكّره في الوقت الذي يستجيب فيه — لا في كل وقت.
          </motion.p>
          <motion.div className="hero-actions" initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.68 }}>
            <button className="button button-lime button-large" onClick={onOpen}>ابدأ التحصيل الآن <ArrowLeft size={19} /></button>
            <button className="button button-ghost-dark button-large" onClick={onForecast}>استكشف التدفق المتوقع</button>
          </motion.div>
          <motion.div className="hero-proof" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            <span><Check size={14} /> مطابقة بنكية آلية</span>
            <span><Check size={14} /> توقيت مبني على السلوك</span>
            <span><Check size={14} /> تنبؤ 12 أسبوعاً</span>
          </motion.div>
        </motion.div>

        <motion.div className="hero-visual-wrap" style={{ scale: visualScale, rotateX: visualRotate, y: visualY }}>
          <motion.div className="hero-visual" initial={reduceMotion ? false : { opacity: 0, y: 70, rotateY: -5 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} transition={{ delay: 0.35, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}>
            <div className="visual-topbar">
              <div><span className="visual-mini-brand">وافر</span><span className="visual-breadcrumb">/ نظرة التحصيل</span></div>
              <span className="visual-period">آخر تحديث: الآن <span className="live-dot dark" /></span>
            </div>
            <div className="visual-body">
              <div className="visual-summary">
                <span className="visual-label">إجمالي المستحقات المفتوحة</span>
                <strong>{money(summary.outstanding)}</strong>
                <div className="visual-delta"><TrendingUp size={14} /> متوقع تحصيل {money(next30, true)} خلال 30 يوماً</div>
                <div className="visual-mini-stats">
                  <div><span>متأخر</span><b>{money(summary.overdue, true)}</b></div>
                  <div><span>يستحق قريباً</span><b>{money(summary.dueSoon, true)}</b></div>
                </div>
              </div>
              <div className="visual-ring-block">
                <CollectionRing collected={summary.allocated} total={summary.allocated + summary.outstanding} />
                <span>نسبة الإغلاق</span>
              </div>
            </div>
            <div className="visual-list-head"><span>أولوية المتابعة</span><span>المتبقي / الاستحقاق</span></div>
            <div className="visual-invoices">
              {urgent.map((invoice, index) => (
                <motion.div className="visual-invoice" key={invoice.id} initial={reduceMotion ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.85 + index * 0.12 }}>
                  <div className="invoice-monogram">{invoice.customerName.replace("شركة ", "").replace("مؤسسة ", "").slice(0, 1)}</div>
                  <div><b>{invoice.customerName}</b><span>{invoice.number} · {invoice.title}</span></div>
                  <div><b>{money(invoice.outstanding, true)}</b><span className="late-text">تأخر {numberFormat.format(invoice.daysOverdue)} يوماً</span></div>
                </motion.div>
              ))}
            </div>
            {bestPlan && (
              <motion.div className="visual-smart-tip" initial={reduceMotion ? false : { opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.2 }}>
                <span className="smart-icon"><Sparkles size={17} /></span>
                <div><b>توقيت مقترح، لا إزعاج إضافي</b><span>{bestPlan.insight.customer.name}: {bestPlan.channel === "whatsapp" ? "واتساب" : "بريد"} عند {bestPlan.scheduledFor.getHours()}:00 · موثوقية {bestPlan.insight.reliability}٪</span></div>
                <Clock3 size={18} />
              </motion.div>
            )}
          </motion.div>
          <motion.div className="floating-payment" animate={reduceMotion ? undefined : { y: [0, -8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}>
            <span><WalletCards size={19} /></span><div><small>تمت مطابقة دفعة</small><b>{money(data.payments[0]?.amount ?? 0)}</b></div><Check size={17} />
          </motion.div>
          <motion.div className="floating-client" animate={reduceMotion ? undefined : { y: [0, 7, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
            <span>سلوك العملاء</span><b>{numberFormat.format(insights.filter((item) => item.risk === "low").length)} عملاء منخفضي المخاطر</b>
          </motion.div>
        </motion.div>
      </div>
      <button className="scroll-cue" onClick={onOpen}><span>مرّر إلى مساحة العمل</span><ArrowDown size={16} /></button>
      <div className="hero-footnote"><span>الفوترة</span><i /><span>المطابقة</span><i /><span>التذكير الذكي</span><i /><span>التوقع النقدي</span><b>{dayMonth(new Date())}</b></div>
    </section>
  );
}

function CollectionRing({ collected, total }: { collected: number; total: number }) {
  const percent = total ? Math.round((collected / total) * 100) : 0;
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="collection-ring">
      <svg viewBox="0 0 110 110" role="img" aria-label={`نسبة الإغلاق ${percent} بالمئة`}>
        <circle cx="55" cy="55" r={radius} className="ring-track" />
        <motion.circle cx="55" cy="55" r={radius} className="ring-value" strokeDasharray={circumference} initial={{ strokeDashoffset: circumference }} animate={{ strokeDashoffset: circumference * (1 - percent / 100) }} transition={{ duration: 1.4, delay: 0.6 }} />
      </svg>
      <strong>{numberFormat.format(percent)}<small>٪</small></strong>
    </div>
  );
}
