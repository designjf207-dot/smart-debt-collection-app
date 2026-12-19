export type Channel = "whatsapp" | "email";
export type Tone = "gentle" | "balanced" | "firm";

export interface Customer {
  id: number;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  segment: string;
  taxNumber: string;
  notes: string;
  createdAt: string;
}

export interface Invoice {
  id: number;
  number: string;
  customerId: number;
  title: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  notes: string;
  createdAt: string;
}

export interface Payment {
  id: number;
  reference: string;
  customerId: number | null;
  amount: number;
  paidAt: string;
  method: string;
  source: string;
  note: string;
  createdAt: string;
}

export interface Allocation {
  id: number;
  paymentId: number;
  invoiceId: number;
  amount: number;
  createdAt: string;
}

export interface Reminder {
  id: number;
  invoiceId: number;
  customerId: number;
  channel: Channel;
  tone: Tone;
  message: string;
  status: "draft" | "sent" | "responded" | "skipped";
  scheduledFor: string;
  sentAt: string | null;
  responseAt: string | null;
  createdAt: string;
}

export interface Settings {
  id: number;
  businessName: string;
  currency: string;
  cashBalance: number;
  monthlyCosts: number;
  minimumCash: number;
  reminderStartHour: number;
  reminderEndHour: number;
  maxRemindersPerWeek: number;
  defaultTone: Tone;
  updatedAt: string;
}

export interface Workspace {
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  allocations: Allocation[];
  reminders: Reminder[];
  settings: Settings;
  generatedAt: string;
}

export interface PaymentImportRow {
  reference: string;
  amount: number;
  paidAt: string;
  customerName?: string;
  method?: string;
  note?: string;
}

export interface MatchResult {
  paymentId: number;
  reference: string;
  amount: number;
  allocated: number;
  unallocated: number;
  allocations: Array<{ invoiceId: number; invoiceNumber: string; amount: number }>;
  strategy: string;
}

export interface WorkspaceResponse {
  ok: true;
  workspace: Workspace;
  results?: unknown;
}

export interface ImportOutcome {
  ok: boolean;
  reference: string;
  result?: MatchResult;
  error?: string;
}
