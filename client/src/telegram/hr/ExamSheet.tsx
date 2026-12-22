import { useMemo } from 'react';
import PaperTestRunner, { type PaperRunnerSource } from '../../qabul/PaperTestRunner';
import '../../qabul/exam-test.css';
import { hrExamPaper, hrSubmitExam, hrUploadExamRecording } from './hrApi';

/** Fan va til imtihoni: savol tuzuvchi varag'i xodim telefonida to'liq ekranda (bo'limlar, audio, taymer, Speaking yozuvi). */
export default function ExamSheet({ token, attemptId, onClose }: { token: string; attemptId: number; onClose: () => void }) {
  const source = useMemo<PaperRunnerSource>(() => ({
    getPaper: () => hrExamPaper(token, attemptId),
    submit: (answers) => hrSubmitExam(token, attemptId, answers),
    upload: (questionId, audio, durationSec) => hrUploadExamRecording(token, attemptId, questionId, audio, durationSec),
  }), [token, attemptId]);
  return (
    <div className="hr-exam-sheet" role="dialog" aria-modal="true" aria-label="Imtihon">
      <PaperTestRunner sittingId={-attemptId} source={source} onSubmitted={() => window.setTimeout(onClose, 1200)} />
      <button type="button" className="hr-exam-leave" onClick={onClose}>Keyinroq davom etaman</button>
    </div>
  );
}
