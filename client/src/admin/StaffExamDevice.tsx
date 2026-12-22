import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import PaperTestRunner, { type PaperRunnerSource } from "../qabul/PaperTestRunner";
import "../qabul/exam-test.css";
import { deviceExamPaper, deviceSubmitExam, deviceUploadExamRecording } from "../services/hrApi";

/**
 * Xodim imtihoni shu qurilmada (planşet yoki kompyuter), HR nazoratida: to‘liq ekran, bö‘limlar, audio, taymer, Speaking yozuvi.
 * Javoblar xodim nomidan saqlanadi. Yozma va og‘zaki qismlarni keyin «Fan imtihonlari → Baholaş» da baholaysiz.
 */
export default function StaffExamDevice({ attemptId, employeeName, onClose }: { attemptId: number; employeeName: string; onClose: () => void }) {
  const [done, setDone] = useState<{ score: number; maxScore: number; needsGrading: boolean } | null>(null);
  const source = useMemo<PaperRunnerSource>(() => ({
    getPaper: () => deviceExamPaper(attemptId),
    submit: async (answers) => {
      const result = await deviceSubmitExam(attemptId, answers);
      setDone({ score: result.score, maxScore: result.maxScore, needsGrading: result.needsGrading });
      return result;
    },
    upload: (questionId, audio, durationSec) => deviceUploadExamRecording(attemptId, questionId, audio, durationSec),
  }), [attemptId]);

  return createPortal(
    <div className="fixed inset-0 z-[300] overflow-y-auto bg-white" role="dialog" aria-modal="true" aria-label={`${employeeName} imtihoni`}>
      {done ? (
        <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-sm text-gray-500">{employeeName}</p>
          <p className="text-2xl font-semibold text-gray-900">Imtihon topşirildi</p>
          <p className="text-gray-600">
            {done.needsGrading ? "Yozma va og‘zaki qismlar baholanmoqda. Avtomatik tekshirilgan qism:" : "Natija:"}
            {" "}<b>{done.score}</b>{done.maxScore > 0 && <> / {done.maxScore}</>}
          </p>
          <button type="button" className="mt-2 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white" onClick={onClose}>Yopiş</button>
        </div>
      ) : (
        <>
          <PaperTestRunner sittingId={-attemptId} source={source} onSubmitted={() => undefined} />
          <button type="button" className="fixed bottom-3 right-3 z-[301] rounded-xl bg-gray-900/80 px-3 py-2 text-xs font-semibold text-white backdrop-blur"
            onClick={() => { if (window.confirm("Imtihonni to‘xtatib chiqasizmi? Javoblar saqlanadi, keyin shu qurilmadan davom ettirish mumkin.")) onClose(); }}>
            Chiqiş (HR)
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
