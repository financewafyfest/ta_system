import Image from "next/image";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-dvh bg-background">
      <div className="absolute inset-x-0 top-0 h-80 bg-gradient-to-br from-[#4536d3]/10 via-[#fec038]/10 to-[#ff5f63]/8 pointer-events-none" />
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 sm:px-8 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <Image
            src="/logo.png"
            alt="TA Portal Logo"
            width={36}
            height={36}
            className="h-9 w-9 rounded-lg object-contain"
            priority
          />
          <div>
            <span className="font-semibold tracking-tight text-base">
              TA Portal
            </span>
            <p className="text-[11px] text-muted-foreground leading-none">
              Travel Allowance Management
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>
      <main className="relative z-10 min-h-dvh w-full flex items-center justify-center px-4 py-20">
        {children}
      </main>
    </div>
  );
}
