import React, { useEffect, useMemo, useRef, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import CircularProgress from "@mui/material/CircularProgress";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { fetchGHServiceDetails } from "../../../services/guestHouseServicesApi";
import omcaLtdLogo from "../../../img/omca-ltd-logo.png";

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const twoDigitsToWords = (n) => {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
};

const threeDigitsToWords = (n) => {
  if (n === 0) return "";
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return `${h ? `${ONES[h]} Hundred${rem ? " " : ""}` : ""}${rem ? twoDigitsToWords(rem) : ""}`;
};

const numberToWords = (num, currencyPrefix = "USD") => {
  const value = Number(num);
  if (!Number.isFinite(value) || value < 0) return `${currencyPrefix} Zero Only`;
  const rounded = Math.round(value * 100);
  const whole = Math.floor(rounded / 100);
  const cents = rounded % 100;

  let words = "";
  if (whole === 0) {
    words = "Zero";
  } else {
    const crore = Math.floor(whole / 10000000);
    const lakh = Math.floor((whole % 10000000) / 100000);
    const thousand = Math.floor((whole % 100000) / 1000);
    const rest = whole % 1000;
    const parts = [];
    if (crore) parts.push(`${threeDigitsToWords(crore)} Crore`);
    if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    if (thousand) parts.push(`${threeDigitsToWords(thousand)} Thousand`);
    if (rest) parts.push(threeDigitsToWords(rest));
    words = parts.join(" ");
  }

  const subUnit = currencyPrefix === "INR" ? "Paise" : "Cents";
  if (cents > 0) {
    return `${currencyPrefix} ${words} and ${twoDigitsToWords(cents)} ${subUnit} Only`;
  }
  return `${currencyPrefix} ${words} Only`;
};

const formatAmt = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatShortInvoiceDate = (raw) => {
  const d = raw ? new Date(raw) : new Date();
  if (isNaN(d.getTime())) return String(raw || "");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  const mon = months[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);
  return `${day}-${mon}-${yr}`;
};

const calcStayDays = (fromStr, toStr) => {
  if (!fromStr || !toStr || fromStr === "-" || toStr === "-") return 1;
  const from = new Date(fromStr);
  const to = new Date(toStr);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return 1;
  const diff = Math.round((to - from) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 1;
};

export default function GHInvoiceModal({ open, onClose, recordId, initialRecord = null }) {
  const invoiceRef = useRef(null);
  const [record, setRecord] = useState(initialRecord);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [logoBase64, setLogoBase64] = useState("");

  const [invoiceNo, setInvoiceNo] = useState("");
  const [refNo, setRefNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [cgstRate, setCgstRate] = useState(2.5);
  const [sgstRate, setSgstRate] = useState(2.5);
  const [currencyMode, setCurrencyMode] = useState("USD"); // "USD" | "INR"

  useEffect(() => {
    let active = true;
    const toBase64 = async () => {
      try {
        const resp = await fetch(omcaLtdLogo);
        const blob = await resp.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          if (active && reader.result) setLogoBase64(reader.result);
        };
        reader.readAsDataURL(blob);
      } catch {
        // Fallback to imported asset path
      }
    };
    toBase64();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setRecord(initialRecord || null);
    const idToUse =
      recordId ||
      initialRecord?.booking_id ||
      initialRecord?.id ||
      initialRecord?._id ||
      initialRecord?.guestHouseServiceId;

    const defaultInvNo =
      initialRecord?.invoice_no ||
      initialRecord?.booking_id ||
      (initialRecord?.id ? `GH-${initialRecord.id}` : "");
    setInvoiceNo(defaultInvNo);
    setRefNo(initialRecord?.ref_no || "");
    setInvoiceDate(formatShortInvoiceDate(initialRecord?.createdAt || new Date()));

    if (!idToUse) return;
    let cancelled = false;
    setLoading(true);
    fetchGHServiceDetails(idToUse)
      .then((data) => {
        if (cancelled || !data) return;
        setRecord(data);
        setInvoiceNo(
          data.invoice_no ||
            data.booking_id ||
            (data.id ? `GH-${data.id}` : defaultInvNo)
        );
        setInvoiceDate(formatShortInvoiceDate(data.createdAt || new Date()));
      })
      .catch(() => {
        // Keep initialRecord if fetch fails
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, recordId, initialRecord]);

  const invoiceData = useMemo(() => {
    const rec = record || {};
    const partyName = rec.name || rec.patient_name || "Patient";
    const stayFrom =
      rec.checkin ||
      rec.stayDateRangeFrom ||
      (rec.stayDateRange?.from ? rec.stayDateRange.from.slice(0, 10) : "");
    const stayTo =
      rec.checkout ||
      rec.stayDateRangeTo ||
      (rec.stayDateRange?.to ? rec.stayDateRange.to.slice(0, 10) : "");
    const stayDays = calcStayDays(stayFrom, stayTo);

    const roomAmount = Number(
      rec.room_amount !== undefined
        ? rec.room_amount
        : rec.room_payment_amount !== undefined
        ? rec.room_payment_amount
        : rec.payment_amount || 0
    );

    const items = [];
    if (roomAmount > 0) {
      items.push({
        description: "Room Rent",
        hsn: "",
        qty: stayDays,
        unit: "day",
        rate: roomAmount / stayDays,
        amount: roomAmount,
      });
    }

    const servicesList = Array.isArray(rec.services) ? rec.services : [];
    servicesList.forEach((svc) => {
      const qty = Number(svc.quantity || 1) || 1;
      const uPrice = Number(svc.unit_price !== undefined ? svc.unit_price : svc.price || 0);
      const amount = Number(
        svc.final_price !== undefined ? svc.final_price : uPrice * qty
      );
      const dur = String(svc.duration || "").toLowerCase();
      const unit = dur.includes("day") ? "day" : dur.includes("month") ? "month" : "unit";
      items.push({
        description: svc.service_name || svc.serviceName || "Service",
        hsn: svc.hsn_sac || "",
        qty,
        unit,
        rate: qty > 0 ? amount / qty : amount,
        amount,
      });
    });

    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
    const cgstAmt = Math.round(subtotal * (Number(cgstRate) || 0)) / 100;
    const sgstAmt = Math.round(subtotal * (Number(sgstRate) || 0)) / 100;
    const totalTax = cgstAmt + sgstAmt;
    const grandTotal = subtotal + totalTax;

    const totalQtyDays = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    const allDays = items.length > 0 && items.every((i) => i.unit === "day");

    return {
      partyName,
      items,
      subtotal,
      cgstAmt,
      sgstAmt,
      totalTax,
      grandTotal,
      totalQtyText: items.length > 0 ? `${totalQtyDays} ${allDays ? "day" : "qty"}` : "",
    };
  }, [record, cgstRate, sgstRate]);

  const currencySymbol = currencyMode === "INR" ? "₹" : "$";
  const currencyCode = currencyMode === "INR" ? "INR" : "USD";

  const handleDownloadPdf = async () => {
    if (!invoiceRef.current) return;
    setDownloading(true);
    try {
      const canvas = await html2canvas(invoiceRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgProps = pdf.getImageProperties(imgData);
      const imgHeight = (imgProps.height * pageWidth) / imgProps.width;
      const finalHeight = imgHeight > pageHeight ? pageHeight : imgHeight;
      pdf.addImage(imgData, "PNG", 0, 0, pageWidth, finalHeight);
      const safeName = (invoiceData.partyName || "Patient").replace(/[^a-zA-Z0-9_-]/g, "_");
      const safeInv = (invoiceNo || "Invoice").replace(/[^a-zA-Z0-9_-]/g, "_");
      pdf.save(`Tax_Invoice_${safeInv}_${safeName}.pdf`);
    } catch (err) {
      console.error("Failed to generate invoice PDF:", err);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (!invoiceRef.current) return;
    const printWin = window.open("", "_blank", "width=900,height=1000");
    if (!printWin) return;
    printWin.document.write(`
      <html>
        <head>
          <title>Tax Invoice - ${invoiceNo || ""}</title>
          <style>
            @page { size: A4; margin: 10mm; }
            body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; }
          </style>
        </head>
        <body>${invoiceRef.current.outerHTML}</body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
      printWin.close();
    }, 300);
  };

  const emptyFillerCount = Math.max(0, 10 - invoiceData.items.length);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className="gh-modal-dialog gh-modal-lg"
      scroll="paper"
      disableAutoFocus
      disableRestoreFocus
      PaperProps={{
        style: {
          borderRadius: "14px",
          height: "min(880px, calc(100dvh - 24px))",
          maxHeight: "calc(100dvh - 24px)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        },
      }}
    >
      {/* Top Toolbar */}
      <div
        style={{
          background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
          color: "#fff",
          padding: "12px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
          flexShrink: 0,
        }}
      >
        <div className="d-flex align-items-center gap-2">
          <i className="fa-solid fa-file-invoice-dollar fs-5" />
          <div>
            <h6 className="mb-0 fw-bold">Tax Invoice — {invoiceData.partyName}</h6>
            <small style={{ opacity: 0.85, fontSize: "11.5px" }}>
              OMCA Medical Services Pvt Ltd • {invoiceNo || "Draft"}
            </small>
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-light btn-sm fw-semibold"
            onClick={handlePrint}
            disabled={loading || downloading}
          >
            <i className="fa fa-print me-1" /> Print
          </button>
          <button
            type="button"
            className="btn btn-success btn-sm fw-bold"
            onClick={handleDownloadPdf}
            disabled={loading || downloading}
          >
            {downloading ? (
              <>
                <i className="fa fa-spinner fa-spin me-1" /> Generating...
              </>
            ) : (
              <>
                <i className="fa fa-download me-1" /> Download PDF
              </>
            )}
          </button>
          <button
            type="button"
            className="btn btn-sm text-white"
            style={{ background: "rgba(255,255,255,0.18)", borderRadius: "50%", width: 30, height: 30 }}
            onClick={onClose}
            aria-label="Close"
          >
            <i className="fa fa-times" />
          </button>
        </div>
      </div>

      {/* Quick Editable Invoice Fields Bar */}
      <div
        style={{
          background: "#f1f5f9",
          borderBottom: "1px solid #cbd5e1",
          padding: "10px 20px",
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <div style={{ minWidth: "120px", flex: "1 1 120px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            Invoice No.
          </label>
          <input
            type="text"
            className="form-control form-control-sm"
            value={invoiceNo}
            onChange={(e) => setInvoiceNo(e.target.value)}
          />
        </div>
        <div style={{ minWidth: "110px", flex: "1 1 110px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            Ref. No.
          </label>
          <input
            type="text"
            className="form-control form-control-sm"
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
            placeholder="Optional"
          />
        </div>
        <div style={{ minWidth: "110px", flex: "1 1 110px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            Dated
          </label>
          <input
            type="text"
            className="form-control form-control-sm"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
          />
        </div>
        <div style={{ width: "82px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            CGST %
          </label>
          <input
            type="number"
            step="0.5"
            min="0"
            className="form-control form-control-sm"
            value={cgstRate}
            onChange={(e) => setCgstRate(e.target.value)}
          />
        </div>
        <div style={{ width: "82px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            SGST %
          </label>
          <input
            type="number"
            step="0.5"
            min="0"
            className="form-control form-control-sm"
            value={sgstRate}
            onChange={(e) => setSgstRate(e.target.value)}
          />
        </div>
        <div style={{ width: "92px" }}>
          <label className="form-label mb-0 fw-semibold" style={{ fontSize: "11px", color: "#475569" }}>
            Currency
          </label>
          <select
            className="form-select form-select-sm"
            value={currencyMode}
            onChange={(e) => setCurrencyMode(e.target.value)}
          >
            <option value="USD">USD ($)</option>
            <option value="INR">INR (₹)</option>
          </select>
        </div>
      </div>

      {/* Invoice Preview Body */}
      <DialogContent style={{ background: "#e2e8f0", padding: "18px", overflowY: "auto", flex: "1 1 auto", minHeight: 0 }}>
        {loading && !record ? (
          <div className="text-center py-5">
            <CircularProgress size={32} />
            <div className="small text-muted mt-2">Loading booking invoice details...</div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <div
              ref={invoiceRef}
              style={{
                width: "740px",
                minHeight: "1020px",
                margin: "0 auto",
                backgroundColor: "#ffffff",
                padding: "30px 36px",
                fontFamily: "Arial, Helvetica, sans-serif",
                fontSize: "11.5px",
                color: "#000000",
                boxShadow: "0 4px 18px rgba(0,0,0,0.12)",
                boxSizing: "border-box",
              }}
            >
              {/* Top Invoice No / Date Row */}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "6px" }}>
                <div>
                  <div>
                    Invoice No. <strong>{invoiceNo || "—"}</strong>
                  </div>
                  <div>Ref. No. {refNo}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  Dated <strong>{invoiceDate}</strong>
                </div>
              </div>

              {/* Company Header with Logo */}
              <div style={{ position: "relative", textAlign: "center", marginBottom: "14px", minHeight: "74px" }}>
                {(logoBase64 || omcaLtdLogo) && (
                  <img
                    src={logoBase64 || omcaLtdLogo}
                    alt="OMCA Medical Services Pvt Ltd"
                    style={{
                      position: "absolute",
                      left: "4px",
                      top: "8px",
                      height: "52px",
                      width: "auto",
                      objectFit: "contain",
                    }}
                  />
                )}
                <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "2px" }}>
                  OMCA Medical Services Pvt Ltd
                </div>
                <div style={{ fontSize: "11px", lineHeight: "1.35" }}>
                  <div>House No-1350 SP, Street-1</div>
                  <div>Sec 31/32A, Gurgaon,122015</div>
                  <div>GSTIN/UIN: 06AAECO4614P1Z5</div>
                  <div>State Name : Haryana, Code : 06</div>
                  <div>E-Mail : omcaguesthouse@gmail.com</div>
                </div>
              </div>

              {/* Tax Invoice Title */}
              <div style={{ textAlign: "center", fontWeight: 700, fontSize: "14px", marginBottom: "12px" }}>
                Tax Invoice
              </div>

              {/* Party Name */}
              <div style={{ textAlign: "center", fontSize: "12px", marginBottom: "10px" }}>
                Party : <strong>{invoiceData.partyName}</strong>
              </div>

              {/* Main Line Items Table */}
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  border: "1px solid #000",
                  fontSize: "11px",
                }}
              >
                <thead>
                  <tr style={{ borderBottom: "1px solid #000" }}>
                    <th style={{ borderRight: "1px solid #000", padding: "4px", width: "32px", textAlign: "center", fontWeight: 400 }}>
                      Sl No.
                    </th>
                    <th style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "center", fontWeight: 400 }}>
                      Description of Services
                    </th>
                    <th style={{ borderRight: "1px solid #000", padding: "4px", width: "68px", textAlign: "center", fontWeight: 400 }}>
                      HSN/SAC
                    </th>
                    <th style={{ borderRight: "1px solid #000", padding: "4px", width: "68px", textAlign: "center", fontWeight: 400 }}>
                      Quantity
                    </th>
                    <th style={{ borderRight: "1px solid #000", padding: "4px", width: "74px", textAlign: "center", fontWeight: 400 }}>
                      Rate
                    </th>
                    <th style={{ borderRight: "1px solid #000", padding: "4px", width: "38px", textAlign: "center", fontWeight: 400 }}>
                      per
                    </th>
                    <th style={{ padding: "4px 6px", width: "92px", textAlign: "center", fontWeight: 400 }}>
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceData.items.length === 0 ? (
                    <tr>
                      <td style={{ borderRight: "1px solid #000", padding: "6px 4px", textAlign: "center" }}>1</td>
                      <td style={{ borderRight: "1px solid #000", padding: "6px", fontWeight: 600 }}>Guest House Services</td>
                      <td style={{ borderRight: "1px solid #000", padding: "6px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "6px 4px", textAlign: "right" }}>1 unit</td>
                      <td style={{ borderRight: "1px solid #000", padding: "6px 4px", textAlign: "right" }}>0.00</td>
                      <td style={{ borderRight: "1px solid #000", padding: "6px 4px" }}>unit</td>
                      <td style={{ padding: "6px", textAlign: "right", fontWeight: 700 }}>0.00</td>
                    </tr>
                  ) : (
                    invoiceData.items.map((item, idx) => (
                      <tr key={idx}>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 4px", textAlign: "center" }}>
                          {idx + 1}
                        </td>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 6px", fontWeight: 700 }}>
                          {item.description}
                        </td>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 4px", textAlign: "center" }}>
                          {item.hsn}
                        </td>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 6px", textAlign: "right", fontWeight: 700 }}>
                          {item.qty} {item.unit}
                        </td>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 6px", textAlign: "right" }}>
                          {formatAmt(item.rate)}
                        </td>
                        <td style={{ borderRight: "1px solid #000", padding: "3px 4px", textAlign: "center" }}>
                          {item.unit}
                        </td>
                        <td style={{ padding: "3px 6px", textAlign: "right", fontWeight: 700 }}>
                          {formatAmt(item.amount)}
                        </td>
                      </tr>
                    ))
                  )}

                  {/* Subtotal Row */}
                  <tr>
                    <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "2px 6px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                    <td style={{ borderTop: "1px solid #000", padding: "3px 6px", textAlign: "right" }}>
                      {formatAmt(invoiceData.subtotal)}
                    </td>
                  </tr>

                  {/* Output CGST & SGST */}
                  {Number(cgstRate) > 0 && (
                    <tr>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 6px", textAlign: "right", fontWeight: 700, fontStyle: "italic" }}>
                        Output CGST {cgstRate}%
                      </td>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 6px", textAlign: "right" }}>
                        {Number(cgstRate).toFixed(2)}
                      </td>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px", textAlign: "center" }}>%</td>
                      <td style={{ padding: "2px 6px", textAlign: "right", fontWeight: 700 }}>
                        {formatAmt(invoiceData.cgstAmt)}
                      </td>
                    </tr>
                  )}
                  {Number(sgstRate) > 0 && (
                    <tr>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 6px", textAlign: "right", fontWeight: 700, fontStyle: "italic" }}>
                        Output SGST {sgstRate} %
                      </td>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px" }} />
                      <td style={{ borderRight: "1px solid #000", padding: "2px 6px", textAlign: "right" }}>
                        {Number(sgstRate).toFixed(2)}
                      </td>
                      <td style={{ borderRight: "1px solid #000", padding: "2px 4px", textAlign: "center" }}>%</td>
                      <td style={{ padding: "2px 6px", textAlign: "right", fontWeight: 700 }}>
                        {formatAmt(invoiceData.sgstAmt)}
                      </td>
                    </tr>
                  )}

                  {/* Vertical spacer rows */}
                  {Array.from({ length: emptyFillerCount }).map((_, idx) => (
                    <tr key={`fill-${idx}`} style={{ height: "22px" }}>
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td style={{ borderRight: "1px solid #000" }} />
                      <td />
                    </tr>
                  ))}

                  {/* Total Row */}
                  <tr style={{ borderTop: "1px solid #000" }}>
                    <td style={{ borderRight: "1px solid #000", padding: "4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      Total
                    </td>
                    <td style={{ borderRight: "1px solid #000", padding: "4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {invoiceData.totalQtyText}
                    </td>
                    <td style={{ borderRight: "1px solid #000", padding: "4px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "4px" }} />
                    <td style={{ padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {currencySymbol} {formatAmt(invoiceData.grandTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Amount Chargeable in words */}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10.5px", marginTop: "4px" }}>
                <span>Amount Chargeable (in words)</span>
                <span style={{ fontStyle: "italic" }}>E. &amp; O.E</span>
              </div>
              <div style={{ fontWeight: 700, fontSize: "11.5px", marginBottom: "8px" }}>
                {numberToWords(invoiceData.grandTotal, currencyCode)}
              </div>

              {/* Tax Summary Table */}
              <table
                style={{
                  width: "100%",
                  borderCollapse: "separate",
                  borderSpacing: 0,
                  border: "1px solid #000",
                  fontSize: "10.5px",
                  marginBottom: "8px",
                }}
              >
                <thead>
                  <tr>
                    <th rowSpan={2} style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "center", verticalAlign: "middle", fontWeight: 400 }}>
                      HSN/SAC
                    </th>
                    <th rowSpan={2} style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "center", verticalAlign: "middle", fontWeight: 400 }}>
                      Taxable Value
                    </th>
                    <th colSpan={2} style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 6px", textAlign: "center", fontWeight: 400 }}>
                      CGST
                    </th>
                    <th colSpan={2} style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 6px", textAlign: "center", fontWeight: 400 }}>
                      SGST/UTGST
                    </th>
                    <th rowSpan={2} style={{ borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "center", verticalAlign: "middle", fontWeight: 400 }}>
                      Total Tax Amount
                    </th>
                  </tr>
                  <tr>
                    <th style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 4px", textAlign: "center", fontWeight: 400 }}>Rate</th>
                    <th style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 4px", textAlign: "center", fontWeight: 400 }}>Amount</th>
                    <th style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 4px", textAlign: "center", fontWeight: 400 }}>Rate</th>
                    <th style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 4px", textAlign: "center", fontWeight: 400 }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px" }} />
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {formatAmt(invoiceData.subtotal)}
                    </td>
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {Number(cgstRate).toFixed(2)}%
                    </td>
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {formatAmt(invoiceData.cgstAmt)}
                    </td>
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {Number(sgstRate).toFixed(2)}%
                    </td>
                    <td style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {formatAmt(invoiceData.sgstAmt)}
                    </td>
                    <td style={{ borderBottom: "1px solid #000", padding: "4px 6px", textAlign: "right" }}>
                      {formatAmt(invoiceData.totalTax)}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      Total
                    </td>
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {formatAmt(invoiceData.subtotal)}
                    </td>
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {formatAmt(invoiceData.cgstAmt)}
                    </td>
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px" }} />
                    <td style={{ borderRight: "1px solid #000", padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {formatAmt(invoiceData.sgstAmt)}
                    </td>
                    <td style={{ padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>
                      {formatAmt(invoiceData.totalTax)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Tax Amount in words */}
              <div style={{ fontSize: "10.5px", marginBottom: "14px" }}>
                Tax Amount (in words) : <strong>{numberToWords(invoiceData.totalTax, currencyCode)}</strong>
              </div>

              {/* Declaration & Authorised Signatory */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "20px", fontSize: "10px" }}>
                <div style={{ maxWidth: "56%", lineHeight: "1.4" }}>
                  <div style={{ textDecoration: "underline", marginBottom: "2px" }}>Declaration</div>
                  <div>
                    We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                  </div>
                </div>
                <div style={{ textAlign: "right", minWidth: "210px" }}>
                  <div style={{ fontWeight: 700, marginBottom: "28px" }}>for OMCA Medical Services Pvt Ltd</div>
                  <div>Authorised Signatory</div>
                </div>
              </div>

              {/* Computer Generated Footer */}
              <div style={{ textAlign: "center", fontSize: "10px", marginTop: "18px" }}>
                This is a Computer Generated Invoice
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
