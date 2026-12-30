"use client";

// Dec 2026 -- "My HR": the employee's own HR self-service, moved from the HR portal's
// Employee Login into the Field app and the Manager app (same file in both apps).
// Tabs: Payslips, Tax, Incentives, Loans, Leave (Manager app only - the Field app has its own Leave page),
// Documents (onboarding documents), Exit. Data: /ess/* (own records only).
import { useEffect, useMemo, useState } from "react";

export type Payslip = {
  id: string; month: string; basic: number; hra: number; allowance: number; grossEarnings: number;
  workingDays: number; lwpDays: number; lwpDeduction: number; incentive: number; incentiveNote?: string | null;
  loanDeduction: number; arrears: number; estimatedTax: number; pfEmployee: number; professionalTax: number;
  esiEmployee: number; otHours: number; otAmount: number; netPay: number; status: string;
  // Dec 2026 -- every CTC component (from the backend): allowance split + the CTC in force for the month
  allowanceParts?: [string, number][];
  ctc?: { label: string; effectiveFrom: string | null; basic: number; hra: number; edu: number; medical: number; uniform: number; bonus: number; lta: number; supplementary: number; grossMonthly: number; grossAnnual: number; pf: number; bonusAnnual: number; gratuityAnnual: number; ltaAnnual: number; totalCtc: number } | null;
};
export type MyLoan = { id: string; principal: number; emiAmount: number; remainingBalance: number; reason?: string | null; startMonth: string; status: string };
export type MyLeave = { id: string; leaveType: string; fromDate: string; toDate: string; days: number; reason?: string | null; status: string };
export type MyProfile = { employeeCode: string; name: string; designation?: string | null; division?: string | null; territory?: string | null; joinDate?: string | null; status?: string; employmentStatus?: string | null; reportingManager?: string | null; email?: string | null; phone?: string | null };
type Doc = { name: string; status: string; fileName?: string | null; rejectReason?: string | null };
export type MyHrApi = {
  payslips: () => Promise<{ data: Payslip[] }>;
  loans: () => Promise<{ data: MyLoan[] }>;
  profile: () => Promise<{ data: MyProfile }>;
  onboarding: () => Promise<{ data: { status: string; onboardingId?: string; documents: Doc[] } }>;
  leaves: () => Promise<{ data: MyLeave[] }>;
  leaveTypes: () => Promise<{ data: { leaveTypeDesc?: string; leaveTypeCode?: string; name?: string }[] }>;
  applyLeave: (body: { leaveType: string; fromDate: string; toDate: string; reason?: string }) => Promise<unknown>;
};

type Tab = "payslips" | "tax" | "incentives" | "loans" | "leave" | "documents" | "exit";
const rs = (n: number | undefined | null) => `₹${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
const monthName = (m: string) => { try { return new Date(`${m}-01T00:00:00`).toLocaleString("en-IN", { month: "long", year: "numeric" }); } catch { return m; } };
const dmy = (v?: string | null) => { if (!v) return "—"; const d = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}` : d; };
const card = "rounded-xl border border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800 p-4";
const muted = "text-slate-500 dark:text-slate-400";

