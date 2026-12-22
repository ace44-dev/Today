import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Boxes, Receipt, TrendingUp, Wallet } from "lucide-react";
import { getBookEconomics, getExpenseStats, type BookEconomics, type ExpenseStats } from "../services/academicApi";
import { Columns, Num, Shares } from "./analytics-charts";
import { compact, pctText } from "./analytics-utils";

const som = (value: number) => `${value < 0 ? "−" : ""}${compact(Math.abs(value))} söm`;
const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
const monthLabel = (value: string) => `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(2, 4)}`;
const fullDate = (value: string) => `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;

function Card({ title, note, children, wide }: { title: string; note?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`an-card${wide ? " is-wide" : ""}`}>
      <div className="an-card-head"><div><h3>{title}</h3>{note && <p>{note}</p>}</div></div>
      {children}
    </section>
  );
}

function Kpi({ icon, label, value, hint, tone = "navy" }: { icon: ReactNode; label: string; value: number; hint?: ReactNode; tone?: "navy" | "green" | "red" | "amber" }) {
  return (
    <div className={`an-kpi is-${tone}`}>
      <div className="an-kpi-top"><span className="an-chip">{icon}</span><span className="an-kpi-label">{label}</span></div>
      <strong className="an-kpi-value"><Num value={value} format={som} /></strong>
      <span className="an-kpi-foot">{hint && <small>{hint}</small>}</span>
    </div>
  );
}

function useLoaded<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ data: T | null; error: string; key: string }>({ data: null, error: "", key: "" });
  useEffect(() => {
    let alive = true;
    load().then((data) => { if (alive) setState({ data, error: "", key }); }).catch((cause) => { if (alive) setState({ data: null, error: cause instanceof Error ? cause.message : "Yuklab bölmadi.", key }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : "" };
}

/** Kitoblar: nashriyotdan olingan, o'quvchilarga sotilgan, sof foyda va foiz, sotilmay qolgan qoldiq. */
export function BooksSection({ from, to }: { from: string; to: string }) {
  const { data, error } = useLoaded<BookEconomics>(() => getBookEconomics(from, to), `${from}|${to}`);
  if (error) return <p role="alert" className="an-error">{error}</p>;
  if (!data) return <div className="an-skeleton" aria-busy="true" style={{ height: 160 }} />;
  const t = data.totals;
  return (
    <>
      <h3 className="an-section-title">Kitoblar: olingan, sotilgan va foyda</h3>
      <div className="an-kpis">
        <Kpi icon={<BookOpen size={18} />} label="Nashriyotdan olingan" value={t.boughtCost} hint={data.central ? `${t.boughtQty} ta kitob · ombor qabul qilgan` : "markaziy: barcha filiallarda ko‘rinadi"} tone="amber" />
        <Kpi icon={<Wallet size={18} />} label="Öquvçilarga sotilgan" value={t.revenue} hint={`${t.soldQty} ta · tölangani ${compact(t.collected)}`} tone="green" />
        <Kpi icon={<TrendingUp size={18} />} label="Sof foyda" value={t.profit} hint={t.margin === null ? "sotuv yöq" : `foyda ulushi ${pctText(t.margin)}`} tone={t.profit < 0 ? "red" : "green"} />
        <Kpi icon={<Boxes size={18} />} label="Sotilmay qolgan" value={t.stockCost} hint={data.central ? `${t.stockQty} ta · sotilsa ${compact(t.stockSale)} söm` : "markaziy qoldiq"} tone={t.stockQty > 0 ? "amber" : "navy"} />
        {t.supplierOwed !== null && <Kpi icon={<Receipt size={18} />} label="Nashriyotga qarz" value={t.supplierOwed} hint={`bu davrda tölangan ${compact(t.supplierPaid ?? 0)}`} tone={t.supplierOwed > 0 ? "red" : "navy"} />}
      </div>
      <Card title="Kitoblar böyiça" note="Foyda = sotuv summasi − sotilganning nashriyotdan olingan narxi. Sotilmagan va davrda sotilmagan kitoblar belgilanadi" wide>
        {data.books.length === 0 ? <p className="an-empty">Kitob yöq.</p> : (
          <div className="an-scroll">
            <table className="an-table">
              <thead><tr><th>Kitob</th><th>Olish / sotiş</th><th>Olingan</th><th>Sotilgan</th><th>Sotuv</th><th>Foyda</th><th>%</th><th>Qoldiq</th></tr></thead>
              <tbody>
                {data.books.map((book) => (
                  <tr key={book.id}>
                    <td>{book.title}{book.neverSold ? <span className="an-tag is-bad">sotilmagan</span> : book.idle ? <span className="an-tag is-warn">davrda sotilmagan</span> : null}</td>
                    <td>{compact(book.buyPrice)} / {compact(book.salePrice)}</td>
                    <td>{data.central ? `${book.boughtQty} ta` : "—"}</td>
                    <td>{book.soldQty} ta</td>
                    <td>{som(book.revenue)}</td>
                    <td className={book.profit > 0 ? "an-pos" : book.profit < 0 ? "an-neg" : ""}>{som(book.profit)}</td>
                    <td>{pctText(book.margin)}</td>
                    <td>{data.central ? <>{book.stockQty} ta{book.stockQty > 0 && <small> · {compact(book.stockCost)}</small>}</> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

/** Xarajatlar statistikasi: kategoriya ulushi va o'zgarish, 12 oylik dinamika, eng katta xarajatlar, filiallar. */
export function ExpensesSection({ from, to }: { from: string; to: string }) {
  const { data, error } = useLoaded<ExpenseStats>(() => getExpenseStats(from, to), `${from}|${to}`);
  if (error) return <p role="alert" className="an-error">{error}</p>;
  if (!data) return <div className="an-skeleton" aria-busy="true" style={{ height: 160 }} />;
  const change = data.prevTotal > 0 ? Math.round(((data.total - data.prevTotal) / data.prevTotal) * 1000) / 10 : null;
  return (
    <>
      <h3 className="an-section-title">Xarajatlar statistikasi</h3>
      <div className="an-kpis">
        <Kpi icon={<Receipt size={18} />} label="Jami xarajat" value={data.total} hint={`${data.count} ta xarajat`} tone="amber" />
        <Kpi icon={<TrendingUp size={18} />} label="Oldingi davr" value={data.prevTotal} hint={change === null ? "taqqoslaş yöq" : `${change > 0 ? "+" : ""}${String(change).replace(".", ",")}% özgarişi`} tone={change !== null && change > 0 ? "red" : "navy"} />
        <Kpi icon={<Wallet size={18} />} label="Eng katta kategoriya" value={data.categories[0]?.amount ?? 0} hint={data.categories[0] ? `${data.categories[0].label} · ${pctText(data.categories[0].share)}` : "xarajat yöq"} />
      </div>
      <div className="an-grid">
        <Card title="Kategoriya böyiça" note="Uluş va oldingi davrga nisbatan özgariş">
          {data.categories.length === 0 ? <p className="an-empty">Bu davrda xarajat yöq.</p> : (
            <table className="an-table">
              <thead><tr><th>Kategoriya</th><th>Summa</th><th>Uluş</th><th>Oldingi</th></tr></thead>
              <tbody>{data.categories.map((row) => (
                <tr key={row.label}><td>{row.label}<small> · {row.count} ta</small></td><td>{som(row.amount)}</td><td>{pctText(row.share)}</td><td>{som(row.prev)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </Card>
        <Card title="Xarajatlar ro'yxati" note="Nimaga ketgani: sana, kategoriya va izoh (oxirgi 40 tasi)">
          {data.top.length === 0 ? <p className="an-empty">Bu davrda xarajat yöq.</p> : (
            <table className="an-table">
              <thead><tr><th>Sana</th><th>Nimaga</th><th>Izoh</th><th>Summa</th></tr></thead>
              <tbody>{data.top.map((row) => <tr key={row.id}><td>{fullDate(row.date)}</td><td>{row.category}</td><td>{row.note || "—"}</td><td>{som(row.amount)}</td></tr>)}</tbody>
            </table>
          )}
        </Card>
      </div>
      <Card title="Oxirgi 12 oy" note="Oylik xarajat" wide>
        <Columns height={200} every={2} items={data.months.map((row) => ({ label: monthLabel(row.month), parts: [{ key: "e", name: "Xarajat", value: row.amount, color: "#d9a441" }] }))} />
      </Card>
      {data.byFilial.length > 1 && (
        <Card title="Filiallar böyiça" note="Tanlangan davrda">
          <Shares format={som} rows={data.byFilial.map((row) => ({ label: row.name, value: row.amount }))} empty="Bu davrda xarajat yöq." />
        </Card>
      )}
    </>
  );
}
