import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dollar Highway City",
  description: "An original endless road adventure with tolls, fuel, traffic laws, and a roadside showroom.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
