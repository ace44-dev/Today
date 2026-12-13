import { STATUS_LABELS, type ExamEventSummary, type SittingStatus } from '../services/examEventsApi';

/** Topshirish holati belgisi (kutmoqda / testda / topshirdi / kelmadi). */
export function SittingChip({ status }: { status: SittingStatus }) {
  return <span className={`exam-chip is-${status}`}>{STATUS_LABELS[status]}</span>;
}

/** Guruh imtihoni jarayoni: topshirganlar va testdagilar ulushi + matnli hisob. */
export function EventProgress({ event }: { event: Pick<ExamEventSummary, 'total' | 'waiting' | 'inProgress' | 'submitted' | 'absent'> }) {
  const percent = (count: number) => (event.total ? `${(count / event.total) * 100}%` : '0%');
  return (
    <div className="exam-progress">
      <div className="exam-progress-bar" role="img" aria-label={`${event.submitted} topshirdi, ${event.inProgress} testda, ${event.waiting} kutmoqda`}>
        <i className="is-submitted" style={{ width: percent(event.submitted) }} />
        <i className="is-in_progress" style={{ width: percent(event.inProgress) }} />
        <i className="is-absent" style={{ width: percent(event.absent) }} />
      </div>
      <small>{event.total} kishi: {event.submitted} topshirdi · {event.inProgress} testda · {event.waiting} kutmoqda{event.absent ? ` · ${event.absent} kelmadi` : ''}</small>
    </div>
  );
}
