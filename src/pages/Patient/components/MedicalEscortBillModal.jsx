import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import html2pdf from "html2pdf.js";
import Swal from "sweetalert2";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
} from "@mui/material";
import { AdminBaseUrl1 } from "../../../Basurl/Baseurl";

const API_BASE = (AdminBaseUrl1 || "https://omcacrm.com/omca/api/").replace(/\/+$/, "");

const formatDDMMYYYY = (dateObj = new Date()) => {
  const d = String(dateObj.getDate()).padStart(2, "0");
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const y = dateObj.getFullYear();
  return `${d}/${m}/${y}`;
};

const formatMoney = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const buildInitialBill = (patient, enquiry) => {
  const now = new Date();
  const due = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const dateStr = formatDDMMYYYY(now);
  const dueStr = formatDDMMYYYY(due);
  const patientName =
    patient?.patient_name ||
    enquiry?.patient_name ||
    enquiry?.name ||
    "Patient Name";
  const fromPlace = enquiry?.country || patient?.country || "MRU";
  const toPlace = enquiry?.treatingIn || patient?.treatingIn || "Chennai";
  const invSuffix = String(enquiry?.enquiryId || "").replace(/\D+/g, "").slice(-4) || "0414";

  return {
    companyName: "Overseas Medical Care Assistance Ltd",
    addressLine1: "Sir Celicourt Anthelme Street, Forest Side Curepipe",
    addressLine2: "MAURITIUS",
    email: "finance@overseasmca.com",
    website: "www.overseasmca.com",
    vatRegNo: "27610159",
    invoiceTo: patientName,
    invoiceNo: `INV ${invSuffix}`,
    date: dateStr,
    terms: "Net 30",
    dueDate: dueStr,
    currency: "MUR",
    showStamp: true,
    items: [
      {
        date: dateStr,
        activity: "Air Medical Escort Team",
        description: `${fromPlace === "Mauritius" ? "MRU" : fromPlace} to ${toPlace}\n-Nursing Officer Fee\n-Medical Equipment on Board\n-Medications\n-Ambulance in MRU\n-Service Fee OMCA\n\nNOTE: AIR TICKETS NOT INCLUDED`,
        vatLabel: "Mauritian Tax (15%)",
        vatRate: 15,
        qty: 1,
        rate: 90000,
      },
    ],
  };
};

const getBillStorageKey = (patient, enquiry) => {
  const id =
    enquiry?.enquiryId ||
    enquiry?._id ||
    enquiry?.id ||
    patient?.patientId ||
    patient?._id ||
    "default";
  return `omca_medical_escort_bill_${String(id).trim()}`;
};

