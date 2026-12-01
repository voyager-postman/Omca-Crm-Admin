import React from "react";
import PartnerAccessManager from "../../components/PartnerAccess/PartnerAccessManager";
import { isInsuranceUser } from "../../utils/authStorage";

export default function PartnerRolesStaffPage() {
  const moduleType = isInsuranceUser() ? "insurance" : "referral";
  const partnerName = localStorage.getItem("name") || "";

  return (
    <PartnerAccessManager
      open={true}
      asPage={true}
      moduleType={moduleType}
      partnerId=""
      partnerName={partnerName}
      initialTab="staff"
    />
  );
}
