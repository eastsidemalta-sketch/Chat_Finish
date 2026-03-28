import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Area clienti",
  description: "Abbonamento, fatture e supporto (modulo standalone).",
};

export default function ClientAreaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
