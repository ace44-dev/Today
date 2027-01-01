import { useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, FileText, Gavel, Pencil, Plus, Receipt, RefreshCw, Send, Trash2, Wallet } from "lucide-react";
import { usePaymentMethods } from "../lib/paymentMethods";
import { displayPhone } from "../lib/phone";
import {
  createExpense,
  updateExpense,
  updatePayment,
  createPayment,
  deleteExpense,
  deletePayment,
  getDebts,
  getDebtsPage,
  getExpensesPage,
  getPaymentsPage,
  sendDebtReminders,
  type DebtItem,
  type DebtReport,
  type Expense,
  type Payment,
  type PaymentMethod,
  type ReminderReport,
} from "../services/academicApi";
import FilialTag from "../components/FilialTag";
import { getGroups, getStudents, type Group, type Student } from "../services/api";
import { getUserRole } from "../services/auth";
import { downloadExpensesXlsx, downloadFinanceReport, printExpenses } from "../services/financeReport";
import { useLegal } from "../legal/useLegal";
import { createCase, hasOpenCase } from "../legal/legalStore";
import { formatIsoDate } from "../services/dates";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import FileUpload from "./FileUpload";
import { assetUrl } from "../services/siteApi";
import { Badge, ConfirmDialog, daysAgoIso, Dialog, downloadCsv, EmptyState, inputClass, money, primaryButton, secondaryButton, todayIso } from "./ui";
import MoneyInput from '../components/MoneyInput';
import MonthPlanCards from './MonthPlanCards';
import AccountantsPlanTable from '../accountant/AccountantsPlanTable';
import { ExpensesSection } from './AnalyticsBooksExpenses';
import FinanceGroupsTab from './FinanceGroupsTab';
import DayInput from '../components/DayInput';
import { hasText } from '../lib/alphabetFold';

type Tab = "payments" | "groups" | "debts" | "expenses";


