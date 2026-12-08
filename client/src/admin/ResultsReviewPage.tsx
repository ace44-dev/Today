import { useState } from 'react';
import { FileCheck2, FileText } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { flagResult, typeById } from '../results/resultsStore';
import { useResults } from '../results/useResults';
import '../teacher/teacher-results.css';
import { PageHeader } from './ui';

export default function ResultsReviewPage() {
  const { results } = useResults();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const reviewer = getAdminUser()?.fullName ?? 'Administrator';

  function flag(id: string) {
    setError(''); setNotice('');
    const outcome = flagResult(id, reasons[id] ?? '', reviewer);
    if (!outcome.ok) { setError(outcome.error); return; }
    setNotice('Natija noto‘g‘ri deb belgilandi. KPI bekor qilindi va o‘qituvchiga ogohlantirish yuborildi.');
    setReasons((current) => ({ ...current, [id]: '' }));
  }

  return <div className="results-page results-review">
    <PageHeader icon={<FileCheck2 size={24} />} title="O‘qituvchi natijalari" description="O‘qituvchilar yuklagan natijalarni tekshiring. Noto‘g‘ri ma’lumot topilsa, KPI bekor qilinadi va o‘qituvchiga ogohlantirish beriladi." />
    {error && <p className="results-alert" role="alert">{error}</p>}
    {notice && <p className="results-notice" role="status">{notice}</p>}
    <section className="results-list">
      {results.length === 0 ? <p className="results-empty">Hali natija yuklanmagan.</p> : <table>
        <thead><tr><th>Sana</th><th>O‘qituvchi</th><th>O‘quvchi</th><th>Natija</th><th>Fayl</th><th>KPI</th><th>Tekshiruv</th></tr></thead>
        <tbody>{results.map((result) => <tr key={result.id}>
          <td>{new Date(result.createdAt).toLocaleDateString('uz-UZ')}</td>
          <td>{result.teacherName}</td>
          <td><strong>{result.studentName}</strong><br /><small>{result.groupName}</small></td>
          <td>{typeById(result.typeId).label}<br /><small>{result.score} · {result.examDate}{result.organization ? ` · ${result.organization}` : ''}{result.certificateNo ? ` · №${result.certificateNo}` : ''}</small></td>
          <td>{result.file ? <a href={result.file.dataUrl} target="_blank" rel="noreferrer"><FileText size={15} /> {result.file.name}</a> : '—'}</td>
          <td>{result.flag ? <b className="results-side is-revoked">0 (bekor)</b> : `+${result.kpi}`}</td>
          <td>{result.flag
            ? <small>Noto‘g‘ri: {result.flag.reason}<br />({result.flag.by})</small>
            : <div className="flag-box"><input placeholder="Nima noto‘g‘ri?" value={reasons[result.id] ?? ''} onChange={(e) => setReasons((current) => ({ ...current, [result.id]: e.target.value }))} /><button type="button" onClick={() => flag(result.id)}>Noto‘g‘ri deb belgilash</button></div>}</td>
        </tr>)}</tbody>
      </table>}
    </section>
  </div>;
}
