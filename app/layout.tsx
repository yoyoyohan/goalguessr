import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { GAME_NAME } from "@/config/game";

export const metadata: Metadata = {
  title: { default: `${GAME_NAME}: name the scorer`, template: `%s | ${GAME_NAME}` },
  description: "Five famous soccer goals a day, redrawn in 3D. Can you name who scored them?",
  openGraph: { title: GAME_NAME, description: "Five famous goals a day, redrawn. Who scored them?", images: [{ url: "/preview.jpg", width: 1200, height: 630, alt: `${GAME_NAME} in a full stadium, with a penalty flying into the net` }] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0c3a29", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
