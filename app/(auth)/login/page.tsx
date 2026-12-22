import { redirect } from "next/navigation";
import { Check, Lock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth/login-form";
import { BrandLogo } from "@/components/ui/brand-logo";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const existingUser = await getCurrentUser().catch(() => null);
  if (existingUser) {
    redirect("/dashboard");
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Obsidian Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-rail px-12 py-11 text-white lg:col-span-6 lg:flex xl:col-span-7">
        <div
          className="pointer-events-none absolute inset-0 bg-architectural-grid opacity-70"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-brand/20 blur-[120px]"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-6">
          <BrandLogo initials="RR" size="hero" surface="dark" />
          <div className="space-y-1.5">
            <div className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-white xl:text-[32px]">
              Refined Radiance
            </div>
            <div className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#d9a834]">
              Cleaning · Qatar
            </div>
            <div className="pt-1 text-[12.5px] font-medium text-rail-muted">
              Attendance &amp; Payroll Operations · QAR
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[11px] font-medium text-[#e7cf8f]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Qatar Operations Portal
          </div>

          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] text-white xl:text-[40px]">
            Daily attendance in.
            <br />
            Exact monthly payroll out.
          </h1>

          <p className="text-[14.5px] leading-relaxed text-[#9aa3b8]">
            Manage daily attendance, approve overtime, and process monthly
            salaries in QAR — all from one organized workspace.
          </p>

          <div className="grid grid-cols-1 gap-2.5 pt-2 text-[13px] text-[#cfd6e6]">
            {[
              "Accurate monthly salary and overtime calculations",
              "Paid weekly off days protected automatically",
              "Finalized payroll locked with complete change history",
            ].map((line) => (
              <div key={line} className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-emerald-400">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11.5px] text-rail-muted">
          <span>Restricted administrator access</span>
          <span>Doha, Qatar · QAR</span>
        </div>
      </div>

      {/* Right Authentication Surface */}
      <div className="flex flex-col items-center justify-center bg-surface px-6 py-12 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-[380px] space-y-7">
          {/* Mobile Brand Header */}
          <div className="flex flex-col items-center gap-3 text-center lg:hidden">
            <BrandLogo initials="RR" size="md" surface="light" />
            <div>
              <div className="text-[20px] font-semibold tracking-[-0.02em] text-foreground">
                Refined Radiance
              </div>
              <div className="text-[12px] font-medium text-muted">
                Attendance &amp; Payroll · QAR
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="hidden text-[11.5px] font-semibold uppercase tracking-[0.1em] text-brand lg:block">
              Refined Radiance
            </div>
            <h2 className="text-[24px] font-semibold tracking-[-0.025em] text-foreground">
              Administrator sign in
            </h2>
            <p className="text-[13.5px] text-muted">
              Enter your assigned username or work email to open the console.
            </p>
          </div>

          <LoginForm />

          <div className="flex items-center gap-2 border-t border-border pt-5 text-[11.5px] text-subtle">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Authorized personnel only. Contact your administrator if you need access.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
