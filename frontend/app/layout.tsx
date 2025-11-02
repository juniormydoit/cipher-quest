import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "CipherQuest - Encrypted Puzzle Challenge",
  description: "Challenge your mind with encrypted puzzles powered by Fully Homomorphic Encryption. Solve puzzles privately and securely.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

