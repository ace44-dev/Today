import { useMemo, useState } from 'react';
import PaperTestRunner, { type PaperRunnerSource } from '../../qabul/PaperTestRunner';
import '../../qabul/exam-test.css';
import { hrExamPaper, hrSubmitExam, hrUploadExamRecording } from './hrApi';

type PracticeResult = { score: number; maxScore: number; openCount: number };

/**
 * Fan va til imtihoni: savol tuzuvchi varag'i xodim telefonida to'liq ekranda (bo'limlar, audio, taymer, Speaking yozuvi).
 * `practice`: mashq, natija darhol ko'rsatiladi va hisobga kirmaydi.
 */
export default function ExamSheet({ token, attemptId, practice = false, onClose }: { token: string; attemptId: number; practice?: boolean; onClose: () => void }) {
  const [result, setResult] = useState<PracticeResult | null>(null);
  const source = useMemo<PaperRunnerSource>(() => ({
    getPaper: () => hrExamPaper(token, attemptId),
    submit: async (answers) => {
      const done = await hrSubmitExam(token, attemptId, answers);
      setResult({ score: done.score, maxScore: done.maxScore, openCount: done.openCount ?? 0 });
      return done;
    },
    upload: (questionId, audio, durationSec) => hrUploadExamRecording(token, attemptId, questionId, audio, durationSec),
  }), [token, attemptId]);

  if (practice && result) {
    return (
      <div className="hr-sheet done" role="dialog" aria-modal="true" aria-label="Mashq yakuni">
        <div className="hr-quiz-result">
          <p className="hr-quiz-kicker">Mashq</p>
          <p className="hr-quiz-score">{result.maxScore > 0 ? `${result.score} / ${result.maxScore}` : 'Tayyor'}</p>
          <p className="hr-quiz-line">Bu natija hisobga kirmaydi.{result.openCount > 0 ? ' Yozma va og‘zaki qismlar mashqda ballanmaydi.' : ''}</p>
        </div>
        <div className="hr-quiz-actions"><button className="hr-quiz-ghost" onClick={onClose}>Yopiş</button></div>
      </div>
    );
  }
  return (
    <div className="hr-exam-sheet" role="dialog" aria-modal="true" aria-label={practice ? 'Mashq' : 'Imtihon'}>
      <PaperTestRunner sittingId={-attemptId} source={source} onSubmitted={() => { if (!practice) window.setTimeout(onClose, 1200); }} />
      <button type="button" className="hr-exam-leave" onClick={onClose}>{practice ? 'Mashqni to‘xtatiş' : 'Keyinroq davom etaman'}</button>
    </div>
  );
}
