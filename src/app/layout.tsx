import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
export const metadata: Metadata = {
  title: "InvoicePulse AI by ZERAM — Find the invoices that cost you money",
  description: "AI-powered supplier invoice auditing for Indian finance teams. Match invoices, POs and contracts. Flag duplicates, rate mismatches and GST errors with evidence.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('ip-theme');if(t==='light')document.documentElement.classList.remove('dark')}catch(e){}` }} />
      </head>
      <body className={inter.className}>{children}<Toaster /></body>
    </html>
  );
}