export default function MedicalEscortBillModal({
  open,
  onClose,
  patient = null,
  enquiry = null,
}) {
  const [mode, setMode] = useState("edit"); // "edit" | "preview"
  const [bill, setBill] = useState(() => buildInitialBill(patient, enquiry));
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef(null);

  const enquiryTargetId =
    enquiry?.enquiryId || enquiry?._id || enquiry?.id || "";

  useEffect(() => {
    if (!open) return;
    const key = getBillStorageKey(patient, enquiry);
    const serverSaved = enquiry?.medicalEscortBill;
    let localSaved = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw) localSaved = JSON.parse(raw);
    } catch {}
    const initial = buildInitialBill(patient, enquiry);
    setBill(serverSaved || localSaved || initial);
    setMode("edit");

    if (enquiryTargetId) {
      const token = localStorage.getItem("token");
      axios
        .get(
          `${API_BASE}/medical-escort-bill/${encodeURIComponent(enquiryTargetId)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          },
        )
        .then((res) => {
          const remoteBill = res?.data?.data;
          if (remoteBill && typeof remoteBill === "object") {
            setBill((prev) => ({ ...prev, ...remoteBill }));
            try {
              localStorage.setItem(key, JSON.stringify(remoteBill));
            } catch {}
          }
        })
        .catch(() => {
          // Backend endpoint optional until deployed; keep local/server fallback
        });
    }
  }, [open, patient, enquiry, enquiryTargetId]);

  useEffect(() => {
    if (!open) return;
    const key = getBillStorageKey(patient, enquiry);
    try {
      localStorage.setItem(key, JSON.stringify(bill));
    } catch {}
  }, [open, bill, patient, enquiry]);

  const calculations = useMemo(() => {
    let totalAmount = 0;
    let totalVat = 0;
    let totalNet = 0;
    const vatGroups = {};

    const computedItems = (bill.items || []).map((item) => {
      const qty = Math.max(0, Number(item.qty) || 0);
      const rate = Math.max(0, Number(item.rate) || 0);
      const vatRate = Math.max(0, Number(item.vatRate) || 0);
      const amount = qty * rate;
      const net = vatRate > 0 ? amount / (1 + vatRate / 100) : amount;
      const vat = amount - net;

      totalAmount += amount;
      totalVat += vat;
      totalNet += net;

      const rateKey = String(vatRate);
      if (!vatGroups[rateKey]) {
        vatGroups[rateKey] = { vatRate, vat: 0, net: 0 };
      }
      vatGroups[rateKey].vat += vat;
      vatGroups[rateKey].net += net;

      return { ...item, amount, vat, net };
    });

    return {
      items: computedItems,
      totalAmount,
      totalVat,
      totalNet,
      vatSummaryRows: Object.values(vatGroups),
    };
  }, [bill.items]);

  const handleDownloadPdf = async () => {
    if (!previewRef.current) return;
    setDownloading(true);
    try {
      const safeName = String(bill.invoiceNo || "Medical_Escort_Bill")
        .replace(/[^a-zA-Z0-9_-]+/g, "_");
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `${safeName}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, letterRendering: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      };
      await html2pdf().set(opt).from(previewRef.current).save();
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveBill = async (goToPreview = false) => {
    const key = getBillStorageKey(patient, enquiry);
    const payload = {
      ...bill,
      totals: {
        totalVat: Number(calculations.totalVat.toFixed(2)),
        totalNet: Number(calculations.totalNet.toFixed(2)),
        totalAmount: Number(calculations.totalAmount.toFixed(2)),
      },
    };
    try {
      localStorage.setItem(key, JSON.stringify(payload));
    } catch {}

    if (!enquiryTargetId) {
      Swal.fire({
        icon: "success",
        title: "Saved",
        text: "Medical Escort Bill saved locally",
        timer: 1600,
        showConfirmButton: false,
      });
      if (goToPreview) setMode("preview");
      return;
    }

    setSaving(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.post(
        `${API_BASE}/medical-escort-bill/${encodeURIComponent(enquiryTargetId)}`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );
      if (res?.data?.success === false) {
        Swal.fire({
          icon: "error",
          title: "Save Failed",
          text: res?.data?.message || "Failed to save Medical Escort Bill",
        });
        return;
      }
      Swal.fire({
        icon: "success",
        title: "Saved!",
        text: res?.data?.message || "Medical Escort Bill saved successfully",
        timer: 1600,
        showConfirmButton: false,
      });
      if (goToPreview) setMode("preview");
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Save Failed",
        text:
          err?.response?.data?.message ||
          `Failed to save Medical Escort Bill (${err?.response?.status || "Network Error"})`,
      });
      if (goToPreview) setMode("preview");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      scroll="paper"
      sx={{ zIndex: 1400 }}
      PaperProps={{
        sx: {
          borderRadius: "14px",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          margin: "16px",
        },
      }}
    >
      <DialogTitle
        className="d-flex align-items-center justify-content-between flex-wrap gap-2"
        style={{
          background: "#f8fafc",
          borderBottom: "1px solid #e2e8f0",
          flexShrink: 0,
          padding: "12px 20px",
        }}
      >
        <div>
          <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            <i className="fa-solid fa-file-invoice-dollar text-primary me-2" />
            Medical Escort VAT Invoice
          </div>
          <div className="small text-muted">
            {enquiry?.enquiryId ? `${enquiry.enquiryId} · ` : ""}
            {bill.invoiceTo}
          </div>
        </div>

        <div className="btn-group btn-group-sm" role="group">
          <button
            type="button"
            className={`btn btn-sm ${
              mode === "edit" ? "btn-primary" : "btn-outline-secondary"
            }`}
            onClick={() => setMode("edit")}
          >
            <i className="fa fa-edit me-1" /> Edit Details
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              mode === "preview" ? "btn-primary" : "btn-outline-secondary"
            }`}
            onClick={() => setMode("preview")}
          >
            <i className="fa fa-eye me-1" /> Preview &amp; Download PDF
          </button>
        </div>
      </DialogTitle>

      <DialogContent
        dividers
        sx={{
          overflowY: "auto",
          flex: "1 1 auto",
          maxHeight: "calc(90vh - 130px)",
          backgroundColor: mode === "preview" ? "#e2e8f0" : "#ffffff",
          padding: "18px 20px",
        }}
      >
        {mode === "edit" ? (
          <div className="d-flex flex-column gap-3">
            {/* Invoice Header Fields */}
            <div className="row g-3">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">
                  Invoice To (Patient Name)
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.invoiceTo}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, invoiceTo: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold mb-1">
                  Invoice No
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.invoiceNo}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, invoiceNo: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold mb-1">Date</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.date}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, date: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold mb-1">Terms</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.terms}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, terms: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold mb-1">Due Date</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.dueDate}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, dueDate: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">
                  Currency
                </label>
                <select
                  className="form-select form-select-sm"
                  value={bill.currency}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, currency: e.target.value }))
                  }
                >
                  <option value="MUR">MUR</option>
                  <option value="USD">USD</option>
                  <option value="INR">INR</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">
                  VAT Registration No.
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={bill.vatRegNo}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, vatRegNo: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-6 d-flex align-items-end">
                <div className="form-check mb-1">
                  <input
                    id="escort-bill-stamp-toggle"
                    type="checkbox"
                    className="form-check-input"
                    checked={Boolean(bill.showStamp)}
                    onChange={(e) =>
                      setBill((p) => ({ ...p, showStamp: e.target.checked }))
                    }
                  />
                  <label
                    htmlFor="escort-bill-stamp-toggle"
                    className="form-check-label small fw-semibold"
                  >
                    Include OMCA Stamp on Invoice
                  </label>
                </div>
              </div>
            </div>

            {/* Line Items */}
            <div className="border rounded-3 p-3 bg-light">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="fw-bold small text-dark">Line Items</span>
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  onClick={() =>
                    setBill((p) => ({
                      ...p,
                      items: [
                        ...(p.items || []),
                        {
                          date: p.date,
                          activity: "Air Medical Escort Team",
                          description: "",
                          vatLabel: "Mauritian Tax (15%)",
                          vatRate: 15,
                          qty: 1,
                          rate: 0,
                        },
                      ],
                    }))
                  }
                >
                  <i className="fa fa-plus me-1" /> Add Line Item
                </button>
              </div>

              <div className="d-flex flex-column gap-2">
                {bill.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white p-3 rounded border row g-2 m-0 align-items-start"
                  >
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">
                        Date
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={item.date}
                        onChange={(e) =>
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx ? { ...r, date: e.target.value } : r,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold mb-1">
                        Activity
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={item.activity}
                        onChange={(e) =>
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx ? { ...r, activity: e.target.value } : r,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">
                        VAT (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        className="form-control form-control-sm"
                        value={item.vatRate}
                        onChange={(e) => {
                          const v = e.target.value;
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    vatRate: v,
                                    vatLabel: `Mauritian Tax (${v || 0}%)`,
                                  }
                                : r,
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">
                        QTY
                      </label>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        value={item.qty}
                        onChange={(e) =>
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx ? { ...r, qty: e.target.value } : r,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">
                        Rate ({bill.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={item.rate}
                        onChange={(e) =>
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx ? { ...r, rate: e.target.value } : r,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="col-md-1 text-end pt-4">
                      {bill.items.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          onClick={() =>
                            setBill((p) => ({
                              ...p,
                              items: p.items.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <i className="fa fa-trash" />
                        </button>
                      )}
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold mb-1">
                        Description
                      </label>
                      <textarea
                        rows={5}
                        className="form-control form-control-sm"
                        value={item.description}
                        onChange={(e) =>
                          setBill((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx
                                ? { ...r, description: e.target.value }
                                : r,
                            ),
                          }))
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Calculation Strip */}
            <div className="d-flex flex-wrap justify-content-end gap-4 px-2 small">
              <div>
                INCLUDES VAT TOTAL:{" "}
                <strong>{formatMoney(calculations.totalVat)}</strong>
              </div>
              <div>
                NET: <strong>{formatMoney(calculations.totalNet)}</strong>
              </div>
              <div>
                TOTAL / BALANCE DUE:{" "}
                <strong className="text-primary">
                  {bill.currency} {formatMoney(calculations.totalAmount)}
                </strong>
              </div>
            </div>
          </div>
        ) : (
          /* LIVE PDF PREVIEW MATCHING Medical Escort bill.pdf */
          <div
            ref={previewRef}
            style={{
              width: "100%",
              maxWidth: "794px",
              margin: "0 auto",
              background: "#ffffff",
              padding: "36px 40px",
              color: "#111827",
              fontFamily: "Arial, Helvetica, sans-serif",
              fontWeight: 400,
              boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
            }}
          >
            {/* Company Header */}
            <div style={{ marginBottom: "28px" }}>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                {bill.companyName}
              </div>
              <div style={{ fontSize: "11px", lineHeight: 1.55, color: "#1f2937", marginTop: "3px", fontWeight: 400 }}>
                <div>{bill.addressLine1}</div>
                <div>{bill.addressLine2}</div>
                <div>{bill.email}</div>
                <div>{bill.website}</div>
                <div>VAT Registration No.: {bill.vatRegNo}</div>
              </div>
            </div>

            {/* VAT Invoice Heading */}
            <div
              style={{
                fontSize: "20px",
                fontWeight: 400,
                color: "#4a80ab",
                marginBottom: "14px",
              }}
            >
              VAT Invoice
            </div>

            {/* Invoice To + Invoice Metadata */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: "24px",
                fontSize: "12px",
              }}
            >
              <div>
                <div style={{ fontSize: "11px", color: "#6b7280", marginBottom: "2px" }}>
                  INVOICE TO
                </div>
                <div style={{ fontSize: "13px", color: "#111827" }}>
                  {bill.invoiceTo}
                </div>
              </div>

              <table style={{ width: "36%", borderCollapse: "collapse", fontSize: "11.5px" }}>
                <tbody>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "2px 24px 2px 0" }}>INVOICE</td>
                    <td style={{ color: "#111827", padding: "2px 0" }}>{bill.invoiceNo}</td>
                  </tr>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "2px 24px 2px 0" }}>DATE</td>
                    <td style={{ color: "#111827", padding: "2px 0" }}>{bill.date}</td>
                  </tr>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "2px 24px 2px 0" }}>TERMS</td>
                    <td style={{ color: "#111827", padding: "2px 0" }}>{bill.terms}</td>
                  </tr>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "2px 24px 2px 0" }}>DUE DATE</td>
                    <td style={{ color: "#111827", padding: "2px 0" }}>{bill.dueDate}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Line Items Table */}
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "11.5px",
                marginBottom: "18px",
              }}
            >
              <thead>
                <tr style={{ backgroundColor: "#e6f0f7" }}>
                  <th style={{ textAlign: "left", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    DATE
                  </th>
                  <th style={{ textAlign: "left", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    ACTIVITY
                  </th>
                  <th style={{ textAlign: "left", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    DESCRIPTION
                  </th>
                  <th style={{ textAlign: "right", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    VAT
                  </th>
                  <th style={{ textAlign: "right", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    QTY
                  </th>
                  <th style={{ textAlign: "right", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    RATE
                  </th>
                  <th style={{ textAlign: "right", padding: "7px 8px", color: "#4a80ab", fontWeight: 400 }}>
                    AMOUNT
                  </th>
                </tr>
              </thead>
              <tbody>
                {calculations.items.map((item, idx) => (
                  <tr key={idx} style={{ verticalAlign: "top" }}>
                    <td style={{ padding: "12px 8px", whiteSpace: "nowrap" }}>{item.date}</td>
                    <td style={{ padding: "12px 8px", maxWidth: "125px" }}>{item.activity}</td>
                    <td style={{ padding: "12px 8px", whiteSpace: "pre-line", lineHeight: 1.45 }}>
                      {item.description}
                    </td>
                    <td style={{ padding: "12px 8px", maxWidth: "105px", textAlign: "right" }}>
                      {item.vatLabel || `Mauritian Tax (${item.vatRate}%)`}
                    </td>
                    <td style={{ padding: "12px 8px", textAlign: "right" }}>{item.qty}</td>
                    <td style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                      {formatMoney(item.rate)}
                    </td>
                    <td style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                      {formatMoney(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Dashed Divider */}
            <div style={{ borderTop: "1px dashed #cbd5e1", margin: "14px 0 18px" }} />

            {/* Totals Block */}
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "18px" }}>
              <table style={{ width: "52%", borderCollapse: "collapse", fontSize: "12px" }}>
                <tbody>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "5px 0" }}>INCLUDES VAT TOTAL</td>
                    <td style={{ textAlign: "right", padding: "5px 0" }}>
                      {formatMoney(calculations.totalVat)}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: "#6b7280", padding: "5px 0 12px" }}>TOTAL</td>
                    <td style={{ textAlign: "right", padding: "5px 0 12px" }}>
                      {formatMoney(calculations.totalAmount)}
                    </td>
                  </tr>
                  <tr style={{ borderTop: "1px dashed #cbd5e1" }}>
                    <td style={{ color: "#6b7280", padding: "10px 0 0" }}>BALANCE DUE</td>
                    <td
                      style={{
                        textAlign: "right",
                        padding: "10px 0 0",
                        fontSize: "17px",
                        fontWeight: 700,
                        color: "#111827",
                      }}
                    >
                      {bill.currency} {formatMoney(calculations.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* VAT SUMMARY */}
            <div style={{ marginBottom: "36px" }}>
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  color: "#4a80ab",
                  marginBottom: "4px",
                }}
              >
                VAT SUMMARY
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#e6f0f7" }}>
                    <th style={{ width: "42%", textAlign: "right", padding: "6px 8px", color: "#4a80ab", fontWeight: 400 }}>
                      RATE
                    </th>
                    <th style={{ width: "28%", textAlign: "right", padding: "6px 8px", color: "#4a80ab", fontWeight: 400 }}>
                      VAT
                    </th>
                    <th style={{ width: "30%", textAlign: "right", padding: "6px 8px", color: "#4a80ab", fontWeight: 400 }}>
                      NET
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {calculations.vatSummaryRows.map((row, idx) => (
                    <tr key={idx}>
                      <td style={{ textAlign: "right", padding: "10px 8px" }}>
                        VAT @ {row.vatRate}%
                      </td>
                      <td style={{ textAlign: "right", padding: "10px 8px" }}>
                        {formatMoney(row.vat)}
                      </td>
                      <td style={{ textAlign: "right", padding: "10px 8px" }}>
                        {formatMoney(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Stamp */}
            {bill.showStamp && (
              <div style={{ textAlign: "center", marginTop: "24px", marginBottom: "16px" }}>
                <img
                  src="/assets/img/omca_stamp.png"
                  alt="OMCA Stamp"
                  style={{ height: "105px", objectFit: "contain" }}
                />
              </div>
            )}
          </div>
        )}
      </DialogContent>

      <DialogActions style={{ flexShrink: 0, background: "#f8fafc" }}>
        {mode === "edit" && (
          <Button
            size="small"
            color="warning"
            onClick={() => {
              const fresh = buildInitialBill(patient, enquiry);
              setBill(fresh);
              try {
                localStorage.removeItem(getBillStorageKey(patient, enquiry));
              } catch {}
            }}
            sx={{ mr: "auto" }}
          >
            Reset Default
          </Button>
        )}
        <Button onClick={onClose} size="small">
          Close
        </Button>
        {mode === "edit" ? (
          <>
            <Button
              variant="outlined"
              color="success"
              size="small"
              onClick={() => handleSaveBill(false)}
              disabled={saving}
            >
              <i className="fa fa-save me-1" />
              {saving ? "Saving..." : "Save Bill"}
            </Button>
            <Button
              variant="contained"
              size="small"
              onClick={() => handleSaveBill(true)}
              disabled={saving}
            >
              <i className="fa fa-eye me-1" /> Save &amp; Preview
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outlined"
              size="small"
              onClick={() => setMode("edit")}
            >
              <i className="fa fa-edit me-1" /> Back to Edit
            </Button>
            <Button
              variant="contained"
              color="success"
              size="small"
              onClick={handleDownloadPdf}
              disabled={downloading}
            >
              <i className="fa fa-download me-1" />
              {downloading ? "Generating PDF..." : "Download PDF"}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
