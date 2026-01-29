import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/components/wallet-provider";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Blind Launch | Privacy-Preserving Token Launches",
  description: "Fair token distribution with encrypted bids and unlinkable claims on Solana",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={inter.className}>
        <WalletProvider>
          <div className="min-h-screen privacy-grid">
            {children}
          </div>
        </WalletProvider>
      </body>
    </html>
  );
}
