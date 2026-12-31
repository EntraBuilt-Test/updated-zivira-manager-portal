"use client";

// Dec 2026 -- first-login gate (same file in the Field app and the Manager app).
// A new joiner (HR added them -> onboarding started) sees ONLY this screen until done:
//   1. Set your own password (replaces the temporary one from the welcome mail)
//   2. Onboarding details: Personal, Address & Emergency, Education, Previous Company, Family, Referral, Bank, PF / ESI
//   3. Documents upload, then Submit -> goes to HR's Onboarding Pipeline
// If HR rejects a document later, the app blocks again until it is re-uploaded and submitted.
import { useCallback, useEffect, useState } from "react";

export type GateInfo = {
  mustChangePassword: boolean;
  onboardingStatus: string | null;
  onboardingId: string | null;
  needsOnboarding: boolean;
  rejected: { name: string; reason: string }[];
  // Dec 2026 -- Resignation Letter: due within 15 days of joining; after that the app is locked until uploaded
  resignation?: { required: boolean; pending: boolean; deadline: string | null; daysLeft: number | null; overdue: boolean };
};
const RESIGNATION_DOC = "Resignation Letter";
const dmy = (iso: string | null | undefined) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; };

// Slim reminder shown inside the app while the resignation letter is still due (not yet overdue),
// with its own Upload button.
export function ResignationReminder({ api, accent }: { api: Pick<GateApi, "gate" | "uploadDocument">; accent: string }) {
  const [r, setR] = useState<GateInfo["resignation"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(() => { api.gate().then((g) => setR(g.data.resignation ?? null)).catch(() => setR(null)); }, [api]);
  useEffect(() => { load(); }, [load]);
  if (!r || !r.pending || r.overdue) return msg ? <div className="px-4 py-2 text-xs font-medium" style={{ background: "#ecfdf5", color: "#047857" }}>{msg}</div> : null;
  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) { setMsg(`${file.name} is larger than 3 MB.`); return; }
    setBusy(true);
    try {
      const fileData = await new Promise<string>((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result)); fr.onerror = () => reject(new Error("Could not read the file")); fr.readAsDataURL(file); });
      await api.uploadDocument(RESIGNATION_DOC, { fileName: file.name, fileData, fileType: file.type || "application/octet-stream", fileSize: file.size });
      setMsg("Resignation letter uploaded. Thank you!"); load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  };
  return (
    <div className="px-4 py-2 text-xs font-medium flex items-center gap-2" style={{ background: "#fff7ed", color: "#9a3412", borderBottom: "1px solid #fdba74" }}>
      <span className="flex-1">
        Upload your <strong>Resignation Letter</strong> (previous company) by <strong>{dmy(r.deadline)}</strong>
        {r.daysLeft !== null ? ` - ${Math.max(0, r.daysLeft)} day${r.daysLeft === 1 ? "" : "s"} left` : ""}. After that the app is locked until it is uploaded.
        {msg ? <span className="block text-red-700">{msg}</span> : null}
      </span>
      <label className="shrink-0 inline-flex items-center h-8 px-3 rounded-lg text-white font-semibold cursor-pointer" style={{ background: accent }}>
        {busy ? "Uploading…" : "Upload"}
        <input type="file" accept="image/*,application/pdf" className="hidden" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
    </div>
  );
}
type Doc = { name: string; status: string; fileName?: string | null; rejectReason?: string | null };
type OnboardingRow = {
  status: string;
  personal?: Record<string, string> | null;
  address?: Record<string, string> | null;
  education?: Record<string, string>[];
  experience?: Record<string, string>[];
  bank?: Record<string, string> | null;
  statutory?: Record<string, string> | null;
  family?: Record<string, string>[];
  references?: Record<string, string>[];
  documents: Doc[];
};
export type GateApi = {
  gate: () => Promise<{ data: GateInfo }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<unknown>;
  onboarding: () => Promise<{ data: OnboardingRow }>;
  saveOnboarding: (body: Record<string, unknown>) => Promise<{ data: OnboardingRow }>;
  uploadDocument: (docName: string, body: { fileName: string; fileData: string; fileType: string; fileSize: number }) => Promise<{ data: OnboardingRow }>;
  submit: () => Promise<{ data: OnboardingRow }>;
};

