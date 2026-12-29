import { useState } from 'react';
import { FileCheck2, FileText } from 'lucide-react';
import { flagResult, typeById } from '../results/resultsStore';
import { useResults } from '../results/useResults';
import '../teacher/teacher-results.css';
import { EmptyState, PageHeader } from './ui';
import { dmy } from '../services/dates';

export default function ResultsReviewPage() {
  const { results } = useResults();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function flag(id: string) {
    setError(''); setNotice('');
    const outcome = await flagResult(id, reasons[id] ?? '');
    if (!outcome.ok) { setError(outcome.error); return; }
    setNotice('Natija notöğri deb belgilandi. KPI bekor qilindi va öqituvçiga ogohlantiriş yuborildi.');
    setReasons((current) => ({ ...current, [id]: '' }));
  }

  return <div className="results-page results-review">
    <PageHeader icon={<FileCheck2 size={24} />} title="Natijalar tekşiruvi" description="Öqituvçilar yuklagan natijalarni tekşiring. Notöğri ma’lumot topilsa, KPI bekor qilinadi va öqituvçiga ogohlantiriş beriladi." />
    {error && <p className="results-alert" role="alert">{error}</p>}
    {notice && <p className="results-notice" role="status">{notice}</p>}
    <section className="results-list">
      {results.length === 0 ? <EmptyState icon={<FileCheck2 size={30} />} title="Hali natija yöq" text="Öqituvçi öquvçisining sertifikat yoki olimpiada natijasini yuklasa, şu yerda tekşirasiz." /> : <table>
        <thead><tr><th>Sana</th><th>Öqituvçi</th><th>Öquvçi</th><th>Natija</th><th>Fayl</th><th>KPI</th><th>Tekşiruv</th></tr></thead>
        <tbody>{results.map((result) => <tr key={result.id}>
          <td>{dmy(new Date(result.createdAt))}</td>
          <td>{result.teacherName}</td>
          <td><strong>{result.studentName}</strong><br /><small>{result.groupName}</small></td>
          <td>{typeById(result.typeId).label}<br /><small>{result.score} · {result.examDate}{result.organization ? ` · ${result.organization}` : ''}{result.certificateNo ? ` · №${result.certificateNo}` : ''}</small></td>
          <td>{result.file ? <a href={result.file.url} target="_blank" rel="noreferrer"><FileText size={15} /> {result.file.name}</a> : '—'}</td>
          <td>{result.flag ? <b className="results-side is-revoked">0 (bekor)</b> : `+${result.kpi}`}</td>
          <td>{result.flag
            ? <small>Notöğri: {result.flag.reason}<br />({result.flag.by})</small>
            : <div className="flag-box"><input placeholder="Nima notöğri?" value={reasons[result.id] ?? ''} onChange={(e) => setReasons((current) => ({ ...current, [result.id]: e.target.value }))} /><button type="button" onClick={() => void flag(result.id)}>Notöğri deb belgilaş</button></div>}</td>
        </tr>)}</tbody>
      </table>}
    </section>
  </div>;
}
