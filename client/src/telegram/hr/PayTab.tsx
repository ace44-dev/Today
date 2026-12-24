import { useEffect, useState } from 'react';
import { hrPayslip, type HrPayslip } from './hrApi';
import { monthTitle } from './hrTime';
import { minutesText } from '../../lib/duration';

const som = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(value)} söm`;

/** Xodim: oxirgi tasdiqlangan oylik varaqasi. */
export default function PayTab({ token }: { token: string }) {
  const [slip, setSlip] = useState<HrPayslip>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => { hrPayslip(token).then((value) => { setSlip(value); setState('ready'); }).catch(() => setState('error')); }, [token]);
  if (state === 'loading') return <p className="hr-sub">Yuklanmoqda…</p>;
  if (state === 'error') return <p className="hr-sub" role="alert">Oylik varaqasi yuklanmadi.</p>;
  if (!slip) return <section className="hr-leave"><p className="hr-sub">Hali tasdiqlangan oylik yöq. Oy yopilgach shu yerda ko‘rinadi.</p></section>;
  return (
    <section className="hr-leave">
              <div className="hr-slip">
          <p className="hr-sub">{monthTitle(slip.month)} oyligi · {slip.status === 'paid' ? 'To‘langan' : 'Tasdiqlangan'}</p>
          <p className="hr-slip-net">{som(slip.net)}</p>
          <dl className="hr-slip-rows">
            <div><dt>Oylik</dt><dd>{som(slip.base)}</dd></div>
            <div><dt>Ishlagan kunlar</dt><dd>{slip.presentDays}/{slip.plannedDays}</dd></div>
            {slip.absentDeduction > 0 && <div><dt>Kelmagan {slip.absentDays} kun</dt><dd>− {som(slip.absentDeduction)}</dd></div>}
            {slip.unpaidDeduction > 0 && <div><dt>Haqsiz ta’til</dt><dd>− {som(slip.unpaidDeduction)}</dd></div>}
            {slip.lateDeduction > 0 && <div><dt>Kechikiş jarimasi {minutesText(slip.lateMin)}</dt><dd>− {som(slip.lateDeduction)}</dd></div>}
            {(slip.leaveFine ?? 0) > 0 && <div><dt>Ortiqça ta’til ({slip.leaveExtraDays} kun)</dt><dd>− {som(slip.leaveFine ?? 0)}</dd></div>}
            {(slip.absentFine ?? 0) > 0 && <div><dt>Ruxsatsiz kelmagani uçun jarima</dt><dd>− {som(slip.absentFine ?? 0)}</dd></div>}
            {(slip.examFine ?? 0) > 0 && <div><dt>Imtihonda past natija ({slip.examFails} ta)</dt><dd>− {som(slip.examFine ?? 0)}</dd></div>}
            {(slip.courseFine ?? 0) > 0 && <div><dt>Kurs imtihoni ({slip.courseFails} ta)</dt><dd>− {som(slip.courseFine ?? 0)}</dd></div>}
            {slip.probationDeduction > 0 && <div><dt>Sinov muddatida olingan</dt><dd>− {som(slip.probationDeduction)}</dd></div>}
            {slip.adjustmentsTotal !== 0 && <div><dt>Mukofot va jarimalar</dt><dd>{slip.adjustmentsTotal > 0 ? '+' : '−'} {som(Math.abs(slip.adjustmentsTotal))}</dd></div>}
          </dl>
        </div>
    </section>
  );
}
