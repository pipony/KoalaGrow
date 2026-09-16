import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KoalaGrow",
  description: "个人学习记录",
  manifest: "/manifest.webmanifest",
  // iOS 加主屏不读 manifest，只认 apple-touch-icon
  icons: {
    icon: "/icons/icon-32.png",
    apple: "/icons/icon-180.png",
  },
};

// PWA 主题色（Next 16 viewport 约定）；viewportFit=cover 让 CSS 能感知刘海/底部安全区
export const viewport: Viewport = {
  themeColor: "#F97316",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js'); }); }",
          }}
        />
      </body>
    </html>
  );
}
