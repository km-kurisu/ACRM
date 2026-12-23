import React from "react";
import type { Metadata } from "next";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import Shell from "@/components/Shell";
import { InlineScript } from "@/components/InlineScript";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "OtakuMantra CRM",
  description: "OtakuMantra CRM for creators and campaigns",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("h-full", "font-sans", geist.variable)} suppressHydrationWarning>
      <head>
        <InlineScript
          html={`(function(){try{var t=localStorage.getItem("theme");document.documentElement.classList.add(t==="light"?"light":"dark");var c=localStorage.getItem("theme-color");if(c==="tokyo"||c==="sakura"){document.documentElement.classList.add("theme-"+c);}}catch(e){}})();`}
        />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <ClerkProvider>
          <Shell>{children}</Shell>
        </ClerkProvider>
      </body>
    </html>
  );
}
