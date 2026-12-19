import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "وافر | استرداد الأموال والتحصيل الذكي",
  description: "نظام عربي لإدارة الفواتير والمستحقات، مطابقة المدفوعات، التذكير حسب سلوك العميل، والتنبؤ بالتدفق النقدي.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#12211e",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
