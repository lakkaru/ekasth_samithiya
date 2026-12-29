import React from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  Grid2,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material"
import { Print as PrintIcon } from "@mui/icons-material"

export const BENEFIT_TYPE_LABELS = {
  regular: "සාමාන්‍ය අවමංගල්‍ය ප්‍රතිලාභය",
  suspended_50: "අත්හිටුවූ සාමාජිකත්වය (50% ප්‍රතිලාභය)",
  no_ceremony: "උත්සවයක් නොපවත්වන මරණයක්",
  spouse_parent: "කලත්‍රයාගේ මව/පියා මරණ ප්‍රතිලාභය",
  guest: "ආගන්තුක මරණ ප්‍රතිලාභය",
  custom: "විශේෂ / අභිරුචි ප්‍රතිලාභය",
}

const fmtCurrency = (value) => {
  const num = Number(value) || 0
  return `රු. ${Math.round(num).toLocaleString("en-US")}`
}

const fmtDate = (value) => {
  if (!value) return "-"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

export default function FuneralBenefitInvoice({
  funeral,
  member,
  voucherData,
  isSaved = false,
}) {
  if (!funeral || !member || !voucherData) return null

  const {
    invoiceNumber,
    settledDate,
    benefitType,
    grossBenefitAmount = 0,
    entitledCoconuts = 0,
    givenCoconuts = 0,
    riceKg = 0,
    shortfallCoconutsQty: rawShortfallQty,
    coconutShortfallAmount: rawShortfallAmount,
    totalCashBenefitAmount: rawTotalCashBenefit,
    deductions = {},
    totalDeductions = 0,
    netPayableAmount = 0,
    paidToName = "",
    paidToNic = "",
    paidToRelationship = "",
    remarks = "",
  } = voucherData

  const membershipDue = Number(deductions.membershipDue) || 0
  const fineDue = Number(deductions.fineDue) || 0
  const loanPrinciple = Number(deductions.loanPrinciple) || 0
  const loanInterest = Number(deductions.loanInterest) || 0
  const loanPenaltyInterest = Number(deductions.loanPenaltyInterest) || 0
  const loanTotal = loanPrinciple + loanInterest + loanPenaltyInterest
  const coconutMarketPrice = Number(deductions.coconutMarketPrice) || 0
  const extraCoconutsQty = Number(deductions.extraCoconutsQty) || 0
  const extraCoconutsAmount = Math.round(extraCoconutsQty * coconutMarketPrice)
  const shortfallCoconutsQty =
    rawShortfallQty !== undefined && rawShortfallQty !== null
      ? Number(rawShortfallQty) || 0
      : Math.max(0, Number(entitledCoconuts) - Number(givenCoconuts))
  const coconutShortfallAmount =
    rawShortfallAmount !== undefined && rawShortfallAmount !== null
      ? Number(rawShortfallAmount) || 0
      : Math.round(shortfallCoconutsQty * coconutMarketPrice)
  const totalCashBenefit =
    rawTotalCashBenefit !== undefined && rawTotalCashBenefit !== null
      ? Number(rawTotalCashBenefit) || 0
      : Number(grossBenefitAmount || 0) + coconutShortfallAmount
  const storeKeeperCharge = Number(deductions.storeKeeperCharge) || 0
  const speakerOperatorCharge = Number(deductions.speakerOperatorCharge) || 0
  const speakerHireAmount = Number(deductions.speakerHireAmount) || 0
  const otherDeductionAmount = Number(deductions.otherDeductionAmount) || 0
  const otherDeductionNote = deductions.otherDeductionNote || ""

  const deductionRows = []
  if (membershipDue > 0) {
    deductionRows.push({
      label: "මාසික සාමාජික හිඟ මුදල්",
      detail: "",
      amount: membershipDue,
    })
  }
  if (fineDue > 0) {
    deductionRows.push({
      label: "දඩ හිඟ මුදල්",
      detail: "",
      amount: fineDue,
    })
  }
  if (loanTotal > 0) {
    const parts = []
    if (loanPrinciple > 0) parts.push(`මූලික: ${fmtCurrency(loanPrinciple)}`)
    if (loanInterest > 0) parts.push(`පොලිය: ${fmtCurrency(loanInterest)}`)
    if (loanPenaltyInterest > 0)
      parts.push(`දඩ පොලිය: ${fmtCurrency(loanPenaltyInterest)}`)
    deductionRows.push({
      label: `ණය හිඟ මුදල්${deductions.loanNumber ? ` (ණය අංක: ${deductions.loanNumber})` : ""}`,
      detail: parts.join(" | "),
      amount: loanTotal,
    })
  }
  if (extraCoconutsAmount > 0 || extraCoconutsQty > 0) {
    deductionRows.push({
      label: "අතිරේක පොල් ගෙඩි ගාස්තුව",
      detail: `ගෙඩි ${extraCoconutsQty} × ${fmtCurrency(coconutMarketPrice)}`,
      amount: extraCoconutsAmount,
    })
  }
  if (storeKeeperCharge > 0) {
    deductionRows.push({
      label: "ගබඩා භාරකරු ගාස්තුව (භාණ්ඩ නිකුත් කිරීම)",
      detail: "",
      amount: storeKeeperCharge,
    })
  }
  if (speakerOperatorCharge > 0) {
    deductionRows.push({
      label: "ශබ්ද විකාශන යන්ත්‍ර හසුරුවීමේ ගාස්තුව",
      detail: "",
      amount: speakerOperatorCharge,
    })
  }
  if (speakerHireAmount > 0) {
    deductionRows.push({
      label: "ශබ්ද විකාශන යන්ත්‍ර කුලිය",
      detail: "",
      amount: speakerHireAmount,
    })
  }
  if (otherDeductionAmount > 0) {
    deductionRows.push({
      label: "වෙනත් අඩු කිරීම්",
      detail: otherDeductionNote,
      amount: otherDeductionAmount,
    })
  }

  const displayInvoiceNo =
    invoiceNumber || (isSaved ? "-" : "කෙටුම්පත (සුරැක නැත)")
  const benefitLabel = BENEFIT_TYPE_LABELS[benefitType] || benefitType
  const coconutsSummary =
    shortfallCoconutsQty > 0
      ? `ලබා දුන් ගෙඩි ${givenCoconuts} (හිමි ගෙඩි ${entitledCoconuts}න් හිඟ ගෙඩි ${shortfallCoconutsQty})`
      : extraCoconutsQty > 0
        ? `හිමි ගෙඩි ${entitledCoconuts} + අතිරේක ගෙඩි ${extraCoconutsQty} = මුළු ගෙඩි ${givenCoconuts}`
        : `ගෙඩි ${givenCoconuts}`

  const handlePrint = () => {
    const printWin = window.open("", "_blank", "width=900,height=1000")
    if (!printWin) return

    const deductionRowsHtml =
      deductionRows.length > 0
        ? deductionRows
            .map(
              (row, i) => `
          <tr>
            <td style="text-align:center; width:36px;">${i + 1}</td>
            <td>
              <div style="font-weight:600;">${escapeHtml(row.label)}</div>
              ${
                row.detail
                  ? `<div style="font-size:11px; color:#475569; margin-top:2px;">${escapeHtml(row.detail)}</div>`
                  : ""
              }
            </td>
            <td style="text-align:right; white-space:nowrap; font-weight:600;">${escapeHtml(fmtCurrency(row.amount))}</td>
          </tr>
        `
            )
            .join("")
        : `<tr><td colspan="3" style="text-align:center; color:#64748b; padding:12px;">අඩු කිරීම් නොමැත</td></tr>`

    const isNegative = Number(netPayableAmount) < 0
    const netLabel = isNegative
      ? "සමිතියට ගෙවිය යුතු ඉතිරි මුදල"
      : "ගෙවිය යුතු ශුද්ධ මුදල"
    const netDisplay = fmtCurrency(Math.abs(Number(netPayableAmount) || 0))

    printWin.document.write(`<!DOCTYPE html>
<html lang="si">
<head>
  <meta charset="UTF-8" />
  <title>අවමංගල්‍ය ප්‍රතිලාභ ගෙවීමේ බිල්පත - ${escapeHtml(displayInvoiceNo)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Noto Sans Sinhala', 'Iskoola Pota', Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      font-size: 13px;
      line-height: 1.5;
    }
    .voucher {
      border: 2px solid #1e293b;
      padding: 18px 22px;
      border-radius: 4px;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #1e293b;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .society-name {
      font-size: 19px;
      font-weight: 700;
      margin: 0 0 4px 0;
      color: #0f172a;
    }
    .doc-title {
      font-size: 15px;
      font-weight: 700;
      color: #1e3a8a;
      margin: 0;
      letter-spacing: 0.3px;
    }
    .meta-bar {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      margin-bottom: 12px;
      background: #f8fafc;
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 3px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 18px;
      margin-bottom: 14px;
      font-size: 12.5px;
    }
    .info-row { display: flex; gap: 6px; }
    .info-label { color: #475569; min-width: 130px; font-weight: 600; }
    .section-title {
      font-size: 13px;
      font-weight: 700;
      background: #e2e8f0;
      padding: 5px 10px;
      margin: 12px 0 0 0;
      border: 1px solid #94a3b8;
      border-bottom: none;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    th, td {
      border: 1px solid #94a3b8;
      padding: 7px 10px;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      font-size: 12px;
    }
    .total-row td {
      background: #f8fafc;
      font-weight: 700;
    }
    .net-box {
      margin-top: 12px;
      border: 2px solid ${isNegative ? "#b91c1c" : "#166534"};
      background: ${isNegative ? "#fef2f2" : "#f0fdf4"};
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 15px;
      font-weight: 700;
      color: ${isNegative ? "#991b1b" : "#14532d"};
    }
    .recipient-box {
      margin-top: 14px;
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      font-size: 12.5px;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 24px;
      margin-top: 46px;
      text-align: center;
      font-size: 12px;
    }
    .sig-line {
      border-top: 1px dashed #334155;
      padding-top: 6px;
      font-weight: 600;
    }
    .draft-tag {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 700;
      color: #92400e;
      background: #fef3c7;
      border: 1px solid #f59e0b;
      border-radius: 3px;
    }
  </style>
</head>
<body>
  <div class="voucher">
    <div class="header">
      <div class="society-name">විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය</div>
      <div class="doc-title">අවමංගල්‍ය ප්‍රතිලාභ ගෙවීමේ බිල්පත / වවුචරය</div>
      ${!isSaved ? `<div class="draft-tag">කෙටුම්පත — තවම සුරැක නැත</div>` : ""}
    </div>

    <div class="meta-bar">
      <div><strong>බිල්පත් අංකය:</strong> ${escapeHtml(displayInvoiceNo)}</div>
      <div><strong>ගෙවීම් දිනය:</strong> ${escapeHtml(fmtDate(settledDate))}</div>
    </div>

    <div class="info-grid">
      <div class="info-row"><span class="info-label">සාමාජික අංකය:</span><span>#${escapeHtml(member.member_id)}</span></div>
      <div class="info-row"><span class="info-label">ප්‍රදේශය:</span><span>${escapeHtml(member.area || "-")}</span></div>
      <div class="info-row"><span class="info-label">සාමාජිකයාගේ නම:</span><span>${escapeHtml(member.name || "-")}</span></div>
      <div class="info-row"><span class="info-label">අවමංගල්‍ය දිනය:</span><span>${escapeHtml(fmtDate(funeral.date))}</span></div>
      <div class="info-row"><span class="info-label">මියගිය අයගේ නම:</span><span>${escapeHtml(funeral.deceasedName || "-")}</span></div>
      <div class="info-row"><span class="info-label">ඥාතීත්වය:</span><span>${escapeHtml(funeral.deceasedRelationship || "-")}</span></div>
      <div class="info-row" style="grid-column: span 2;"><span class="info-label">ප්‍රතිලාභ වර්ගය:</span><span>${escapeHtml(benefitLabel)}</span></div>
    </div>

    <div class="section-title">1. සමිතිය විසින් ලබා දෙන ප්‍රතිලාභ</div>
    <table>
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th style="text-align:left;">විස්තරය</th>
          <th style="text-align:right; width:220px;">ප්‍රමාණය / වටිනාකම</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align:center;">1</td>
          <td><strong>මුදල් ප්‍රතිලාභය</strong></td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(fmtCurrency(grossBenefitAmount))}</td>
        </tr>
        <tr>
          <td style="text-align:center;">2</td>
          <td><strong>පොල් ගෙඩි</strong></td>
          <td style="text-align:right;">${escapeHtml(coconutsSummary)}</td>
        </tr>
        <tr>
          <td style="text-align:center;">3</td>
          <td><strong>සහල්</strong></td>
          <td style="text-align:right;">${escapeHtml(riceKg)} kg</td>
        </tr>
        ${
          shortfallCoconutsQty > 0 || coconutShortfallAmount > 0
            ? `<tr>
                <td style="text-align:center;">4</td>
                <td>
                  <strong>හිඟ පොල් ගෙඩි සඳහා මුදල් ගෙවීම</strong>
                  <div style="font-size:11px; color:#475569; margin-top:2px;">ගෙඩි ${escapeHtml(shortfallCoconutsQty)} × ${escapeHtml(fmtCurrency(coconutMarketPrice))}</div>
                </td>
                <td style="text-align:right; font-weight:700; color:#166534;">${escapeHtml(fmtCurrency(coconutShortfallAmount))}</td>
              </tr>`
            : ""
        }
        ${
          coconutShortfallAmount > 0
            ? `<tr class="total-row">
                <td colspan="2" style="text-align:right;">මුළු මුදල් ප්‍රතිලාභය</td>
                <td style="text-align:right;">${escapeHtml(fmtCurrency(totalCashBenefit))}</td>
              </tr>`
            : ""
        }
      </tbody>
    </table>

    <div class="section-title">2. අඩු කිරීම් විස්තරය</div>
    <table>
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th style="text-align:left;">විස්තරය</th>
          <th style="text-align:right; width:150px;">මුදල</th>
        </tr>
      </thead>
      <tbody>
        ${deductionRowsHtml}
        <tr class="total-row">
          <td colspan="2" style="text-align:right;">මුළු අඩු කිරීම්</td>
          <td style="text-align:right;">${escapeHtml(fmtCurrency(totalDeductions))}</td>
        </tr>
      </tbody>
    </table>

    <div class="net-box">
      <span>${escapeHtml(netLabel)}</span>
      <span style="font-size:18px;">${escapeHtml(netDisplay)}</span>
    </div>

    <div class="recipient-box">
      <div><strong>මුදල් හා ද්‍රව්‍ය භාරගන්නාගේ නම:</strong> ${escapeHtml(paidToName || "-")}</div>
      <div style="display:flex; gap:32px; margin-top:4px; flex-wrap:wrap;">
        <div><strong>ජා.හැ. අංකය:</strong> ${escapeHtml(paidToNic || "-")}</div>
        <div><strong>ඥාතීත්වය:</strong> ${escapeHtml(paidToRelationship || "-")}</div>
      </div>
      ${remarks ? `<div style="margin-top:4px;"><strong>සටහන්:</strong> ${escapeHtml(remarks)}</div>` : ""}
    </div>

    <div class="signatures">
      <div><div class="sig-line">මුදල් භාරගත් අයගේ අත්සන</div></div>
      <div><div class="sig-line">භාණ්ඩාගාරික අත්සන</div></div>
      <div><div class="sig-line">සභාපති / ලේකම් අත්සන</div></div>
    </div>
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`)
    printWin.document.close()
  }

  const isNegative = Number(netPayableAmount) < 0

  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2,
          flexWrap: "wrap",
          gap: 1.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {isSaved ? (
            <Chip label="සුරකින ලද වවුචරය" color="success" size="small" />
          ) : (
            <Chip label="කෙටුම්පත (තවම සුරැක නැත)" color="warning" size="small" />
          )}
        </Box>
        <Button
          variant="contained"
          startIcon={<PrintIcon />}
          onClick={handlePrint}
          sx={{ borderRadius: 2, fontWeight: 600 }}
        >
          බිල්පත මුද්‍රණය කරන්න (A4)
        </Button>
      </Box>

      <Paper
        elevation={0}
        sx={{
          p: { xs: 2.5, sm: 4 },
          border: "2px solid #1e293b",
          borderRadius: 2,
          bgcolor: "#ffffff",
          maxWidth: 820,
          mx: "auto",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            textAlign: "center",
            borderBottom: "2px solid #1e293b",
            pb: 1.5,
            mb: 2,
          }}
        >
          <Typography
            variant="h6"
            sx={{ fontWeight: 700, color: "#0f172a", fontSize: { xs: "1.1rem", sm: "1.35rem" } }}
          >
            විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
          </Typography>
          <Typography
            variant="subtitle1"
            sx={{ fontWeight: 700, color: "#1e3a8a", mt: 0.3 }}
          >
            අවමංගල්‍ය ප්‍රතිලාභ ගෙවීමේ බිල්පත / වවුචරය
          </Typography>
        </Box>

        {/* Meta Bar */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 1,
            bgcolor: "#f8fafc",
            border: "1px solid #cbd5e1",
            borderRadius: 1,
            px: 2,
            py: 1,
            mb: 2,
          }}
        >
          <Typography variant="body2">
            <strong>බිල්පත් අංකය:</strong> {displayInvoiceNo}
          </Typography>
          <Typography variant="body2">
            <strong>ගෙවීම් දිනය:</strong> {fmtDate(settledDate)}
          </Typography>
        </Box>

        {/* Member & Deceased Grid */}
        <Grid2 container spacing={1.2} sx={{ mb: 2.5 }}>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>සාමාජික අංකය:</strong> #{member.member_id}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>ප්‍රදේශය:</strong> {member.area || "-"}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>සාමාජිකයාගේ නම:</strong> {member.name || "-"}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>අවමංගල්‍ය දිනය:</strong> {fmtDate(funeral.date)}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>මියගිය අයගේ නම:</strong> {funeral.deceasedName || "-"}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2">
              <strong>ඥාතීත්වය:</strong> {funeral.deceasedRelationship || "-"}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12 }}>
            <Typography variant="body2">
              <strong>ප්‍රතිලාභ වර්ගය:</strong> {benefitLabel}
            </Typography>
          </Grid2>
        </Grid2>

        {/* Table 1: Benefits */}
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            bgcolor: "#e2e8f0",
            px: 1.5,
            py: 0.7,
            border: "1px solid #94a3b8",
            borderBottom: "none",
          }}
        >
          1. සමිතිය විසින් ලබා දෙන ප්‍රතිලාභ
        </Typography>
        <TableContainer sx={{ mb: 2.5 }}>
          <Table size="small" sx={{ "& th, & td": { border: "1px solid #94a3b8" } }}>
            <TableHead>
              <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                <TableCell align="center" sx={{ width: 44, fontWeight: 700 }}>
                  #
                </TableCell>
                <TableCell sx={{ fontWeight: 700 }}>විස්තරය</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, width: { xs: 140, sm: 240 } }}>
                  ප්‍රමාණය / වටිනාකම
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell align="center">1</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>මුදල් ප්‍රතිලාභය</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  {fmtCurrency(grossBenefitAmount)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="center">2</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>පොල් ගෙඩි</TableCell>
                <TableCell align="right">{coconutsSummary}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell align="center">3</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>සහල්</TableCell>
                <TableCell align="right">{riceKg} kg</TableCell>
              </TableRow>
              {(shortfallCoconutsQty > 0 || coconutShortfallAmount > 0) && (
                <TableRow>
                  <TableCell align="center">4</TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      හිඟ පොල් ගෙඩි සඳහා මුදල් ගෙවීම
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ගෙඩි {shortfallCoconutsQty} × {fmtCurrency(coconutMarketPrice)}
                    </Typography>
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontWeight: 700, color: "#166534", whiteSpace: "nowrap" }}
                  >
                    {fmtCurrency(coconutShortfallAmount)}
                  </TableCell>
                </TableRow>
              )}
              {coconutShortfallAmount > 0 && (
                <TableRow sx={{ bgcolor: "#f8fafc" }}>
                  <TableCell colSpan={2} align="right" sx={{ fontWeight: 700 }}>
                    මුළු මුදල් ප්‍රතිලාභය
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                    {fmtCurrency(totalCashBenefit)}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Table 2: Deductions */}
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            bgcolor: "#e2e8f0",
            px: 1.5,
            py: 0.7,
            border: "1px solid #94a3b8",
            borderBottom: "none",
          }}
        >
          2. අඩු කිරීම් විස්තරය
        </Typography>
        <TableContainer sx={{ mb: 2 }}>
          <Table size="small" sx={{ "& th, & td": { border: "1px solid #94a3b8" } }}>
            <TableHead>
              <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                <TableCell align="center" sx={{ width: 44, fontWeight: 700 }}>
                  #
                </TableCell>
                <TableCell sx={{ fontWeight: 700 }}>විස්තරය</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, width: { xs: 110, sm: 160 } }}>
                  මුදල
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {deductionRows.length > 0 ? (
                deductionRows.map((row, idx) => (
                  <TableRow key={`${row.label}-${idx}`}>
                    <TableCell align="center">{idx + 1}</TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {row.label}
                      </Typography>
                      {row.detail && (
                        <Typography variant="caption" color="text.secondary">
                          {row.detail}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                      {fmtCurrency(row.amount)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 2, color: "text.secondary" }}>
                    අඩු කිරීම් නොමැත
                  </TableCell>
                </TableRow>
              )}
              <TableRow sx={{ bgcolor: "#f8fafc" }}>
                <TableCell colSpan={2} align="right" sx={{ fontWeight: 700 }}>
                  මුළු අඩු කිරීම්
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                  {fmtCurrency(totalDeductions)}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {/* Net Payable Box */}
        <Box
          sx={{
            border: `2px solid ${isNegative ? "#b91c1c" : "#166534"}`,
            bgcolor: isNegative ? "#fef2f2" : "#f0fdf4",
            color: isNegative ? "#991b1b" : "#14532d",
            borderRadius: 1,
            px: 2,
            py: 1.5,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            mb: 2,
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {isNegative
              ? "සමිතියට ගෙවිය යුතු ඉතිරි මුදල"
              : "ගෙවිය යුතු ශුද්ධ මුදල"}
          </Typography>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>
            {fmtCurrency(Math.abs(Number(netPayableAmount) || 0))}
          </Typography>
        </Box>

        {/* Recipient Box */}
        <Box
          sx={{
            bgcolor: "#f8fafc",
            border: "1px solid #cbd5e1",
            borderRadius: 1,
            p: 1.5,
            mb: 4,
          }}
        >
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            <strong>මුදල් හා ද්‍රව්‍ය භාරගන්නාගේ නම:</strong> {paidToName || "-"}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
            <Typography variant="body2">
              <strong>ජා.හැ. අංකය:</strong> {paidToNic || "-"}
            </Typography>
            <Typography variant="body2">
              <strong>ඥාතීත්වය:</strong> {paidToRelationship || "-"}
            </Typography>
          </Box>
          {remarks && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              <strong>සටහන්:</strong> {remarks}
            </Typography>
          )}
        </Box>

        <Divider sx={{ display: { xs: "block", sm: "none" }, mb: 2 }} />

        {/* Signatures */}
        <Grid2 container spacing={3} sx={{ pt: 3 }}>
          {[
            "මුදල් භාරගත් අයගේ අත්සන",
            "භාණ්ඩාගාරික අත්සන",
            "සභාපති / ලේකම් අත්සන",
          ].map((sig) => (
            <Grid2 size={{ xs: 12, sm: 4 }} key={sig} sx={{ textAlign: "center" }}>
              <Box
                sx={{
                  borderTop: "1px dashed #334155",
                  pt: 0.75,
                  fontSize: "0.85rem",
                  fontWeight: 600,
                }}
              >
                {sig}
              </Box>
            </Grid2>
          ))}
        </Grid2>
      </Paper>
    </Box>
  )
}
