import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Story Reader 故事阅读器",
  description: "Upload and read PDF or TXT stories with text-to-speech support",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
