import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Tori — The Proctor Who Never Blinks", description: "A calm space for classroom exams.", icons: { icon: { url: "/welcome/assets/tori-face.svg", type: "image/svg+xml" } } };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>; }