type Section = "personal" | "address" | "education" | "experience" | "family" | "references" | "bank" | "statutory";
type ListSection = "family" | "references";
type FieldDef = { key: string; label: string; required?: boolean; type?: "text" | "date" | "select"; options?: string[]; test?: (v: string) => boolean; message?: string; upper?: boolean; digits?: number; hint?: string };
// Dec 2026 -- the onboarding form collects what the HR profile tabs show (Personal, Job, Pay & Benefits,
// Statutory), so the employee's profile is filled the moment they submit.
// list sections (Family, Referral) take several rows: min = rows that must be filled, max = rows allowed.
const SECTIONS: { key: Section; title: string; optional?: boolean; list?: { min: number; max: number; item: string }; fields: FieldDef[] }[] = [
  { key: "personal", title: "Personal Details", fields: [
    { key: "title", label: "Title", type: "select", options: ["Mr.", "Ms.", "Mrs.", "Dr."] },
    { key: "firstName", label: "First Name", required: true },
    { key: "lastName", label: "Last Name", required: true },
    { key: "dob", label: "Date of Birth", required: true, type: "date" },
    { key: "gender", label: "Gender", required: true, type: "select", options: ["Male", "Female", "Other"] },
    { key: "mobile", label: "Mobile Number", required: true, digits: 10, test: (v) => /^\d{10}$/.test(v), message: "Enter a 10-digit mobile number" },
    { key: "personalEmail", label: "Personal Email", test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: "Enter a valid email" },
    { key: "bloodGroup", label: "Blood Group", type: "select", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] },
    { key: "fatherName", label: "Father's Name", required: true },
    { key: "maritalStatus", label: "Marital Status", required: true, type: "select", options: ["Single", "Married", "Divorced", "Widowed"] },
    { key: "spouseName", label: "Spouse Name (if married)" },
    { key: "placeOfBirth", label: "Place of Birth" },
    { key: "nationality", label: "Nationality", hint: "Indian" },
    { key: "religion", label: "Religion" },
    { key: "physicallyChallenged", label: "Physically Challenged?", type: "select", options: ["No", "Yes"] }
  ] },
  { key: "address", title: "Address & Emergency Contact", fields: [
    { key: "address", label: "Permanent Address", required: true },
    { key: "city", label: "City", required: true },
    { key: "state", label: "State", required: true },
    { key: "pincode", label: "Pincode", required: true, digits: 6, test: (v) => /^\d{6}$/.test(v), message: "Enter a 6-digit pincode" },
    { key: "presentAddress", label: "Present Address (leave empty if same as permanent)" },
    { key: "presentCity", label: "Present City" },
    { key: "presentState", label: "Present State" },
    { key: "presentPincode", label: "Present Pincode", digits: 6, test: (v) => /^\d{6}$/.test(v), message: "Enter a 6-digit pincode" },
    { key: "emergencyContactName", label: "Emergency Contact Person", required: true },
    { key: "emergencyRelationship", label: "Relationship", required: true, type: "select", options: ["Father", "Mother", "Spouse", "Brother", "Sister", "Son", "Daughter", "Friend", "Other"] },
    { key: "emergencyContact", label: "Emergency Contact Number", required: true, digits: 10, test: (v) => /^\d{10}$/.test(v), message: "Enter a 10-digit number" }
  ] },
  { key: "education", title: "Education", fields: [
    { key: "qualification", label: "Highest Qualification", required: true },
    { key: "institution", label: "College / Institution" },
    { key: "yearOfPassing", label: "Year of Passing", digits: 4, test: (v) => /^(19|20)\d{2}$/.test(v), message: "Enter a year like 2020" },
    { key: "grade", label: "Grade / Percentage" }
  ] },
  { key: "experience", title: "Previous Company", optional: true, fields: [
    { key: "previousCompany", label: "Company Name" },
    { key: "designation", label: "Designation" },
    { key: "fromDate", label: "From", type: "date" },
    { key: "toDate", label: "To", type: "date" },
    { key: "reason", label: "Reason for Leaving" }
  ] },
  { key: "family", title: "Family Details", list: { min: 1, max: 6, item: "Family member" }, fields: [
    { key: "name", label: "Full Name", required: true },
    { key: "relationship", label: "Relationship", required: true, type: "select", options: ["Father", "Mother", "Spouse", "Brother", "Sister", "Son", "Daughter", "Other"] },
    { key: "dob", label: "Date of Birth", type: "date" },
    { key: "contactNumber", label: "Contact Number", digits: 10, test: (v) => /^\d{10}$/.test(v), message: "Enter a 10-digit number" },
    { key: "profession", label: "Profession" }
  ] },
  { key: "references", title: "Referral Details", optional: true, list: { min: 0, max: 3, item: "Reference" }, fields: [
    { key: "name", label: "Full Name", required: true },
    { key: "relationship", label: "How do you know them?", type: "select", options: ["Family member", "Relative", "Friend", "Former colleague", "Former manager", "Zivira employee", "Other"] },
    { key: "contactNumber", label: "Contact Number", required: true, digits: 10, test: (v) => /^\d{10}$/.test(v), message: "Enter a 10-digit number" },
    { key: "email", label: "Email", test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: "Enter a valid email" },
    { key: "occupation", label: "Occupation / Company" },
    { key: "address", label: "Address" }
  ] },
  { key: "bank", title: "Bank Details", fields: [
    { key: "accountHolderName", label: "Account Holder Name", required: true },
    { key: "accountNumber", label: "Account Number", required: true, test: (v) => /^\d{9,18}$/.test(v), message: "9 to 18 digits" },
    { key: "ifsc", label: "IFSC Code", required: true, upper: true, test: (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), message: "11 characters, e.g. HDFC0001234" },
    { key: "bankName", label: "Bank Name", required: true },
    { key: "branch", label: "Branch" },
    { key: "accountType", label: "Account Type", type: "select", options: ["Saving", "Current", "Salary"] }
  ] },
  { key: "statutory", title: "PF / ESI", optional: true, fields: [
    { key: "pfUan", label: "PF UAN (if any)", digits: 12, test: (v) => /^\d{12}$/.test(v), message: "UAN is 12 digits" },
    { key: "esiNumber", label: "ESI Number (if any)", test: (v) => /^\d{10,17}$/.test(v), message: "10 to 17 digits" },
    { key: "panNumber", label: "PAN Number", upper: true, test: (v) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v), message: "e.g. ABCDE1234F" },
    { key: "aadhaarNumber", label: "Aadhaar Number", digits: 12, test: (v) => /^\d{12}$/.test(v), message: "12 digits" }
  ] }
];
const OPTIONAL_DOCS = new Set(["Experience Letter", RESIGNATION_DOC]);
const MAX_BYTES = 3 * 1024 * 1024;

