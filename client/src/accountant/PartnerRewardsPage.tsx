import { Handshake } from "lucide-react";
import { PageHeader } from "../admin/ui";
import PartnerRewardsSection from "./PartnerRewardsSection";

/** Hamkor mukofotlari: alohida menyu. Pulni bosh moliyachi (yoki Yoshulli) beradi, qolganlar ro'yxatni ko'radi. */
export default function PartnerRewardsPage() {
  return (
    <div>
      <PageHeader icon={<Handshake size={20} />} title="Hamkor mukofotlari" description="Hamkor taklif qilgan odam birinchi oyni to‘laganda mukofot yoziladi." />
      <PartnerRewardsSection />
    </div>
  );
}
