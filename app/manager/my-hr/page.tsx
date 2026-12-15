"use client";

// Dec 2026 -- My HR (moved from the HR portal's Employee Login): the manager's OWN payslips, tax,
// incentives, loans, leave, onboarding documents and exit. "Leave Requests" stays for the team.
import { MyHr } from "@/components/my-hr";
import { myHrApi } from "@/lib/api-client";

export default function ManagerMyHrPage() {
  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center space-x-2 text-xs font-bold text-brand-700 dark:text-brand-400 uppercase tracking-wider">My HR</div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">Salary, leave & documents</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Your own payslips, tax, incentives, loans, leave, onboarding documents and exit.</p>
      </section>
      <MyHr api={myHrApi} accent="#0d9488" showLeave />
    </div>
  );
}