const card = "bg-white rounded-2xl border border-slate-200 shadow-sm p-5";
const input = "w-full h-11 px-3 rounded-lg border text-sm bg-white text-slate-900 outline-none focus:ring-2 focus:ring-[color:var(--gate-accent)]";

export function OnboardingGate({ api, accent, appName, onDone, onSignOut }: { api: GateApi; accent: string; appName: string; onDone: () => void; onSignOut: () => void }) {
  const [gate, setGate] = useState<GateInfo | null>(null);
  const [row, setRow] = useState<OnboardingRow | null>(null);
  const [step, setStep] = useState(0); // 0..SECTIONS.length-1 = form, SECTIONS.length = documents
  const [form, setForm] = useState<Record<Section, Record<string, string>>>({ personal: {}, address: {}, education: {}, experience: {}, family: {}, references: {}, bank: {}, statutory: {} });
  const [lists, setLists] = useState<Record<ListSection, Record<string, string>[]>>({ family: [{}], references: [] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [uploading, setUploading] = useState("");

  const refresh = useCallback(async () => {
    const g = (await api.gate()).data;
    setGate(g);
    if (!g.mustChangePassword && !g.needsOnboarding) { onDone(); return; }
    if (!g.mustChangePassword && g.needsOnboarding) {
      const o = (await api.onboarding()).data;
      setRow(o);
      setForm({
        personal: { ...(o.personal ?? {}) }, address: { ...(o.address ?? {}) },
        education: { ...(o.education?.[0] ?? {}) }, experience: { ...(o.experience?.[0] ?? {}) },
        family: {}, references: {},
        bank: { ...(o.bank ?? {}) }, statutory: { ...(o.statutory ?? {}) }
      });
      setLists({ family: o.family?.length ? o.family.map((r) => ({ ...r })) : [{}], references: (o.references ?? []).map((r) => ({ ...r })) });
      // jump straight to documents when something was rejected or the resignation letter is overdue
      if (g.rejected.length || g.resignation?.overdue) setStep(SECTIONS.length);
    }
  }, [api, onDone]);
  useEffect(() => { refresh().catch((e) => setError(e instanceof Error ? e.message : "Unable to load")); }, [refresh]);

  const accentStyle = { background: accent };
  const header = (
    <div className="flex items-center justify-between mb-4">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: accent }}>{appName}</div>
        <h1 className="text-xl font-bold text-slate-900">Welcome to Zivira Labs</h1>
      </div>
      <button type="button" onClick={onSignOut} className="text-xs text-slate-500 underline">Sign out</button>
    </div>
  );
  const errBox = error ? <div className="mb-3 rounded-lg px-3 py-2 text-sm" style={{ background: "#fef2f2", border: "1px solid #fca5a5", color: "#991b1b" }}>{error}</div> : null;

  if (!gate) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500 px-6 text-center">{error || "Checking your account…"}</div>;
  }

  // ---------- 1. set password ----------
  if (gate.mustChangePassword) {
    const save = async () => {
      setError("");
      if (!pw.current) return setError("Enter the temporary password from your welcome mail.");
      if (pw.next.length < 6) return setError("New password must be at least 6 characters.");
      if (pw.next.toLowerCase() === "password") return setError("Please choose a different password (not \"password\").");
      if (pw.next !== pw.confirm) return setError("New password and confirm password do not match.");
      setBusy(true);
      try { await api.changePassword(pw.current, pw.next); setPw({ current: "", next: "", confirm: "" }); await refresh(); }
      catch (e) { setError(e instanceof Error ? e.message : "Unable to change password"); }
      finally { setBusy(false); }
    };
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8" style={{ ["--gate-accent" as string]: accent }}>
        <div className="max-w-md mx-auto">
          {header}
          <div className={card}>
            <div className="text-xs text-slate-500 mb-1">Step 1 of 3</div>
            <h2 className="text-lg font-bold text-slate-900 mb-1">Set your password</h2>
            <p className="text-sm text-slate-500 mb-4">Replace the temporary password from your welcome mail with your own.</p>
            {errBox}
            {([["current", "Temporary password"], ["next", "New password"], ["confirm", "Confirm new password"]] as const).map(([k, label]) => (
              <label key={k} className="block mb-3 text-sm font-medium text-slate-700">{label}
                <input type="password" className={`${input} mt-1 border-slate-300`} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} />
              </label>
            ))}
            <button type="button" disabled={busy} onClick={() => void save()} className="w-full h-11 rounded-lg text-white font-semibold disabled:opacity-60" style={accentStyle}>{busy ? "Saving…" : "Save password"}</button>
          </div>
        </div>
      </div>
    );
  }
  if (!row) return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">{error || "Loading your onboarding…"}</div>;

  // ---------- 2. details ----------
  const total = SECTIONS.length + 1;
  const sec = SECTIONS[step];
  const errorsOf = (s: (typeof SECTIONS)[number]) => {
    const out: Record<string, string> = {};
    for (const f of s.fields) {
      const v = (form[s.key][f.key] ?? "").trim();
      if (!v) { if (f.required) out[f.key] = "Required"; continue; }
      if (f.test && !f.test(f.upper ? v.toUpperCase() : v)) out[f.key] = f.message ?? "Check this value";
    }
    return out;
  };
  const progress = (
    <div className="mb-4">
      <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Step 2 of 3 · Onboarding ({Math.min(step + 1, total)}/{total})</span>{gate.onboardingId ? <span>{gate.onboardingId}</span> : null}</div>
      <div className="h-1.5 rounded-full bg-slate-200"><div className="h-1.5 rounded-full transition-all" style={{ ...accentStyle, width: `${Math.round(((step + 1) / total) * 100)}%` }} /></div>
    </div>
  );

  if (sec && sec.list) {
    const key = sec.key as ListSection;
    const rows = lists[key];
    const filled = (r: Record<string, string>) => sec.fields.some((f) => (r[f.key] ?? "").trim());
    const rowErrs = rows.map((r) => {
      const out: Record<string, string> = {};
      if (!filled(r)) return out;
      for (const f of sec.fields) {
        const v = (r[f.key] ?? "").trim();
        if (!v) { if (f.required) out[f.key] = "Required"; continue; }
        if (f.test && !f.test(f.upper ? v.toUpperCase() : v)) out[f.key] = f.message ?? "Check this value";
      }
      return out;
    });
    const setCell = (i: number, k: string, v: string) => setLists((p) => ({ ...p, [key]: p[key].map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
    const next = async () => {
      setError("");
      if (rowErrs.some((e) => Object.keys(e).length)) return setError("Please fill / correct the highlighted fields.");
      const keep = rows.filter(filled).map((r) => { const o: Record<string, string> = {}; for (const f of sec.fields) { const v = (r[f.key] ?? "").trim(); if (v) o[f.key] = f.upper ? v.toUpperCase() : v; } return o; });
      if (keep.length < sec.list!.min) return setError(`Please add at least ${sec.list!.min} ${sec.list!.item.toLowerCase()}.`);
      setBusy(true);
      try { const r = await api.saveOnboarding({ [key]: keep }); setRow(r.data); setStep(step + 1); window.scrollTo(0, 0); }
      catch (e) { setError(e instanceof Error ? e.message : "Unable to save"); }
      finally { setBusy(false); }
    };
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8" style={{ ["--gate-accent" as string]: accent }}>
        <div className="max-w-md mx-auto">
          {header}
          {progress}
          <div className={card}>
            <h2 className="text-lg font-bold text-slate-900 mb-1">{sec.title}{sec.optional ? <span className="text-xs font-normal text-slate-400"> (fill if applicable)</span> : null}</h2>
            <p className="text-xs text-slate-500 mb-4">{sec.list.min ? `Add at least ${sec.list.min}. ` : ""}Fields marked * are required.</p>
            {errBox}
            {rows.map((r, i) => (
              <div key={i} className="mb-4 pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold" style={{ color: accent }}>{sec.list!.item} {i + 1}</span>
                  {rows.length > Math.max(1, sec.list!.min) || (sec.list!.min === 0) ? (
                    <button type="button" className="text-xs text-red-600 underline" onClick={() => setLists((p) => ({ ...p, [key]: p[key].filter((_, j) => j !== i) }))}>Remove</button>
                  ) : null}
                </div>
                {sec.fields.map((f) => {
                  const v = r[f.key] ?? "";
                  const bad = error && rowErrs[i][f.key];
                  return (
                    <label key={f.key} className="block mb-3 text-sm font-medium text-slate-700">{f.label}{f.required ? " *" : ""}
                      {f.type === "select" ? (
                        <select className={`${input} mt-1 ${bad ? "border-red-500" : "border-slate-300"}`} value={v} onChange={(e) => setCell(i, f.key, e.target.value)}>
                          <option value="">Select</option>{f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input type={f.type === "date" ? "date" : "text"} inputMode={f.digits ? "numeric" : undefined} maxLength={f.digits}
                          className={`${input} mt-1 ${bad ? "border-red-500" : "border-slate-300"}`} value={v}
                          onChange={(e) => setCell(i, f.key, f.digits ? e.target.value.replace(/\D/g, "") : e.target.value)} />
                      )}
                      {bad ? <span className="block text-xs text-red-600 mt-0.5">{rowErrs[i][f.key]}</span> : null}
                    </label>
                  );
                })}
              </div>
            ))}
            {rows.length < sec.list.max && (
              <button type="button" className="w-full h-10 mb-3 rounded-lg border border-dashed text-sm font-semibold" style={{ borderColor: accent, color: accent }}
                onClick={() => setLists((p) => ({ ...p, [key]: [...p[key], {}] }))}>+ Add {rows.length ? "another" : "a"} {sec.list.item.toLowerCase()}</button>
            )}
            <div className="flex gap-2 mt-2">
              {step > 0 && <button type="button" onClick={() => { setError(""); setStep(step - 1); }} className="flex-1 h-11 rounded-lg border border-slate-300 text-slate-700 font-semibold">Back</button>}
              <button type="button" disabled={busy} onClick={() => void next()} className="flex-1 h-11 rounded-lg text-white font-semibold disabled:opacity-60" style={accentStyle}>{busy ? "Saving…" : "Save & Next"}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (sec) {
    const errs = errorsOf(sec);
    const next = async () => {
      setError("");
      if (Object.keys(errs).length) return setError("Please fill / correct the highlighted fields.");
      setBusy(true);
      try {
        const values: Record<string, string> = {};
        for (const f of sec.fields) { const v = (form[sec.key][f.key] ?? "").trim(); if (v) values[f.key] = f.upper ? v.toUpperCase() : v; }
        const body = sec.key === "education" || sec.key === "experience" ? { [sec.key]: Object.keys(values).length ? [values] : [] } : { [sec.key]: values };
        const r = await api.saveOnboarding(body);
        setRow(r.data);
        setStep(step + 1);
        window.scrollTo(0, 0);
      } catch (e) { setError(e instanceof Error ? e.message : "Unable to save"); }
      finally { setBusy(false); }
    };
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8" style={{ ["--gate-accent" as string]: accent }}>
        <div className="max-w-md mx-auto">
          {header}
          {progress}
          <div className={card}>
            <h2 className="text-lg font-bold text-slate-900 mb-1">{sec.title}{sec.optional ? <span className="text-xs font-normal text-slate-400"> (fill if applicable)</span> : null}</h2>
            <p className="text-xs text-slate-500 mb-4">Fields marked * are required.</p>
            {errBox}
            {sec.fields.map((f) => {
              const v = form[sec.key][f.key] ?? "";
              const bad = error && errs[f.key];
              const set = (val: string) => setForm((p) => ({ ...p, [sec.key]: { ...p[sec.key], [f.key]: val } }));
              return (
                <label key={f.key} className="block mb-3 text-sm font-medium text-slate-700">{f.label}{f.required ? " *" : ""}
                  {f.type === "select" ? (
                    <select className={`${input} mt-1 ${bad ? "border-red-500" : "border-slate-300"}`} value={v} onChange={(e) => set(e.target.value)}>
                      <option value="">Select</option>{f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input type={f.type === "date" ? "date" : "text"} inputMode={f.digits ? "numeric" : undefined} maxLength={f.digits} placeholder={f.hint}
                      className={`${input} mt-1 ${bad ? "border-red-500" : "border-slate-300"}`} value={v}
                      onChange={(e) => set(f.digits ? e.target.value.replace(/\D/g, "") : f.upper ? e.target.value.toUpperCase() : e.target.value)} />
                  )}
                  {bad ? <span className="block text-xs text-red-600 mt-0.5">{errs[f.key]}</span> : null}
                </label>
              );
            })}
            <div className="flex gap-2 mt-2">
              {step > 0 && <button type="button" onClick={() => { setError(""); setStep(step - 1); }} className="flex-1 h-11 rounded-lg border border-slate-300 text-slate-700 font-semibold">Back</button>}
              <button type="button" disabled={busy} onClick={() => void next()} className="flex-1 h-11 rounded-lg text-white font-semibold disabled:opacity-60" style={accentStyle}>{busy ? "Saving…" : "Save & Next"}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- 3. documents + submit ----------
  const upload = async (docName: string, file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_BYTES) return setError(`${file.name} is larger than 3 MB. Please upload a smaller file or photo.`);
    setUploading(docName);
    try {
      const fileData = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error("Could not read the file")); r.readAsDataURL(file); });
      const r = await api.uploadDocument(docName, { fileName: file.name, fileData, fileType: file.type || "application/octet-stream", fileSize: file.size });
      setRow(r.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setUploading(""); }
  };
  // already submitted: only the overdue resignation letter keeps the app locked
  if (gate.resignation?.overdue && (row.status === "SUBMITTED" || row.status === "COMPLETED")) {
    const d = row.documents.find((x) => x.name === RESIGNATION_DOC) ?? { name: RESIGNATION_DOC, status: "PENDING" };
    const done = d.status === "UPLOADED" || d.status === "VERIFIED";
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8" style={{ ["--gate-accent" as string]: accent }}>
        <div className="max-w-md mx-auto">
          {header}
          <div className={card}>
            <h2 className="text-lg font-bold text-slate-900 mb-1">Resignation Letter needed</h2>
            <p className="text-sm text-slate-600 mb-4">
              Your 15 days to upload the resignation letter from your previous company ended on <strong>{dmy(gate.resignation.deadline)}</strong>.
              Please upload it to continue using the app.
            </p>
            {errBox}
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">{RESIGNATION_DOC} *</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={done ? { background: "#eff6ff", color: "#1d4ed8" } : { background: "#fef2f2", color: "#b91c1c" }}>{done ? "Uploaded" : d.status === "REJECTED" ? "Rejected - upload again" : "Not uploaded"}</span>
              </div>
              {d.fileName ? <div className="text-[11px] text-slate-500 truncate mt-0.5">{d.fileName}</div> : null}
              <label className="mt-2 inline-flex items-center justify-center h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer" style={{ borderColor: accent, color: accent }}>
                {uploading === RESIGNATION_DOC ? "Uploading…" : done ? "Replace" : "Upload"}
                <input type="file" accept="image/*,application/pdf" className="hidden" disabled={!!uploading} onChange={(e) => { void upload(RESIGNATION_DOC, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <button type="button" disabled={!done || busy} onClick={() => { setBusy(true); refresh().catch((e) => setError(e instanceof Error ? e.message : "Unable to continue")).finally(() => setBusy(false)); }}
              className="w-full h-11 mt-4 rounded-lg text-white font-semibold disabled:opacity-60" style={accentStyle}>{busy ? "Checking…" : "Continue"}</button>
          </div>
        </div>
      </div>
    );
  }
  const missing = row.documents.filter((d) => (d.status === "PENDING" && !OPTIONAL_DOCS.has(d.name)) || d.status === "REJECTED").map((d) => d.name);
  const submit = async () => {
    setError("");
    if (missing.length) return setError(`Please upload: ${missing.join(", ")}`);
    setBusy(true);
    try { await api.submit(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to submit"); }
    finally { setBusy(false); }
  };
  const badge = (st: string) => {
    const m: Record<string, [string, string, string]> = { PENDING: ["#f1f5f9", "#475569", "Not uploaded"], UPLOADED: ["#eff6ff", "#1d4ed8", "Uploaded"], VERIFIED: ["#ecfdf5", "#047857", "Verified"], REJECTED: ["#fef2f2", "#b91c1c", "Rejected - upload again"] };
    const [bg, fg, label] = m[st] ?? m.PENDING;
    return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: bg, color: fg }}>{label}</span>;
  };
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8" style={{ ["--gate-accent" as string]: accent }}>
      <div className="max-w-md mx-auto">
        {header}
        {progress}
        {gate.rejected.length > 0 && (
          <div className="mb-3 rounded-lg px-3 py-2 text-sm" style={{ background: "#fff7ed", border: "1px solid #fdba74", color: "#9a3412" }}>
            HR sent back {gate.rejected.length} document(s). Please upload again and submit:
            <ul className="list-disc pl-5 mt-1">{gate.rejected.map((r) => <li key={r.name}><strong>{r.name}</strong>{r.reason ? ` - ${r.reason}` : ""}</li>)}</ul>
          </div>
        )}
        <div className={card}>
          <h2 className="text-lg font-bold text-slate-900 mb-1">Documents</h2>
          <p className="text-xs text-slate-500 mb-4">Photo or PDF, up to 3 MB each. Experience Letter only if you worked before.</p>
          {form.experience.previousCompany ? (
            <p className="text-xs mb-4 rounded-lg px-3 py-2" style={{ background: "#fff7ed", color: "#9a3412", border: "1px solid #fdba74" }}>
              <strong>Resignation Letter</strong> (from {form.experience.previousCompany}): upload now, or within <strong>15 days of joining</strong>{gate.resignation?.deadline ? ` (by ${dmy(gate.resignation.deadline)})` : ""}. After that the app is locked until it is uploaded.
            </p>
          ) : null}
          {errBox}
          <div className="flex flex-col gap-2">
            {row.documents.map((d) => (
              <div key={d.name} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">{d.name}{OPTIONAL_DOCS.has(d.name) ? <span className="text-[11px] font-normal text-slate-400"> (optional)</span> : " *"}</span>
                  {badge(d.status)}
                </div>
                {d.fileName ? <div className="text-[11px] text-slate-500 truncate mt-0.5">{d.fileName}</div> : null}
                {d.status === "REJECTED" && d.rejectReason ? <div className="text-[11px] text-red-600 mt-0.5">Reason: {d.rejectReason}</div> : null}
                {d.status !== "VERIFIED" && (
                  <label className="mt-2 inline-flex items-center justify-center h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer" style={{ borderColor: accent, color: accent }}>
                    {uploading === d.name ? "Uploading…" : d.status === "PENDING" ? "Upload" : "Replace"}
                    <input type="file" accept="image/*,application/pdf" className="hidden" disabled={!!uploading} onChange={(e) => { void upload(d.name, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-4">
            <button type="button" onClick={() => { setError(""); setStep(SECTIONS.length - 1); }} className="flex-1 h-11 rounded-lg border border-slate-300 text-slate-700 font-semibold">Back</button>
            <button type="button" disabled={busy || !!uploading} onClick={() => void submit()} className="flex-1 h-11 rounded-lg text-white font-semibold disabled:opacity-60" style={accentStyle}>{busy ? "Submitting…" : "Submit to HR"}</button>
          </div>
          <p className="text-[11px] text-slate-400 mt-3 text-center">After you submit, the app opens. HR will verify your documents.</p>
        </div>
      </div>
    </div>
  );
}