/** `only="expenses"`: superadminning alohida Xarajatlar bo'limi (statistika + ro'yxat). */
export default function FinancePage({ only }: { only?: "expenses" } = {}) {
  const { methods: allMethods, label: methodLabel } = usePaymentMethods();
  const role = getUserRole();
  const isAdmin = role === "superadmin"; // yozuvlarni tahrirlash va o‘chirish faqat superadminda
  const canSeeAll = isAdmin || role === "accountant"; // xarajatlar
  const expensesOnly = only === "expenses";
  // superadminda xarajatlar alohida bo'limda, Moliya faqat pul tushumi, guruhlar va qarzdorlar
  const expensesTab = canSeeAll && !isAdmin;
  // Tab manzil satrida turadi (?tab=debts): havoladan kelganda va orqaga qaytganda ham töğri tab oçiladi.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("tab");
  const tab: Tab = expensesOnly ? "expenses"
    : wanted === "debts" || wanted === "payments" || wanted === "groups" ? wanted
    : wanted === "expenses" && expensesTab ? "expenses" : "payments";
  const setTab = (next: Tab) => setParams((current) => { const copy = new URLSearchParams(current); copy.set("tab", next); return copy; }, { replace: true });
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const [paymentQuery, setPaymentQuery] = useState("");
  const [method, setMethod] = useState("");
  const [expenseQuery, setExpenseQuery] = useState("");
  const [debtQuery, setDebtQuery] = useState("");
  const [debtGroup, setDebtGroup] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reminding, setReminding] = useState(false);
  const [reminderReport, setReminderReport] = useState<ReminderReport | null>(null);
  const [actionError, setActionError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [planKey, setPlanKey] = useState(0);
  const [editing, setEditing] = useState<{ kind: "payment"; row: Payment } | { kind: "expense"; row: Expense } | null>(null);
  const [adding, setAdding] = useState<"payment" | "expense" | null>(() => (new URLSearchParams(window.location.search).get("add") === "payment" ? "payment" : null));
  useLegal(); // yuridik bo'limga yuborilgan holat o'zgarganda qayta chizish

  const paymentSearch = useDebounced(paymentQuery.trim());
  const expenseSearch = useDebounced(expenseQuery.trim());
  const debtSearch = useDebounced(debtQuery.trim());

  const paymentsList = usePagedList<Payment, { totalAmount: number }>(
    (page, pageSize) => getPaymentsPage({ from, to, page, pageSize, q: paymentSearch, method }),
    [from, to, paymentSearch, method],
    20,
    tab === "payments",
  );
  const expensesList = usePagedList<Expense, { totalAmount: number }>(
    (page, pageSize) => getExpensesPage({ from, to, page, pageSize, q: expenseSearch }),
    [from, to, expenseSearch],
    20,
    tab === "expenses",
  );
  const debtsList = usePagedList<DebtItem, { totals: DebtReport["totals"] }>(
    (page, pageSize) => getDebtsPage({ page, pageSize, q: debtSearch, groupId: debtGroup }),
    [debtSearch, debtGroup],
    20,
    tab === "debts",
  );
  const activeList = tab === "payments" ? paymentsList : tab === "expenses" ? expensesList : tab === "debts" ? debtsList : null;
  const error = actionError || activeList?.error || "";
  const debts = debtsList.data;

  useEffect(() => {
    if (tab !== "debts" || groups.length > 0) return;
    void getGroups().then(setGroups).catch(() => undefined);
  }, [tab, groups.length]);

  const load = useCallback(async () => {
    setPlanKey((value) => value + 1);
    activeList?.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, paymentsList.reload, expensesList.reload, debtsList.reload]);

  async function remove(kind: "payment" | "expense", id: number) {
    if (!window.confirm("Yozuvni öçirişni tasdiqlaysizmi?")) return;
    setActionError("");
    try {
      if (kind === "payment") await deletePayment(id);
      else await deleteExpense(id);
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Öçirib bölmadi.");
    }
  }

  async function exportExcel() {
    setActionError("");
    setExporting(true);
    try {
      await downloadFinanceReport(from, to);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Hisobotni tayyorlab bölmadi.");
    } finally {
      setExporting(false);
    }
  }

  async function exportExpenses(kind: "xlsx" | "pdf") {
    setActionError("");
    setExporting(true);
    try {
      if (kind === "xlsx") await downloadExpensesXlsx(from, to);
      else await printExpenses(from, to);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Xarajatlarni tayyorlab bölmadi.");
    } finally {
      setExporting(false);
    }
  }

  const busy = activeList ? activeList.loading && activeList.items.length === 0 : false;

  const tabs: { value: Tab; label: string }[] = [
    { value: "payments", label: "Tuşumlar" },
    { value: "groups", label: "Guruhlar" },
    { value: "debts", label: "Qarzdorlar" },
    ...(expensesTab ? [{ value: "expenses" as const, label: "Xarajatlar" }] : []),
  ];
  const visibleDebts = debtsList.items;

  async function remind(ids?: string[]) {
    setReminding(true);
    setActionError("");
    try {
      setReminderReport(await sendDebtReminders(ids));
      setSelected(new Set());
      debtsList.reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Eslatma yuborib bölmadi.");
    } finally {
      setReminding(false);
    }
  }

  async function sendToLegal(item: DebtItem) {
    const result = await createCase({
      source: "finance", category: item.monthsBehind >= 2 ? "refusal" : "debt", priority: item.monthsBehind >= 3 ? "high" : "normal",
      title: `Kurs puli tölanmagan (${item.monthsBehind} oy)`,
      description: `Telefon: ${item.phone || "—"}${item.parentPhone ? `, ota-ona: ${item.parentPhone}` : ""}. Kutilgan ${money(item.expected)}, tölangan ${money(item.paid)}.`,
      studentId: item.studentId, studentName: item.fullName, groupName: item.groups, amount: item.debt,
    });
    setActionError(result.ok ? "" : result.error);
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function exportDebts() {
    setActionError("");
    try {
      // CSV — joriy sahifa emas, filtrga mos barcha qarzdorlar
      const term = debtSearch.toLowerCase();
      const report = await getDebts(debtGroup ? Number(debtGroup) : undefined);
      const rows = report.items.filter(
        (item) => !term || hasText(`${item.fullName} ${item.groups} ${item.phone} ${item.parentPhone}`, term),
      );
      downloadCsv(
        `qarzdorlar-${todayIso()}.csv`,
        ["Öquvçi", "Telefon", "Ota-ona telefoni", "Guruh", "Kutilgan", "Tölangan", "Qarz", "Neça oy", "Oxirgi tölov"],
        rows.map((item) => [item.fullName, item.phone, item.parentPhone, item.groups, item.expected, item.paid, item.debt, item.monthsBehind, item.lastPaymentAt ?? ""]),
      );
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "CSV tayyorlab bölmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon">{expensesOnly ? <Receipt size={24} /> : <Wallet size={24} />}</span>
        <div>
          <h2>{expensesOnly ? "Xarajatlar" : "Moliya"}</h2>
          <p>{expensesOnly ? "Markaz xarajatlari: nimaga, qancha va qaçon ketgani." : isAdmin ? "Moliyaviy ahvol, öquvçilar tölovlari, guruhlar va qarzdorlar." : "Öquvçilar tölovlari, xarajatlar va oylik xulosa."}</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className={secondaryButton}><RefreshCw size={16} /> Yangilaş</button>
          {canSeeAll && !expensesOnly && <button type="button" onClick={() => void exportExcel()} disabled={exporting} title={`Davr: ${from} — ${to}`} className={secondaryButton}><Download size={16} /> {exporting ? "Tayyorlanmoqda…" : "Excel hisobot"}</button>}
          {tab === "debts" && <button type="button" onClick={() => void exportDebts()} disabled={debtsList.total === 0} className={secondaryButton}><Download size={16} /> CSV</button>}
          {tab === "payments" && <button type="button" onClick={() => setAdding("payment")} className={primaryButton}><Plus size={16} /> Tölov qabul qiliş</button>}
          {(expensesOnly || tab === "expenses") && <>
            <button type="button" onClick={() => void exportExpenses("xlsx")} disabled={exporting} title={`Davr: ${formatIsoDate(from)} — ${formatIsoDate(to)}`} className={secondaryButton}><Download size={16} /> Excel</button>
            <button type="button" onClick={() => void exportExpenses("pdf")} disabled={exporting} title="Çop etiş oynasida «PDF sifatida saqlaş» ni tanlang" className={secondaryButton}><FileText size={16} /> PDF</button>
          </>}
          {tab === "expenses" && <button type="button" onClick={() => setAdding("expense")} className={primaryButton}><Plus size={16} /> Xarajat</button>}
        </div>
      </div>

      <ErrorNote message={error} />

      {expensesOnly ? <div className="an-page mb-4"><ExpensesSection from={from} to={to} refreshKey={planKey} withList={false} /></div>
        : role === "accountant" || role === "chief_accountant" ? <MonthPlanCards refreshKey={planKey} />
        : role === "superadmin" && <div className="mb-4"><AccountantsPlanTable /></div>}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className={`flex gap-2${expensesOnly ? " invisible" : ""}`}>
          {!expensesOnly && tabs.map((item) => (
            <button key={item.value} type="button" aria-pressed={tab === item.value} onClick={() => setTab(item.value)} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${tab === item.value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}>{item.label}</button>
          ))}
        </div>
        {tab !== "groups" && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
            {tab === "payments" && <SearchBox value={paymentQuery} onChange={setPaymentQuery} placeholder="Öquvçi yoki izoh" label="Tölovlarni qidiriş" className="w-56" />}
            {tab === "payments" && (
              <FilterSelect label="Usul" value={method} onChange={setMethod} options={allMethods.map(({ key, label }) => ({ value: key, label }))} />
            )}
            {tab === "expenses" && <SearchBox value={expenseQuery} onChange={setExpenseQuery} placeholder="Tur yoki izoh" label="Xarajatlarni qidiriş" className="w-56" />}
            {tab === "debts" && <SearchBox value={debtQuery} onChange={setDebtQuery} placeholder="Ism, guruh yoki telefon" label="Qarzdorni qidiriş" className="w-60" />}
            {tab === "debts" && (
              <FilterSelect label="Guruh" value={debtGroup} onChange={setDebtGroup} options={groups.map((group) => ({ value: String(group.id), label: group.name }))} />
            )}
            {tab !== "debts" && <span className="flex items-center gap-1.5"><DayInput aria-label="Boşlaniş sanasi" value={from} max={to} onChange={(v) => v && setFrom(v)} className="w-28 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
            <span className="text-gray-400">—</span>
            <DayInput aria-label="Tugaş sanasi" value={to} min={from} onChange={(v) => v && setTo(v)} className="w-28 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" /></span>}
          </div>
        )}
      </div>

      {tab === "groups" ? <FinanceGroupsTab /> : <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {busy ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : tab === "payments" ? (
          paymentsList.total === 0 ? (
            <EmptyState icon={<Wallet size={34} />} title="Tölovlar yöq" text="Tanlangan davrda tölov qabul qilinmagan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-5 py-4">Sana</th><th className="px-5 py-4">Öquvçi</th><th className="px-5 py-4">Guruh</th><th className="px-5 py-4">Usul</th><th className="px-5 py-4 text-right">Summa</th>{isAdmin && <th className="px-5 py-4" />}</tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paymentsList.items.map((p) => (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{formatIsoDate(p.paidAt)}<span className="ml-2 text-xs text-gray-500">· kiritilgan {enteredAt(p.createdAt)}</span></td>
                      <td className="px-5 py-4"><strong className="text-gray-900"><FilialTag id={p.filialId} />{p.studentName}</strong>{p.note && <span className="block text-xs text-gray-500">{p.note}</span>}{p.receiptUrl && <a href={assetUrl(p.receiptUrl)} target="_blank" rel="noreferrer" className="block text-xs font-semibold text-green-700 hover:underline">Çek</a>}</td>
                      <td className="px-5 py-4 text-gray-700">{p.groupName ?? "—"}</td>
                      <td className="px-5 py-4"><Badge className="bg-gray-100 text-gray-700">{methodLabel(p.method)}</Badge></td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-900">{money(p.amount)}</td>
                      {isAdmin && <td className="whitespace-nowrap px-5 py-4 text-right"><button type="button" aria-label="Tölovni tahrirlaş" onClick={() => setEditing({ kind: "payment", row: p })} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><Pencil size={15} /></button><button type="button" aria-label="Tölovni öçiriş" onClick={() => void remove("payment", p.id)} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button></td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="bg-gray-50 font-bold text-gray-900"><td className="px-5 py-3" colSpan={4}>Jami ({paymentsList.total} ta)</td><td className="whitespace-nowrap px-5 py-3 text-right">{money(paymentsList.data?.totalAmount ?? 0)}</td>{isAdmin && <td />}</tr></tfoot>
              </table>
              <Pagination page={paymentsList.page} pageSize={paymentsList.pageSize} total={paymentsList.total} onPage={paymentsList.setPage} onPageSize={paymentsList.setPageSize} disabled={paymentsList.loading} />
            </div>
          )
        ) : tab === "debts" ? (
          !debts || debtsList.total === 0 ? (
            <EmptyState icon={<Wallet size={34} />} title="Qarzdorlar yöq" text="Faol guruhlardagi barça öquvçilar tölovi joyida (yoki guruhlarga oylik narx belgilanmagan)." />
          ) : (
            <div className="overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                <p className="text-sm text-gray-600"><strong className="text-red-600">{money(debts.totals.debt)}</strong> umumiy qarz · {debts.totals.students} ta öquvçi</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={reminding} onClick={() => void remind(selected.size > 0 ? [...selected] : undefined)} className={primaryButton}>
                    <Send size={16} /> {reminding ? "Yuborilmoqda…" : selected.size > 0 ? `Eslatma yuboriş (${selected.size})` : "Hammasiga eslatma"}
                  </button>
                </div>
              </div>
              {reminderReport && (
                <div role="status" className={`mx-5 mt-4 rounded-xl px-4 py-3 text-sm ${reminderReport.summary.failed > 0 ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
                  {reminderReport.delivers
                    ? `Yuborildi: ${reminderReport.summary.sent}`
                    : `SMS provayder sozlanmagan, xabarlar faqat jurnalga yozildi: ${reminderReport.summary.logged}`}
                  {reminderReport.summary.skipped > 0 && ` · ötkazib yuborildi: ${reminderReport.summary.skipped} (telefon yöq yoki yaqinda yuborilgan)`}
                  {reminderReport.summary.failed > 0 && ` · xato: ${reminderReport.summary.failed}`}
                </div>
              )}
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="w-10 px-5 py-4"><input type="checkbox" aria-label="Hammasini tanlaş" checked={visibleDebts.length > 0 && visibleDebts.every((d) => selected.has(d.studentId))} onChange={(e) => setSelected(e.target.checked ? new Set(visibleDebts.map((d) => d.studentId)) : new Set())} /></th><th className="px-5 py-4">Öquvçi</th><th className="px-5 py-4">Guruh</th><th className="px-5 py-4 text-right">Kutilgan</th><th className="px-5 py-4 text-right">Tölangan</th><th className="px-5 py-4 text-right">Qarz</th><th className="px-5 py-4">Keçikiş</th><th className="px-5 py-4">Oxirgi tölov</th><th className="px-5 py-4">Eslatma</th><th className="px-5 py-4">Yuridik</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleDebts.map((item) => (
                    <tr key={item.studentId}>
                      <td className="px-5 py-4"><input type="checkbox" aria-label={`${item.fullName} ni tanlaş`} checked={selected.has(item.studentId)} onChange={() => toggle(item.studentId)} /></td>
                      <td className="px-5 py-4"><strong className="text-gray-900">{item.fullName}</strong><span className="block text-xs text-gray-500">{item.phone}{item.parentPhone && ` · ota-ona: ${item.parentPhone}`}</span></td>
                      <td className="px-5 py-4 text-gray-700">{item.groups}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right text-gray-700">{money(item.expected)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right text-gray-700">{money(item.paid)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-red-600">{money(item.debt)}</td>
                      <td className="px-5 py-4"><Badge className={item.monthsBehind >= 2 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}>{item.monthsBehind} oy</Badge></td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{item.lastPaymentAt ? formatIsoDate(item.lastPaymentAt) : "—"}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{item.lastReminderAt ? formatIsoDate(item.lastReminderAt.slice(0, 10)) : "—"}</td>
                      <td className="px-5 py-4">{hasOpenCase(item.studentId) ? <Badge className="bg-amber-50 text-amber-700">Yuborilgan</Badge> : <button type="button" onClick={() => sendToLegal(item)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"><Gavel size={14} /> Yuridikka</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination page={debtsList.page} pageSize={debtsList.pageSize} total={debtsList.total} onPage={debtsList.setPage} onPageSize={debtsList.setPageSize} disabled={debtsList.loading} />
              <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">Kutilgan = guruhning oylik narxi × guruhga qöşilgan oydan hozirgi oygaça oylar soni (joriy oy ham kiradi). Narx belgilanmagan guruhlar hisobga olinmaydi.</p>
            </div>
          )
        ) : tab === "expenses" ? (
          expensesList.total === 0 ? (
            <EmptyState icon={<Wallet size={34} />} title="Xarajatlar yöq" text="Tanlangan davrda xarajat kiritilmagan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-5 py-4">Sana</th><th className="px-5 py-4">Turi</th><th className="px-5 py-4">Nimaga</th><th className="px-5 py-4 text-right">Summa</th><th className="px-5 py-4" /></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {expensesList.items.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{formatIsoDate(e.spentAt)}</td>
                      <td className="px-5 py-4 font-semibold text-gray-900"><FilialTag id={e.filialId} />{e.category}</td>
                      <td className="px-5 py-4 text-gray-600">{e.note || "—"}{e.receiptUrl && <a href={assetUrl(e.receiptUrl)} target="_blank" rel="noreferrer" className="ml-2 text-xs font-semibold text-green-700 hover:underline">Çek</a>}{!e.receiptUrl && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Çek yöq</span>}{e.createdByName && <span className="block text-xs text-gray-400">Yozgan: {e.createdByName}</span>}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-900">{money(e.amount)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">{isAdmin && <button type="button" aria-label="Xarajatni tahrirlaş" onClick={() => setEditing({ kind: "expense", row: e })} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><Pencil size={15} /></button>}{isAdmin && <button type="button" aria-label="Xarajatni öçiriş" onClick={() => void remove("expense", e.id)} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="bg-gray-50 font-bold text-gray-900"><td className="px-5 py-3" colSpan={3}>Jami ({expensesList.total} ta)</td><td className="whitespace-nowrap px-5 py-3 text-right">{money(expensesList.data?.totalAmount ?? 0)}</td><td /></tr></tfoot>
              </table>
              <Pagination page={expensesList.page} pageSize={expensesList.pageSize} total={expensesList.total} onPage={expensesList.setPage} onPageSize={expensesList.setPageSize} disabled={expensesList.loading} />
            </div>
          )
        ) : null}
      </div>}

      {adding === "payment" && <PaymentDialog onClose={() => setAdding(null)} onSaved={() => { setAdding(null); void load(); }} />}
      {editing?.kind === "payment" && <EditPaymentDialog row={editing.row} methods={allMethods} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      {editing?.kind === "expense" && <EditExpenseDialog row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      {adding === "expense" && <ExpenseDialog onClose={() => setAdding(null)} onSaved={() => { setAdding(null); void load(); }} />}
    </div>
  );
}

/** Tizimga kiritilgan vaqt: "16.12.2026 21:07". Pul olingan sana alohida ustunda. */
function enteredAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function PaymentDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [students, setStudents] = useState<Student[] | null>(null);
  const [studentId, setStudentId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [amount, setAmount] = useState("");
  const { active: activeMethods } = usePaymentMethods();
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paidAt, setPaidAt] = useState(todayIso());
  const [receiptUrl, setReceiptUrl] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStudents()
      .then(setStudents)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Öquvçilarni yuklab bölmadi."));
  }, []);

  const student = students?.find((s) => s.id === studentId);
  const found = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!students || text.length < 2) return [];
    const digits = text.replace(/\D/g, "");
    return students
      .filter((s) => hasText(s.fullName, text) || (digits.length >= 3 && [s.phone1, s.phone2].some((phone) => phone?.replace(/\D/g, "").includes(digits))))
      .slice(0, 8);
  }, [students, query]);

  /** Forma to'lgach avval tasdiqlash oynasi chiqadi; to'lov faqat "Tasdiqlayman" bosilganda saqlanadi. */
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setConfirming(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await createPayment({
        studentId,
        groupId: groupId ? Number(groupId) : undefined,
        amount: Number(amount),
        method,
        paidAt,
        receiptUrl: receiptUrl || undefined,
      });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tölovni saqlab bölmadi.");
      setSaving(false);
      setConfirming(false);
    }
  }

  if (confirming && student) {
    const groupName = student.groups.find((g) => String(g.id) === groupId)?.name;
    const methodLabel = activeMethods.find((m) => m.key === method)?.label ?? method;
    const rows: [string, string][] = [
      ["Öquvçi", student.fullName],
      ...(groupName ? [["Guruh", groupName] as [string, string]] : []),
      ["Summa", money(Number(amount))],
      ["Usul", methodLabel],
      ["Qabul qilingan sana", paidAt],
    ];
    return (
      <ConfirmDialog title="Tölovni tasdiqlaysizmi?" description="Saqlagandan keyin to‘lov kassaga yoziladi. Ma‘lumotlarni tekşiring." rows={rows} busy={saving} error={error}
        onBack={() => setConfirming(false)} onConfirm={() => void save()} onClose={onClose} />
    );
  }

  return (
    <Dialog title="Tölov qabul qiliş" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <div className="text-sm font-semibold text-gray-700">
        Öquvçi
        {student ? (
          <div className="mt-1.5 flex items-center justify-between gap-3 rounded-[10px] border border-green-200 bg-green-50 px-3.5 py-2.5">
            <span className="min-w-0 truncate font-semibold text-gray-900">{student.fullName}<span className="ml-2 font-normal text-gray-500">{displayPhone(student.phone1)}</span></span>
            <button type="button" onClick={() => { setStudentId(""); setGroupId(""); setQuery(""); }} className="shrink-0 text-xs font-semibold text-green-700 hover:underline">Özgartiriş</button>
          </div>
        ) : (
          <div className="relative">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={students ? "Ism yoki telefon raqamini yozing…" : "Yuklanmoqda…"}
              disabled={!students}
              className={`mt-1.5 ${inputClass}`}
            />
            {query.trim().length >= 2 && (
              <ul className="mt-1.5 max-h-60 overflow-y-auto rounded-[10px] border border-gray-200 bg-white shadow-sm">
                {found.length === 0 && <li className="px-3.5 py-3 text-sm font-normal text-gray-500">Topilmadi</li>}
                {found.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => { setStudentId(s.id); setGroupId(s.groups.length === 1 ? String(s.groups[0].id) : ""); }} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-gray-50">
                      <span className="min-w-0 truncate font-semibold text-gray-900">{s.fullName}</span>
                      <span className="shrink-0 font-normal text-gray-500">{displayPhone(s.phone1)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {student && student.groups.length > 0 && (
        <label className="block text-sm font-semibold text-gray-700">Guruh
          <select required value={groupId} onChange={(e) => setGroupId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            <option value="" disabled>Guruhni tanlang</option>
            {student.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Summa (söm)
          <MoneyInput decimals required min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Usul
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            {activeMethods.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Tölovni qabul qilgan sana
        <DayInput required max={todayIso()} value={paidAt} onChange={(v) => setPaidAt(v)} className={`mt-1.5 ${inputClass}`} />
        <span className="mt-1 block text-xs font-normal text-gray-500">
          {paidAt === todayIso() ? "Bugun qabul qilingan." : "Pul boşqa kuni olingan. Tizimga kiritilgan sana (bugun) alohida saqlanadi."}
        </span>
      </label>
      <FileUpload kind="image" label="Çek rasmi (ixtiyoriy)" value={receiptUrl} onChange={setReceiptUrl} aspect="aspect-[3/4]" />
      <button type="submit" disabled={saving || !studentId} className={`${primaryButton} w-full justify-center`}>Tölovni saqlaş</button>
    </Dialog>
  );
}

/** Superadmin: to'lovni tahrirlash. O'quvchi va guruh o'zgarmaydi (xato bo'lsa öçirib qayta kiritiladi). */
function EditPaymentDialog({ row, methods, onClose, onSaved }: { row: Payment; methods: { key: string; label: string; active: boolean }[]; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(row.amount));
  const [method, setMethod] = useState<string>(row.method);
  const [paidAt, setPaidAt] = useState(row.paidAt.slice(0, 10));
  const [note, setNote] = useState(row.note ?? "");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const methodLabel = (key: string) => methods.find((m) => m.key === key)?.label ?? key;
  const changes: [string, string][] = [];
  if (Number(amount) !== Number(row.amount)) changes.push(["Summa", `${money(Number(row.amount))} → ${money(Number(amount))}`]);
  if (paidAt !== row.paidAt.slice(0, 10)) changes.push(["Sana", `${row.paidAt.slice(0, 10)} → ${paidAt}`]);
  if (method !== row.method) changes.push(["Usul", `${methodLabel(row.method)} → ${methodLabel(method)}`]);
  if (note.trim() !== (row.note ?? "").trim()) changes.push(["Izoh", "özgardi"]);

  /** Özgarish bölsa avval tasdiqlash oynasi chiqadi (eski → yangi); özgarmagan bölsa oyna yopiladi. */
  function submit(event: FormEvent) {
    event.preventDefault();
    if (changes.length === 0) { onClose(); return; }
    setError("");
    setConfirming(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await updatePayment(row.id, { amount: Number(amount), method, paidAt, note: note.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tölovni saqlab bölmadi.");
      setSaving(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <ConfirmDialog title="Özgarişni tasdiqlaysizmi?" description="Reja va KPI qayta hisoblanadi. Eski va yangi qiymatlarni tekşiring."
        rows={[["Öquvçi", row.studentName], ...changes]} busy={saving} error={error} onBack={() => setConfirming(false)} onConfirm={() => void save()} onClose={onClose} />
    );
  }

  return (
    <Dialog title={`Tölovni tahrirlaş: ${row.studentName}`} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Summa (söm)
          <MoneyInput decimals required min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Sana
          <DayInput required max={todayIso()} value={paidAt} onChange={(v) => setPaidAt(v)} className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Usul
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          {methods.filter((m) => m.active || m.key === row.method).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Izoh
        <textarea maxLength={1000} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <p className="text-xs text-gray-500">Öquvçi yoki guruh xato bölsa, tölovni öçirib qayta kiriting. Reja va KPI qayta hisoblanadi.</p>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
    </Dialog>
  );
}

/** Superadmin: xarajatni tahrirlash. */
function EditExpenseDialog({ row, onClose, onSaved }: { row: Expense; onClose: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState(row.category);
  const [amount, setAmount] = useState(String(row.amount));
  const [spentAt, setSpentAt] = useState(row.spentAt.slice(0, 10));
  const [note, setNote] = useState(row.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateExpense(row.id, { category: category.trim(), amount: Number(amount), spentAt, note: note.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xarajatni saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Xarajatni tahrirlaş" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">Turi
        <input required list="expense-categories-edit" minLength={2} maxLength={100} value={category} onChange={(e) => setCategory(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        <datalist id="expense-categories-edit">{["Ijara", "Maoş", "Kommunal", "Reklama", "Jihoz", "Boşqa"].map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Summa (söm)
          <MoneyInput decimals required min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Sana
          <DayInput required max={todayIso()} value={spentAt} onChange={(v) => setSpentAt(v)} className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Nimaga işlatildi
        <textarea required minLength={5} maxLength={1000} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
    </Dialog>
  );
}

function ExpenseDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [spentAt, setSpentAt] = useState(todayIso());
  const [note, setNote] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  /** Forma to'lgach tasdiqlash oynasi chiqadi; xarajat faqat "Tasdiqlayman" bosilganda saqlanadi. */
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setConfirming(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await createExpense({ category: category.trim(), amount: Number(amount), spentAt, note: note.trim(), receiptUrl: receiptUrl || undefined, method });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xarajatni saqlab bölmadi.");
      setSaving(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <ConfirmDialog title="Xarajatni tasdiqlaysizmi?" description="Naqd xarajat kassa qoldig‘idan ayriladi. Ma‘lumotlarni tekşiring."
        rows={[["Turi", category.trim()], ["Summa", money(Number(amount))], ["Qaysi puldan", method === "cash" ? "Naqd" : "Karta"], ["Sana", spentAt], ["Sabab", note.trim()]]}
        busy={saving} error={error} onBack={() => setConfirming(false)} onConfirm={() => void save()} onClose={onClose} />
    );
  }

  return (
    <Dialog title="Yangi xarajat" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">Turi
        <input required list="expense-categories" minLength={2} maxLength={100} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ijara, maoş, kommunal…" className={`mt-1.5 ${inputClass}`} />
        <datalist id="expense-categories">{["Ijara", "Maoş", "Kommunal", "Reklama", "Jihoz", "Boşqa"].map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Summa (söm)
          <MoneyInput decimals required min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Sana
          <DayInput required max={todayIso()} value={spentAt} onChange={(v) => setSpentAt(v)} className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <div className="flex gap-2" role="group" aria-label="Qaysi puldan">
        {(["cash", "card"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMethod(m)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold ${method === m ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 text-gray-700"}`}>{m === "cash" ? "Naqd (kassadan)" : "Karta yoki hisobdan"}</button>
        ))}
      </div>
      <label className="block text-sm font-semibold text-gray-700">Nimaga işlatildi
        <textarea required minLength={5} maxLength={1000} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: dekabr ijarasi, 2-xona uçun 4 ta stul" className={`mt-1.5 ${inputClass}`} />
        <span className="mt-1 block text-xs font-normal text-gray-500">Har xarajatga aniq sababi yoziladi: Yoshulli statistikada shuni köradi.</span>
      </label>
      <FileUpload kind="image" label="Çek yoki hujjat rasmi (ixtiyoriy)" value={receiptUrl} onChange={setReceiptUrl} aspect="aspect-[3/4]" />
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
    </Dialog>
  );
}

