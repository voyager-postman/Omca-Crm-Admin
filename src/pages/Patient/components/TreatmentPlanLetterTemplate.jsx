import React from "react";

export default function TreatmentPlanLetterTemplate({
  pdfType = "Private",
  pdfFormData = {},
  ispatient = {},
  totalCostText = "",
  getPatientHonorific,
  shouldShowSignature = true,
  signatureSrc = "",
  stampSrc = "",
  logoSrc = "",
  letterheadSrc = "",
  qrCodeSrc = "",
  defaultSignatory = "Mr. Tasleem Dilloo (RN, BSN)",
  defaultDesignation = "Chief Executive Officer (CEO OMCA)",
}) {
  const isFoundation = pdfType === "Foundation";
  const honorific =
    typeof getPatientHonorific === "function"
      ? getPatientHonorific(pdfFormData.gender || ispatient?.gender)
      : "";
  const patientName = pdfFormData.patient_name || ispatient?.patient_name || "Patient";
  const identificationNumber =
    pdfFormData.identification_number ||
    ispatient?.id_number ||
    ispatient?.identification_number ||
    "";
  const hospitalName = pdfFormData.hospital_name || "Hospital";
  const hospitalLoc = pdfFormData.hospital_location || "";

  const withCostLabel = (baseHeading, customLabel) => {
    const trimmed = typeof customLabel === "string" ? customLabel.trim() : "";
    return trimmed ? `${baseHeading} (${trimmed})` : baseHeading;
  };

  const costRows = [
    pdfFormData.evaluation_cost && {
      label: withCostLabel(
        isFoundation ? "Estimated Cost of Evaluation" : "Medical evaluation cost",
        pdfFormData.evaluation_cost_label,
      ),
      value: pdfFormData.evaluation_cost,
    },
    pdfFormData.surgery_cost && {
      label: withCostLabel(
        isFoundation ? "Estimated Cost of Surgery" : "Surgery cost",
        pdfFormData.surgery_cost_label,
      ),
      value: pdfFormData.surgery_cost,
    },
    pdfFormData.treatment_cost && {
      label: withCostLabel("Treatment cost", pdfFormData.treatment_cost_label),
      value: pdfFormData.treatment_cost,
    },
    ...(Array.isArray(pdfFormData.estimate_cost_details)
      ? pdfFormData.estimate_cost_details
        .filter((d) => d?.description && d.description.trim())
        .map((d) => {
          const idx = d.description.indexOf(":");
          if (idx !== -1) {
            return {
              label: d.description.slice(0, idx).trim(),
              value: d.description.slice(idx + 1).trim(),
            };
          }
          return { label: d.description.trim(), value: "" };
        })
      : []),
    pdfFormData.accommodation_cost && {
      label: withCostLabel("Accommodation (Guesthouse)", pdfFormData.accommodation_label),
      value: pdfFormData.accommodation_cost,
    },
    pdfFormData.guesthouse_cost && {
      label: withCostLabel("Guesthouse", pdfFormData.guesthouse_cost_label),
      value: pdfFormData.guesthouse_cost,
    },
    pdfFormData.air_ticket_cost && {
      label: withCostLabel(
        isFoundation ? "Airfare*2" : "Flight Ticket",
        pdfFormData.air_ticket_cost_label,
      ),
      value: pdfFormData.air_ticket_cost,
    },
    pdfFormData.stretcher_cost && {
      label: withCostLabel("Stretcher", pdfFormData.stretcher_cost_label),
      value: pdfFormData.stretcher_cost,
    },
    pdfFormData.medif_cost && {
      label: withCostLabel("Medif", pdfFormData.medif_cost_label),
      value: pdfFormData.medif_cost,
    },
    pdfFormData.medical_escort_cost && {
      label: withCostLabel("Medical Escort", pdfFormData.medical_escort_cost_label),
      value: pdfFormData.medical_escort_cost,
    },
    pdfFormData.medical_cost && {
      label: withCostLabel("Additional medical costs", pdfFormData.medical_cost_label),
      value: pdfFormData.medical_cost,
    },
    pdfFormData.physiotherapy_cost && {
      label: withCostLabel("Physiotherapy", pdfFormData.physiotherapy_cost_label),
      value: pdfFormData.physiotherapy_cost,
    },
    pdfFormData.transport_cost && {
      label: withCostLabel("Transport", pdfFormData.transport_cost_label),
      value: pdfFormData.transport_cost,
    },
    pdfFormData.other_additional_costs && {
      label: withCostLabel(
        isFoundation ? "Contingencies" : "Other / Additional costs",
        pdfFormData.other_additional_costs_label,
      ),
      value: pdfFormData.other_additional_costs,
    },
    pdfFormData.sim_card_cost && {
      label: withCostLabel("Sim card", pdfFormData.sim_card_cost_label),
      value: pdfFormData.sim_card_cost,
    },
  ].filter(Boolean);

  const referenceText = `${pdfFormData.reference || patientName} ${pdfFormData.reference_text
    ? pdfFormData.reference_text.startsWith("(")
      ? pdfFormData.reference_text
      : `(${pdfFormData.reference_text})`
    : pdfFormData.contribution_type
      ? pdfFormData.contribution_type.startsWith("(")
        ? pdfFormData.contribution_type
        : `(${pdfFormData.contribution_type})`
      : "(Eligible for Zakaat contributions)"
    }`;

  const isCompact = costRows.length > 4 || (isFoundation && costRows.length > 3);
  const isVeryCompact = costRows.length > 7 || (isFoundation && costRows.length > 5);
  const cellPad = isVeryCompact ? "3px 10px" : isCompact ? "4px 10px" : "6px 12px";
  const bodyFontSize = isVeryCompact ? "10.5px" : isCompact ? "11px" : "11.5px";
  const tableFontSize = isVeryCompact ? "10px" : isCompact ? "10.5px" : "11px";
  const sectionGap = isVeryCompact ? "7px" : isCompact ? "9px" : "13px";

  const hasLetterhead = Boolean(letterheadSrc);
  const pagePadding = hasLetterhead
    ? isFoundation
      ? isVeryCompact
        ? "122px 42px 118px 42px"
        : "132px 46px 128px 46px"
      : isVeryCompact
      ? "138px 42px 92px 42px"
      : "148px 46px 100px 46px"
    : isVeryCompact
    ? "22px 44px 18px 44px"
    : isCompact
    ? "28px 46px 22px 46px"
    : "38px 48px 30px 48px";

  return (
    <div
      style={{
        width: "100%",
        minHeight: "1123px",
        padding: pagePadding,
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: bodyFontSize,
        color: "#1e293b",
        lineHeight: isVeryCompact ? "1.35" : isCompact ? "1.42" : "1.5",
        backgroundColor: "#ffffff",
        backgroundImage: hasLetterhead ? `url("${letterheadSrc}")` : undefined,
        backgroundSize: hasLetterhead ? "100% 100%" : undefined,
        backgroundRepeat: hasLetterhead ? "no-repeat" : undefined,
        backgroundPosition: hasLetterhead ? "center" : undefined,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        textAlign: "left",
      }}
    >
      <div>
        {/* HEADER */}
        {hasLetterhead ? (
          <div
            style={{
              display: "flex",
              justifyContent: isFoundation ? "flex-end" : "flex-start",
              alignItems: "center",
              marginBottom: isCompact ? "6px" : "8px",
              fontSize: "11px",
              fontWeight: 600,
              color: "#334155",
            }}
          >
            <div>Date: {pdfFormData.date || ""}</div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              paddingBottom: isCompact ? "7px" : "10px",
              borderBottom: "2.5px solid #008bb0",
              marginBottom: sectionGap,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              {logoSrc && (
                <img
                  src={logoSrc}
                  alt={isFoundation ? "OMCA Foundation Logo" : "OMCA Ltd Logo"}
                  style={{
                    height: isCompact ? "38px" : "44px",
                    width: "auto",
                    objectFit: "contain",
                    display: "block",
                    flexShrink: 0,
                  }}
                />
              )}
              <div>
                <div
                  style={{
                    fontSize: "15.5px",
                    fontWeight: 700,
                    color: "#0f172a",
                    letterSpacing: "0.3px",
                  }}
                >
                  {isFoundation
                    ? "OVERSEAS MEDICAL CARE ASSISTANCE FOUNDATION"
                    : "OVERSEAS MEDICAL CARE ASSISTANCE LTD"}
                </div>
                <div
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 600,
                    color: "#008bb0",
                    marginTop: "2px",
                    letterSpacing: "0.3px",
                  }}
                >
                  CERTIFIED MEDICAL TRAVEL PROFESSIONAL (CMTP)
                </div>
              </div>
            </div>
            <div
              style={{
                textAlign: "right",
                fontSize: "10.5px",
                color: "#475569",
                lineHeight: "1.5",
                whiteSpace: "nowrap",
              }}
            >
              <div>Date: {pdfFormData.date || ""}</div>
              <div>Tel: +230 5244 0655</div>
            </div>
          </div>
        )}

        {/* SUBJECT / SALUTATION */}
        <div
          style={{
            fontSize: isFoundation ? "12px" : "11px",
            fontWeight: 700,
            color: "#0f172a",
            marginBottom: "10px",
            letterSpacing: "0.3px",
          }}
        >
          {isFoundation
            ? `Subject: Certification of Medical Treatment Plan – ${honorific}${patientName}`
            : "TO WHOM IT MAY CONCERN"}
        </div>

        {/* INTRO PARAGRAPHS */}
        {isFoundation ? (
          <p style={{ margin: "0 0 10px 0", fontSize: "11.5px", lineHeight: "1.5", color: "#1e293b" }}>
            This is an urgent appeal for contributions to support{" "}
            <strong>
              {honorific}
              {patientName}
            </strong>
            {pdfFormData.patient_age ? `, ${pdfFormData.patient_age} years of age` : ""}
            {identificationNumber ? (
              <>
                , holder of identification number <strong>{identificationNumber}</strong>
              </>
            ) : (
              ""
            )}
            , who is scheduled to travel to <strong>{hospitalName}</strong>
            {hospitalLoc ? `, ${hospitalLoc}` : ""} for urgent medical care.
          </p>
        ) : (
          <>
            <p style={{ margin: "0 0 8px 0", fontSize: "11.5px", lineHeight: "1.5", color: "#1e293b" }}>
              This letter is to inform you that the patient,{" "}
              <strong>
                {honorific}
                {patientName}
              </strong>
              {identificationNumber ? (
                <>
                  , holder of identification number <strong>{identificationNumber}</strong>
                </>
              ) : (
                ""
              )}
              , is preparing to undergo medical treatment at <strong>{hospitalName}</strong>
              {hospitalLoc ? `, ${hospitalLoc}` : ""}, accompanied by a family member, as
              recommended by his treating physician.
            </p>
            <p style={{ margin: "0 0 8px 0", fontSize: "11.5px", lineHeight: "1.5", color: "#1e293b" }}>
              {pdfFormData.paragraph_1 && pdfFormData.paragraph_1.trim() !== ""
                ? pdfFormData.paragraph_1
                : "Overseas Medical Care Assistance Ltd facilitates all necessary arrangements as a medical services provider in Mauritius and India, including visa applications, accommodation, and flight bookings."}
            </p>
            {pdfFormData.paragraph_2 && pdfFormData.paragraph_2.trim() !== "" && (
              <p style={{ margin: "0 0 8px 0", fontSize: "11.5px", lineHeight: "1.5", color: "#1e293b" }}>
                {pdfFormData.paragraph_2}
              </p>
            )}
          </>
        )}

        {(isFoundation || !pdfFormData.paragraph_2 || pdfFormData.paragraph_2.trim() === "") && (
          <p style={{ margin: "0 0 10px 0", fontSize: "11.5px", lineHeight: "1.5", color: "#1e293b" }}>
            Below is a breakdown of the estimated costs associated with this medical trip:
          </p>
        )}

        {/* CARD 1: PATIENT AND TREATMENT DETAILS */}
        {(() => {
          const detailRows = [
            {
              label: isFoundation ? "Diagnosis:" : "Patient diagnosis:",
              value: pdfFormData.diagnosis,
            },
            { label: "Treatment / Surgery:", value: pdfFormData.treatment_surgery },
            {
              label: isFoundation ? "Treating specialist:" : "Treating physician:",
              value: pdfFormData.treating_doctor,
            },
            { label: "Length of hospitalization:", value: pdfFormData.hospital_stay_duration },
            { label: "Length of stay in India:", value: pdfFormData.india_stay_duration },
          ].filter((r) => {
            const v = String(r.value || "").trim();
            return v !== "" && v !== "-";
          });

          if (detailRows.length === 0) return null;

          return (
            <div
              style={{
                border: "1px solid #cbd5e1",
                marginBottom: "14px",
                backgroundColor: "#ffffff",
              }}
            >
              <div
                style={{
                  backgroundColor: "#0f172a",
                  color: "#ffffff",
                  padding: "7px 12px",
                  fontSize: "10.5px",
                  fontWeight: 700,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                }}
              >
                PATIENT AND TREATMENT DETAILS
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: tableFontSize }}>
                <tbody>
                  {detailRows.map((row, idx) => (
                    <tr
                      key={row.label}
                      style={
                        idx < detailRows.length - 1
                          ? { borderBottom: "1px solid #e2e8f0" }
                          : undefined
                      }
                    >
                      <td style={{ width: "38%", padding: cellPad, color: "#475569" }}>
                        {row.label}
                      </td>
                      <td style={{ padding: cellPad, color: "#0f172a", wordBreak: "break-word" }}>
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}

        {/* CARD 2: COST BREAKDOWN TABLE */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            marginBottom: sectionGap,
            fontSize: tableFontSize,
          }}
        >
          <thead>
            <tr style={{ backgroundColor: "#008bb0", color: "#ffffff" }}>
              <th style={{ padding: cellPad, textAlign: "left", fontWeight: 600 }}>
                Service description
              </th>
              <th style={{ padding: cellPad, textAlign: "right", fontWeight: 600 }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {costRows.map((row, idx) => (
              <tr
                key={`cost-row-${idx}`}
                style={
                  idx < costRows.length - 1
                    ? { borderBottom: "1px solid #e2e8f0" }
                    : undefined
                }
              >
                <td style={{ padding: cellPad, color: "#334155" }}>{row.label}</td>
                <td
                  style={{
                    padding: cellPad,
                    textAlign: "right",
                    color: "#0f172a",
                    whiteSpace: "nowrap",
                  }}
                >
                  {row.value}
                </td>
              </tr>
            ))}
            <tr style={{ backgroundColor: "#f0f9ff" }}>
              <td
                style={{
                  padding: cellPad,
                  fontWeight: 600,
                  color: "#0f172a",
                  fontSize: bodyFontSize,
                  borderTop: "2.5px solid #008bb0",
                  borderBottom: "2.5px solid #008bb0",
                }}
              >
                {withCostLabel(
                  isFoundation ? "TOTAL AMOUNT REQUIRED" : "TOTAL ESTIMATED TREATMENT COST",
                  pdfFormData.total_estimated_cost_label,
                )}
              </td>
              <td
                style={{
                  padding: cellPad,
                  textAlign: "right",
                  fontWeight: 600,
                  color: "#0f172a",
                  fontSize: bodyFontSize,
                  whiteSpace: "nowrap",
                  borderTop: "2.5px solid #008bb0",
                  borderBottom: "2.5px solid #008bb0",
                }}
              >
                {totalCostText || "-"}
              </td>
            </tr>
          </tbody>
        </table>

        {/* FOUNDATION DONATION SECTION (QR or Bank Account) */}
        {isFoundation && (
          <div
            style={{
              border: "1px solid #cbd5e1",
              padding: "10px 12px",
              marginBottom: "12px",
              backgroundColor: "#f8fafc",
            }}
          >
            {pdfFormData.donation_mode === "account_number" ? (
              <div style={{ fontSize: "11px", lineHeight: "1.5", color: "#1e293b" }}>
                <div style={{ fontWeight: 700, marginBottom: "6px", color: "#0f172a" }}>
                  All contributions in support of this treatment should be directed to the following account:
                </div>
                <div>
                  <strong>Bank:</strong> {pdfFormData.bank_name || "Mauritius Commercial Bank (MCB)"}
                </div>
                <div>
                  <strong>Account Number:</strong> {pdfFormData.account_number || "000450 249360"}
                </div>
                <div>
                  <strong>IBAN:</strong>{" "}
                  {pdfFormData.iban || pdfFormData.iban_number || "MU06MCBL0901000450249360000MUR"}
                </div>
                <div>
                  <strong>Reference:</strong> {referenceText}
                </div>
              </div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={{ width: "105px", verticalAlign: "top", padding: 0 }}>
                      <div
                        style={{
                          border: "2px solid #e50914",
                          borderRadius: "6px",
                          overflow: "hidden",
                          width: "96px",
                          textAlign: "center",
                          backgroundColor: "#fff",
                        }}
                      >
                        <div style={{ padding: "4px" }}>
                          <img
                            src={qrCodeSrc}
                            alt="Scan to Donate"
                            style={{ width: "78px", height: "78px", display: "block", margin: "0 auto" }}
                          />
                        </div>
                        <div
                          style={{
                            backgroundColor: "#e50914",
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: "9px",
                            padding: "2px 0",
                            textTransform: "uppercase",
                          }}
                        >
                          Scan to Donate
                        </div>
                      </div>
                    </td>
                    <td style={{ verticalAlign: "top", paddingLeft: "12px", fontSize: "11px", lineHeight: "1.5" }}>
                      <div style={{ fontWeight: 700, marginBottom: "4px", color: "#0f172a" }}>
                        {pdfFormData.paragraph_1 && pdfFormData.paragraph_1.trim() !== ""
                          ? pdfFormData.paragraph_1
                          : "All contributions in support of this treatment can be made securely by scanning the QR Code provided:"}
                      </div>
                      <div>
                        <strong>Bank:</strong> {pdfFormData.bank_name || "Mauritius Commercial Bank (MCB)"}
                      </div>
                      <div>
                        <strong>Name:</strong> OMCA Foundation
                      </div>
                      <div>
                        <strong>Reference:</strong> {referenceText}
                      </div>
                      <div>
                        <strong>Website:</strong>{" "}
                        <span style={{ color: "#008bb0", fontWeight: 600 }}>www.omcafoundation.org</span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* DISCLAIMER / NOTES CALLOUT */}
        <div
          style={{
            backgroundColor: "rgba(241, 245, 249, 0.82)",
            borderLeft: "3px solid #0f172a",
            padding: "8px 12px",
            marginBottom: isCompact ? "8px" : "10px",
            marginRight: isFoundation && hasLetterhead ? "115px" : undefined,
            fontSize: "10.5px",
            color: "#334155",
            lineHeight: "1.45",
          }}
        >
          {pdfFormData.remark && (
            <div style={{ marginBottom: "4px" }}>
              <strong>Remarks:</strong> {pdfFormData.remark}
            </div>
          )}
          {!isFoundation && pdfFormData.paragraph_3 && pdfFormData.paragraph_3.trim() !== "" ? (
            <div style={{ marginBottom: "3px" }}>• {pdfFormData.paragraph_3}</div>
          ) : (
            <div style={{ marginBottom: "3px" }}>
              • These estimates are subject to change based on subsequent assessments, and airfare is
              subject to seat availability and applicable exchange rates.
            </div>
          )}
          {!isFoundation && pdfFormData.paragraph_4 && pdfFormData.paragraph_4.trim() !== "" ? (
            <div style={{ marginBottom: "3px" }}>• {pdfFormData.paragraph_4}</div>
          ) : (
            <div>
              •{" "}
              {isFoundation
                ? "We humbly seek your prayers & support. Your generosity can truly make a difference and help save a life."
                : "Please note that this letter is not intended for fundraising."}
            </div>
          )}
          {!isFoundation && pdfFormData.paragraph_5 && pdfFormData.paragraph_5.trim() !== "" && (
            <div style={{ marginTop: "3px" }}>• {pdfFormData.paragraph_5}</div>
          )}
        </div>

        {/* CONTACT & SIGNATORY */}
        <div style={{ fontSize: "11px", color: "#1e293b", marginBottom: "8px" }}>
          For further information, please do not hesitate to contact our offices at +230 660 0210.
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "16px",
            fontSize: "11px",
            color: "#1e293b",
          }}
        >
          <div>
            <div style={{ marginBottom: "4px" }}>
              {isFoundation ? "Sincerely," : "Yours sincerely,"}
            </div>
            {shouldShowSignature ? (
              signatureSrc ? (
                <div style={{ height: "42px", display: "flex", alignItems: "flex-end", marginBottom: "2px" }}>
                  <img src={signatureSrc} alt="Signature" style={{ height: "42px", display: "block" }} />
                </div>
              ) : null
            ) : (
              <div style={{ height: "28px", display: "flex", alignItems: "center", marginBottom: "2px" }}>
                <span
                  style={{
                    fontSize: "10px",
                    color: "#94a3b8",
                    fontStyle: "italic",
                    border: "1px dashed #cbd5e1",
                    padding: "1px 6px",
                    borderRadius: "4px",
                  }}
                >
                  [ Signature Hidden — Pending Admin Approval ]
                </span>
              </div>
            )}
            <div style={{ fontWeight: 600, color: "#0f172a" }}>
              {isFoundation
                ? pdfFormData.signatory_name || defaultSignatory
                : "(For) Mr. Tasleem Dilloo (RN, BSN)"}
            </div>
            {!isFoundation && (
              <div style={{ color: "#334155", fontSize: "10.5px" }}>
                Certified Medical Travel Professional (CMTP)
              </div>
            )}
            <div
              style={{
                color: "#334155",
                fontSize: "10.5px",
                ...(isFoundation
                  ? {
                      borderTop: "1px solid #94a3b8",
                      paddingTop: "3px",
                      marginTop: "6px",
                      minWidth: "240px",
                    }
                  : {}),
              }}
            >
              {isFoundation
                ? pdfFormData.designation || defaultDesignation
                : "Chief Executive Officer (CEO OMCA)"}
            </div>
            {isFoundation && (
              <div style={{ color: "#334155", fontSize: "10.5px" }}>
                Overseas Medical Care Assistance Foundation
              </div>
            )}
          </div>

          {shouldShowSignature && stampSrc && !(isFoundation && hasLetterhead) && (
            <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
              <img
                src={stampSrc}
                alt="Official Stamp"
                style={{
                  height: isVeryCompact ? "96px" : isCompact ? "110px" : "126px",
                  width: "auto",
                  objectFit: "contain",
                  display: "block",
                  opacity: 0.92,
                }}
              />
            </div>
          )}
        </div>

        {/* DASHED CONTACT BLOCK (hidden for Foundation when letterhead already includes footer) */}
        {!(isFoundation && hasLetterhead) && (
          <div
            style={{
              borderTop: "1px dashed #cbd5e1",
              marginTop: "10px",
              paddingTop: "8px",
              fontSize: "10px",
              color: "#475569",
              lineHeight: "1.5",
            }}
          >
            <div>{!isFoundation ? pdfFormData.signatory_name || "Zaheerah Peerbacus" : "OMCA Foundation Desk"}</div>
            <div>Tel: +230 660 0210</div>
            <div>Célicourt Antelme Street, Curepipe, Mauritius</div>
            <div>
              Email: info@overseasmca.com
              {isFoundation ? " | Website: www.omcafoundation.org" : ""}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM PAGE FOOTER (only when no letterhead background is used) */}
      {!hasLetterhead && (
        <div
          style={{
            borderTop: "1px solid #cbd5e1",
            paddingTop: "6px",
            marginTop: "12px",
            fontSize: "9.5px",
            color: "#64748b",
          }}
        >
          <span>
            {isFoundation
              ? "Overseas Medical Care Assistance Foundation - Medical Treatment Plan"
              : "Overseas Medical Care Assistance Ltd - Medical Treatment Plan"}
          </span>
        </div>
      )}
    </div>
  );
}
