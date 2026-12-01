import { useNavigate } from "react-router-dom";
import { panelPath } from "../services/subdomains";
import AdmissionsPage from "./AdmissionsPage";

/** Menejer yangi o'quvchini ro'yxatdan o'tkazadi (suhbat, anketa, saqlash). */
export default function RegisterStudentPage() {
  const navigate = useNavigate();
  return <AdmissionsPage mode="register" onExit={() => navigate(panelPath("/admin/students"))} />;
}
