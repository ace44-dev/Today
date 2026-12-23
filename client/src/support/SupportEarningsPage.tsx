import { Banknote } from "lucide-react";
import { PageHeader } from "../admin/ui";
import MyEarningsCard from "../teacher/MyEarningsCard";

/** Support teacher: o'zi o'tgan qoldirilgan darslar uchun oylik va KPI. */
export default function SupportEarningsPage() {
  return (
    <div>
      <PageHeader icon={<Banknote size={20} />} title="Oyligim" description="Siz ötgan qoldirilgan darslar uçun: har dars kurs narxi ÷ 12,5 × şu öquvçining foizi." />
      <MyEarningsCard />
    </div>
  );
}