export function MyHr({ api, accent, showLeave }: { api: MyHrApi; accent: string; showLeave: boolean }) {
  const tabs = useMemo(() => {
    const t: { key: Tab; label: string }[] = [
      { key: "payslips", label: "Payslips" }, { key: "tax", label: "Tax" }, { key: "incentives", label: "Incentives" }, { key: "loans", label: "Loans" }
    ];
    if (showLeave) t.push({ key: "leave", label: "My Leave" });
    t.push({ key: "documents", label: "Documents" }, { key: "exit", label: "Exit" });
    return t;
  }, [showLeave]);
  const [tab, setTab] = useState<Tab>("payslips");
  const [slips, setSlips] = useState<Payslip[] | null>(null);
  const [loans, setLoans] = useState<MyLoan[] | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [docs, setDocs] = useState<{ status: string; onboardingId?: string; documents: Doc[] } | null | "none">(null);
  const [leaves, setLeaves] = useState<MyLeave[] | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    if ((tab === "payslips" || tab === "tax" || tab === "incentives") && slips === null) api.payslips().then((r) => setSlips(r.data)).catch((e) => { setSlips([]); setError(e.message); });
    if (tab === "loans" && loans === null) api.loans().then((r) => setLoans(r.data)).catch((e) => { setLoans([]); setError(e.message); });
    if (tab === "exit" && profile === null) api.profile().then((r) => setProfile(r.data)).catch((e) => setError(e.message));
    if (tab === "documents" && docs === null) api.onboarding().then((r) => setDocs(r.data)).catch(() => setDocs("none"));
    if (tab === "leave" && leaves === null) {
      api.leaves().then((r) => setLeaves(r.data)).catch((e) => { setLeaves([]); setError(e.message); });
      api.leaveTypes().then((r) => setTypes(Array.from(new Set(r.data.map((t) => t.leaveTypeDesc || t.name || t.leaveTypeCode || "").filter(Boolean))))).catch(() => setTypes([]));
    }
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = <p className={`text-sm ${muted} py-6 text-center`}>Loading…</p>;
  const empty = (t: string) => <p className={`text-sm ${muted} py-6 text-center`}>{t}</p>;
  const sorted = (slips ?? []).slice().sort((a, b) => b.month.localeCompare(a.month));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)} className="shrink-0 px-3 h-9 rounded-full text-xs font-semibold border transition-colors"
            style={tab === t.key ? { background: accent, borderColor: accent, color: "#fff" } : { borderColor: "#e2e8f0", color: "#475569", background: "#fff" }}>
            {t.label}
          </button>
        ))}
      </div>
      {error ? <div className="rounded-lg px-3 py-2 text-sm" style={{ background: "#fef2f2", border: "1px solid #fca5a5", color: "#991b1b" }}>{error}</div> : null}

      {tab === "payslips" && (slips === null ? loading : sorted.length === 0 ? empty("No payslips yet. They appear here after HR approves the month's payroll.") : (
        <div className="flex flex-col gap-2">
          {sorted.map((p) => {
            const isOpen = open === p.id;
            const earn: [string, number][] = [["Basic", p.basic], ["HRA", p.hra], ...(p.allowanceParts?.length ? p.allowanceParts : [["Allowance", p.allowance] as [string, number]]), ...([["Incentive", p.incentive], ["Arrears", p.arrears], ["Overtime", p.otAmount]] as [string, number][]).filter(([, v]) => Number(v) > 0)];
            const ded: [string, number][] = [["PF", p.pfEmployee], ["ESI", p.esiEmployee], ["Professional Tax", p.professionalTax], ["Income Tax (TDS)", p.estimatedTax], ["Loan EMI", p.loanDeduction], [`Loss of Pay (${p.lwpDays} day${p.lwpDays === 1 ? "" : "s"})`, p.lwpDeduction]];
            return (
              <div key={p.id} className={card}>
                <button type="button" className="w-full flex items-center justify-between text-left" onClick={() => setOpen(isOpen ? null : p.id)}>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">{monthName(p.month)}</div>
                    <div className={`text-xs ${muted}`}>{p.status === "LOCKED" ? "Paid" : "Approved"} · {p.workingDays} working days</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs" style={{ color: accent }}>Net Pay</div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">{rs(p.netPay)}</div>
                  </div>
                </button>
                {isOpen && (
                  <div className="grid grid-cols-2 gap-4 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    {([["Earnings", earn], ["Deductions", ded]] as const).map(([title, list]) => (
                      <div key={title}>
                        <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{title}</div>
                        {list.filter(([, v]) => Number(v) > 0 || title === "Earnings").map(([k, v]) => (
                          <div key={k} className="flex justify-between py-0.5"><span className={muted}>{k}</span><span className="text-slate-800 dark:text-slate-200">{rs(v)}</span></div>
                        ))}
                      </div>
                    ))}
                    <div className="col-span-2 flex justify-between font-bold pt-2 border-t border-slate-100 dark:border-slate-800"><span>Net Pay</span><span>{rs(p.netPay)}</span></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {tab === "tax" && (slips === null ? loading : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className={card}><div className={`text-xs ${muted}`}>Tax deducted (TDS)</div><div className="text-xl font-bold text-slate-900 dark:text-slate-100">{rs(sorted.reduce((s, r) => s + r.estimatedTax, 0))}</div></div>
            <div className={card}><div className={`text-xs ${muted}`}>Gross earnings</div><div className="text-xl font-bold text-slate-900 dark:text-slate-100">{rs(sorted.reduce((s, r) => s + r.grossEarnings + r.arrears + r.incentive + r.otAmount, 0))}</div></div>
          </div>
          {sorted.length === 0 ? empty("No payslips yet.") : (
            <div className={card}>
              {sorted.map((r) => (
                <div key={r.id} className="flex justify-between py-1.5 text-sm border-b last:border-0 border-slate-100 dark:border-slate-800">
                  <span className="text-slate-700 dark:text-slate-200">{monthName(r.month)}</span>
                  <span className="text-red-600 font-semibold">{rs(r.estimatedTax)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ))}

      {tab === "incentives" && (slips === null ? loading : (
        <>
          <div className={card}><div className={`text-xs ${muted}`}>Total incentive earned</div><div className="text-xl font-bold text-slate-900 dark:text-slate-100">{rs(sorted.reduce((s, r) => s + r.incentive, 0))}</div></div>
          {sorted.filter((r) => r.incentive > 0).length === 0 ? empty("No incentives yet.") : (
            <div className={card}>
              {sorted.filter((r) => r.incentive > 0).map((r) => (
                <div key={r.id} className="py-1.5 text-sm border-b last:border-0 border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between"><span className="text-slate-700 dark:text-slate-200">{monthName(r.month)}</span><span className="font-semibold text-emerald-600">{rs(r.incentive)}</span></div>
                  {r.incentiveNote ? <div className={`text-xs ${muted}`}>{r.incentiveNote}</div> : null}
                </div>
              ))}
            </div>
          )}
        </>
      ))}

      {tab === "loans" && (loans === null ? loading : (
        <>
          <div className={card}><div className={`text-xs ${muted}`}>Total outstanding</div><div className="text-xl font-bold text-slate-900 dark:text-slate-100">{rs(loans.filter((l) => l.status === "ACTIVE").reduce((s, l) => s + l.remainingBalance, 0))}</div></div>
          {loans.length === 0 ? empty("No loans on record.") : loans.map((l) => (
            <div key={l.id} className={`${card} text-sm`}>
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{l.reason || "Loan"}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={l.status === "ACTIVE" ? { background: "#fff7ed", color: "#c2410c" } : { background: "#ecfdf5", color: "#047857" }}>{l.status === "ACTIVE" ? "Active" : "Closed"}</span>
              </div>
              <div className={`grid grid-cols-3 gap-2 text-xs ${muted}`}>
                <div>Amount<div className="text-slate-800 dark:text-slate-200 font-semibold">{rs(l.principal)}</div></div>
                <div>EMI<div className="text-slate-800 dark:text-slate-200 font-semibold">{rs(l.emiAmount)}</div></div>
                <div>Balance<div className="text-slate-800 dark:text-slate-200 font-semibold">{rs(l.remainingBalance)}</div></div>
              </div>
              <div className={`text-xs ${muted} mt-1`}>Started {l.startMonth}</div>
            </div>
          ))}
        </>
      ))}

      {tab === "leave" && <LeaveTab api={api} accent={accent} leaves={leaves} types={types} reload={() => api.leaves().then((r) => setLeaves(r.data)).catch(() => {})} />}

      {tab === "documents" && (docs === null ? loading : docs === "none" ? empty("No onboarding documents on record.") : (
        <div className="flex flex-col gap-2">
          <div className={`text-xs ${muted}`}>Onboarding {docs.onboardingId ?? ""} · {String(docs.status).replace(/_/g, " ").toLowerCase()}</div>
          {docs.documents.map((d) => {
            const m: Record<string, [string, string, string]> = { PENDING: ["#f1f5f9", "#475569", "Not uploaded"], UPLOADED: ["#eff6ff", "#1d4ed8", "With HR"], VERIFIED: ["#ecfdf5", "#047857", "Verified"], REJECTED: ["#fef2f2", "#b91c1c", "Rejected"] };
            const [bg, fg, label] = m[d.status] ?? m.PENDING;
            return (
              <div key={d.name} className={`${card} flex items-center justify-between gap-2`}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{d.name}</div>
                  {d.fileName ? <div className={`text-xs ${muted} truncate`}>{d.fileName}</div> : null}
                  {d.status === "REJECTED" && d.rejectReason ? <div className="text-xs text-red-600">Reason: {d.rejectReason}</div> : null}
                </div>
                <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: bg, color: fg }}>{label}</span>
              </div>
            );
          })}
        </div>
      ))}

      {tab === "exit" && (profile === null ? loading : (
        <div className={`${card} text-sm flex flex-col gap-3`}>
          <div className="grid grid-cols-2 gap-3">
            <div><div className={`text-xs ${muted}`}>Employee Code</div><div className="font-semibold">{profile.employeeCode}</div></div>
            <div><div className={`text-xs ${muted}`}>Date of Joining</div><div className="font-semibold">{dmy(profile.joinDate)}</div></div>
            <div><div className={`text-xs ${muted}`}>Status</div><div className="font-semibold">{profile.employmentStatus ? String(profile.employmentStatus).toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : profile.status ?? "—"}</div></div>
            <div><div className={`text-xs ${muted}`}>Reporting Manager</div><div className="font-semibold">{profile.reportingManager || "—"}</div></div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Want to resign?</div>
            <p className={muted}>Please talk to your reporting manager and HR. HR records your last working day and relieving; online resignation requests will come here later.</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function LeaveTab({ api, accent, leaves, types, reload }: { api: MyHrApi; accent: string; leaves: MyLeave[] | null; types: string[]; reload: () => void }) {
  const [f, setF] = useState({ leaveType: "", fromDate: "", toDate: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const opts = types.length ? types : ["Casual Leave", "Sick Leave", "Privilege Leave", "Loss of Pay"];
  async function apply() {
    setMsg(null);
    if (!f.leaveType || !f.fromDate || !f.toDate) return setMsg({ ok: false, text: "Choose the leave type and both dates." });
    if (f.toDate < f.fromDate) return setMsg({ ok: false, text: "To date cannot be before From date." });
    setBusy(true);
    try { await api.applyLeave({ ...f, reason: f.reason.trim() || undefined }); setF({ leaveType: "", fromDate: "", toDate: "", reason: "" }); setMsg({ ok: true, text: "Leave applied. Your manager will approve it." }); reload(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Unable to apply" }); }
    finally { setBusy(false); }
  }
  const inp = "w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm";
  const badge = (st: string) => {
    const m: Record<string, [string, string]> = { PENDING: ["#fffbeb", "#b45309"], APPROVED: ["#ecfdf5", "#047857"], REJECTED: ["#fef2f2", "#b91c1c"], CANCELLED: ["#f1f5f9", "#475569"] };
    const [bg, fg] = m[st] ?? m.CANCELLED;
    return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: bg, color: fg }}>{st.charAt(0) + st.slice(1).toLowerCase()}</span>;
  };
  return (
    <>
      <div className={`${card} flex flex-col gap-2`}>
        <div className="font-semibold text-slate-900 dark:text-slate-100">Apply for leave</div>
        <select className={inp} value={f.leaveType} onChange={(e) => setF({ ...f, leaveType: e.target.value })}>
          <option value="">Leave type</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <label className={`text-xs ${muted}`}>From<input type="date" className={inp} value={f.fromDate} onChange={(e) => setF({ ...f, fromDate: e.target.value })} /></label>
          <label className={`text-xs ${muted}`}>To<input type="date" className={inp} value={f.toDate} onChange={(e) => setF({ ...f, toDate: e.target.value })} /></label>
        </div>
        <input className={inp} placeholder="Reason (optional)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        {msg ? <div className="text-sm" style={{ color: msg.ok ? "#047857" : "#b91c1c" }}>{msg.text}</div> : null}
        <button type="button" disabled={busy} onClick={() => void apply()} className="h-10 rounded-lg text-white text-sm font-semibold disabled:opacity-60" style={{ background: accent }}>{busy ? "Applying…" : "Apply"}</button>
      </div>
      {leaves === null ? <p className={`text-sm ${muted} py-6 text-center`}>Loading…</p> : leaves.length === 0 ? <p className={`text-sm ${muted} py-6 text-center`}>No leave applied yet.</p> : (
        <div className={card}>
          {leaves.map((l) => (
            <div key={l.id} className="py-2 text-sm border-b last:border-0 border-slate-100 dark:border-slate-800 flex justify-between gap-2">
              <div><div className="font-semibold text-slate-800 dark:text-slate-200">{l.leaveType} · {l.days} day{l.days === 1 ? "" : "s"}</div><div className={`text-xs ${muted}`}>{dmy(l.fromDate)} to {dmy(l.toDate)}{l.reason ? ` · ${l.reason}` : ""}</div></div>
              {badge(l.status)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
