import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getStudent, startStudentExam, type Student } from "../services/api";
import { panelPath } from "../services/subdomains";
import AdmissionsPage from "./AdmissionsPage";

/** Examiner tanlangan o'quvchi uchun testni to'liq ekranda o'tkazadi. */
export default function ExamRunPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [student, setStudent] = useState<Student | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const loaded = await getStudent(id);
        if (cancelled) return;
        if (loaded.status !== "grouped") await startStudentExam(id);
        if (!cancelled) setStudent(loaded);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "O‘quvchini yuklab bo‘lmadi.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const exit = () => navigate(panelPath("/admin/exam"));

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <button type="button" onClick={exit} className="mt-4 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">Ro‘yxatga qaytish</button>
        </div>
      </main>
    );
  }

  if (!student) {
    return <main className="grid min-h-screen place-items-center text-sm text-gray-500">Yuklanmoqda…</main>;
  }

  return (
    <AdmissionsPage
      mode="exam"
      student={{ id: student.id, fullName: student.fullName, subjects: student.subjects }}
      onExit={exit}
    />
  );
}
