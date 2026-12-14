import type { Metadata } from "next";
import { Bungee, Chivo, Silkscreen } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/authContext";
import { SocketProvider } from "@/lib/realtime/SocketContext";

const bungee = Bungee({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bungee",
  display: "swap",
});

const chivo = Chivo({
  weight: ["400", "700", "900"],
  subsets: ["latin"],
  variable: "--font-chivo",
  display: "swap",
});

const silkscreen = Silkscreen({
  weight: "700",
  subsets: ["latin"],
  variable: "--font-silkscreen",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CAUSECHAIN — Forensic Decision Intelligence",
  description: "Every decision has a reason. Every reason has evidence. Every consequence has a history.",
  icons: {
    icon: [
      { url: "/brand/causechain-icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/brand/causechain-icon.svg",
    apple: "/brand/causechain-icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bungee.variable} ${chivo.variable} ${silkscreen.variable} h-full antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-paper text-ink font-body">
        <AuthProvider>
          <SocketProvider>
            {children}
          </SocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
