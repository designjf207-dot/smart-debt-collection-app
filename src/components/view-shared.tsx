"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Inbox } from "lucide-react";
import type { InvoiceStatus, ReminderPlan } from "@/lib/analytics";
import { money } from "@/lib/format";
import type { MatchResult, Workspace, WorkspaceResponse } from "@/lib/types";

export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved !== null) setValue(JSON.parse(saved) as T);
    } catch { /* Keep the working default when storage is unavailable. */ }
  }, [key]);
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
  }, [key, value]);
  return [value, setValue] as const;
}

export type ViewKey = "overview" | "invoices" | "payments" | "customers" | "intelligence" | "reports" | "settings";

export interface ViewActions {
  data: Workspace;
  onNewInvoice: () => void;
  onNewCustomer: () => void;
  onNewPayment: () => void;
  onImport: () => void;
  onReminder: (plan: ReminderPlan) => void;
  onMatch: (paymentId: number) => Promise<void>;
  onSubmit: (payload: Record<string, unknown>) => Promise<WorkspaceResponse>;
  onNotify: (message: string) => void;
  onNavigate: (view: ViewKey) => void;
  lastMatch: MatchResult | null;
}

export const statusLabels: Record<InvoiceStatus, string> = {
  paid: "مدفوعة",
  overdue: "متأخرة",
  partial: "جزئية",
  open: "مفتوحة",
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={`status-badge status-${status}`}><i />{statusLabels[status]}</span>;
}

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduceMotion = useReducedMotion();
  return <motion.div className={className} initial={reduceMotion ? false : { opacity: 0, y: 32, scale: 0.985 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true, amount: 0.08 }} transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}>{children}</motion.div>;
}

export function ViewHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return <div className="view-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="view-actions">{actions}</div>}</div>;
}

export function MetricCard({ label, value, note, icon, tone = "default", children }: { label: string; value: string; note: string; icon: ReactNode; tone?: string; children?: ReactNode }) {
  return <div className={`metric-card metric-${tone}`}><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><p>{note}</p>{children}</div>;
}

export function PanelHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="panel-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}

export function EmptyState({ title, description, action, onAction }: { title: string; description: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><Inbox size={28} /><h3>{title}</h3><p>{description}</p>{action && <button className="button button-secondary" onClick={onAction}>{action}<ArrowLeft size={15} /></button>}</div>;
}

export function MatchBanner({ result, onClose }: { result: MatchResult; onClose: () => void }) {
  return <div className="match-banner"><div><span>اكتملت المطابقة</span><h3>{result.reference} · {money(result.amount)}</h3><p>{result.strategy}. وُزع {money(result.allocated)}، والمتبقي غير الموزع {money(result.unallocated)}.</p></div><div className="match-allocations">{result.allocations.map((item) => <span key={item.invoiceId}>{item.invoiceNumber}: {money(item.amount)}</span>)}{!result.allocations.length && <span>بحاجة إلى مراجعة يدوية</span>}</div><button onClick={onClose} aria-label="إغلاق النتيجة">×</button></div>;
}

export function printDocument(title: string, body: string) {
  const popup = window.open("", "_blank", "width=960,height=760");
  if (!popup) return false;
  popup.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Tahoma,Arial,sans-serif;color:#17201e;padding:40px;max-width:850px;margin:auto}header{display:flex;justify-content:space-between;border-bottom:3px solid #17201e;padding-bottom:24px}h1{font-size:28px}h2{font-size:18px;margin-top:32px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{text-align:right;padding:12px 8px;border-bottom:1px solid #d9ddd8}th{background:#f1f3ed}.total{font-size:24px;font-weight:bold}.muted{color:#66716c;font-size:13px}.note{background:#f4f5ef;padding:18px;margin-top:24px}@media print{body{padding:0}}</style></head><body>${body}<script>window.onload=()=>window.print()<\/script></body></html>`);
  popup.document.close();
  return true;
}
