import { useNavigate, useParams } from "react-router-dom";
import { panelPath } from "../services/subdomains";
import AdmissionsPage from "./AdmissionsPage";

/** Menejer yangi o'quvchini ro'yxatdan o'tkazadi (suhbat, anketa, saqlash). */
export default function RegisterStudentPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  return <AdmissionsPage key={id ?? "new"} editId={id} onExit={() => navigate(panelPath("/admin/students"))} />;
}
