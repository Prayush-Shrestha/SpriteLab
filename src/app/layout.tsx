import type { Metadata } from "next";
import BackgroundMusic from "@/components/BackgroundMusic";
import "./globals.css";

export const metadata: Metadata = {
  title: "SpriteLab — Choose your pixel character",
  description: "A collection of original animated talking desktop pets.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <BackgroundMusic />
      </body>
    </html>
  );
}
