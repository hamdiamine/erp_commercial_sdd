import PDFDocument from "pdfkit";
import { amountToWordsTnd } from "@repo/domain";
import { decimalToMillimes, type StatementLine, type StatementMovementType } from "./customer-receivables.js";

export interface StatementPdfTenantInfo {
  companyName: string;
  taxId: string | null;
  rneNumber: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
}

export interface StatementPdfClientInfo {
  code: string;
  raisonSociale: string;
  matriculeFiscal: string;
  adresse: string;
  telephone: string | null;
  emailFacturation: string | null;
}

export interface StatementPdfInput {
  tenant: StatementPdfTenantInfo;
  client: StatementPdfClientInfo;
  dateFrom: string | null;
  dateTo: string | null;
  generatedAtIso: string;
  soldeInitialTnd: string;
  totalDebitTnd: string;
  totalCreditTnd: string;
  soldeFinalTnd: string;
  avancesNonLettreesTnd: string;
  lignes: readonly StatementLine[];
  portfolioInProgress: {
    nbPieces: number;
    montantTnd: string;
  };
  rsPending: {
    nbCertificats: number;
    montantTnd: string;
  };
}

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

function formatTndDisplay(tnd: string): string {
  const millimes = decimalToMillimes(tnd);
  const negative = millimes < 0n;
  const abs = negative ? -millimes : millimes;
  const intPart = (abs / 1000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const fracPart = (abs % 1000n).toString().padStart(3, "0");
  return `${negative ? "-" : ""}${intPart},${fracPart}`;
}

const MOVEMENT_LABELS_FR: Record<StatementMovementType, string> = {
  FACTURE: "Facture",
  AVOIR: "Avoir",
  REGLEMENT: "Reglement",
  REGULARISATION_IMPAYE: "Regularisation",
  REJET_IMPAYE: "Rejet impaye",
  ENCAISSEMENT_REPRESENTATION: "Encaissement repr."
};

const MOVEMENT_LABELS_AR: Record<StatementMovementType, string> = {
  FACTURE: "Facture / فاتورة",
  AVOIR: "Avoir / إشعار دائن",
  REGLEMENT: "Reglement / خلاص",
  REGULARISATION_IMPAYE: "Regularisation / تسوية",
  REJET_IMPAYE: "Impaye / مرفوض",
  ENCAISSEMENT_REPRESENTATION: "Repr. / تحصيل"
};

export async function generateClientStatementPdfBuffer(
  input: StatementPdfInput,
  lang: "fr" | "ar" = "fr"
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      bufferPages: true,
      info: {
        Title: `Releve de Compte ${input.client.code}`,
        Author: safeText(input.tenant.companyName, "ERP Commercial Multi-Tenant")
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80; // 515.28 pt on A4
    const leftX = 40;
    const footerSafeBottomY = doc.page.height - 62;

    // 1. Header Banner (Company + Document Title)
    doc.rect(leftX, 36, pageWidth, 74).fill("#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(15)
      .text(safeText(input.tenant.companyName, "SOCIETE EMETTRICE"), leftX + 12, 46, {
        width: 280
      });

    const companyLine1 = [
      input.tenant.taxId ? `MF : ${input.tenant.taxId}` : null,
      input.tenant.rneNumber ? `RNE : ${input.tenant.rneNumber}` : null
    ]
      .filter(Boolean)
      .join("  |  ");

    const companyLine2 = [input.tenant.address, input.tenant.phone, input.tenant.email]
      .filter((v): v is string => Boolean(v && v.trim().length > 0))
      .join("  |  ");

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#cbd5e1")
      .text(companyLine1 || "-", leftX + 12, 68, { width: 280 })
      .text(companyLine2 || "-", leftX + 12, 82, { width: 280 });

    const docTitle =
      lang === "ar"
        ? "RELEVE DE COMPTE CLIENT / كشف حساب الحريف"
        : "RELEVE DE COMPTE CLIENT";
    const periodLabel = input.dateFrom
      ? `Periode : Du ${input.dateFrom} au ${input.dateTo ?? input.generatedAtIso}`
      : `Periode : Depuis l'origine au ${input.dateTo ?? input.generatedAtIso}`;

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(lang === "ar" ? 10 : 12)
      .text(docTitle, leftX + 295, 46, { width: pageWidth - 307, align: "right" })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#cbd5e1")
      .text(periodLabel, leftX + 295, 68, { width: pageWidth - 307, align: "right" })
      .text(`Date d'edition : ${input.generatedAtIso}`, leftX + 295, 82, {
        width: pageWidth - 307,
        align: "right"
      });

    // 2. Client Box
    const clientBoxY = 122;
    const clientBoxH = 68;
    doc
      .fillColor("#f8fafc")
      .rect(leftX, clientBoxY, pageWidth, clientBoxH)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(leftX, clientBoxY, pageWidth, clientBoxH)
      .stroke();

    doc
      .fillColor("#64748b")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(lang === "ar" ? "CLIENT / الحريف" : "CLIENT", leftX + 12, clientBoxY + 9);

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(
        `${input.client.code} — ${safeText(input.client.raisonSociale)}`,
        leftX + 12,
        clientBoxY + 22,
        { width: 320 }
      )
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`MF : ${safeText(input.client.matriculeFiscal)}`, leftX + 12, clientBoxY + 38, {
        width: 240
      })
      .text(`Adresse : ${safeText(input.client.adresse)}`, leftX + 12, clientBoxY + 51, {
        width: pageWidth - 24
      });

    if (input.client.telephone || input.client.emailFacturation) {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#475569")
        .text(
          [input.client.telephone, input.client.emailFacturation].filter(Boolean).join("  |  "),
          leftX + 260,
          clientBoxY + 38,
          { width: pageWidth - 272, align: "right" }
        );
    }

    // 3. Statement Table
    const colDate = { x: leftX, w: 58 };
    const colType = { x: leftX + 58, w: 68 };
    const colRef = { x: leftX + 126, w: 80 };
    const colLabel = { x: leftX + 206, w: 129 };
    const colDebit = { x: leftX + 335, w: 60 };
    const colCredit = { x: leftX + 395, w: 60 };
    const colBalance = { x: leftX + 455, w: pageWidth - 455 };

    const drawTableHeader = (y: number): number => {
      doc.rect(leftX, y, pageWidth, 20).fill("#1e293b");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.5);
      doc.text("Date", colDate.x + 4, y + 6, { width: colDate.w - 6 });
      doc.text("Type", colType.x + 3, y + 6, { width: colType.w - 6 });
      doc.text("Reference", colRef.x + 3, y + 6, { width: colRef.w - 6 });
      doc.text("Libelle", colLabel.x + 3, y + 6, { width: colLabel.w - 6 });
      doc.text("Debit (TND)", colDebit.x, y + 6, { width: colDebit.w - 4, align: "right" });
      doc.text("Credit (TND)", colCredit.x, y + 6, { width: colCredit.w - 4, align: "right" });
      doc.text("Solde (TND)", colBalance.x, y + 6, { width: colBalance.w - 4, align: "right" });
      return y + 20;
    };

    let currentY = drawTableHeader(clientBoxY + clientBoxH + 14);

    const ensureSpace = (neededHeight: number, repeatHeader = true) => {
      if (currentY + neededHeight > footerSafeBottomY) {
        doc.addPage();
        currentY = 44;
        if (repeatHeader) {
          currentY = drawTableHeader(currentY);
        }
      }
    };

    // Opening Balance Row when dateFrom is set
    if (input.dateFrom) {
      ensureSpace(19);
      doc.rect(leftX, currentY, pageWidth, 19).fill("#f1f5f9");
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text(input.dateFrom, colDate.x + 4, currentY + 6, { width: colDate.w - 6 })
        .text("REPORT", colType.x + 3, currentY + 6, { width: colType.w - 6 })
        .text("-", colRef.x + 3, currentY + 6, { width: colRef.w - 6 })
        .text(
          lang === "ar" ? "Solde initial / الرصيد الافتتاحي" : "Solde initial (report a nouveau)",
          colLabel.x + 3,
          currentY + 6,
          { width: colLabel.w - 6 }
        )
        .text("-", colDebit.x, currentY + 6, { width: colDebit.w - 4, align: "right" })
        .text("-", colCredit.x, currentY + 6, { width: colCredit.w - 4, align: "right" })
        .text(formatTndDisplay(input.soldeInitialTnd), colBalance.x, currentY + 6, {
          width: colBalance.w - 4,
          align: "right"
        });
      doc
        .strokeColor("#cbd5e1")
        .lineWidth(0.5)
        .moveTo(leftX, currentY + 19)
        .lineTo(leftX + pageWidth, currentY + 19)
        .stroke();
      currentY += 19;
    }

    // Chronological movement rows
    const labelsMap = lang === "ar" ? MOVEMENT_LABELS_AR : MOVEMENT_LABELS_FR;

    if (input.lignes.length === 0) {
      ensureSpace(24);
      doc
        .fillColor("#64748b")
        .font("Helvetica-Oblique")
        .fontSize(8.5)
        .text("Aucun mouvement enregistre sur cette periode.", leftX + 8, currentY + 8, {
          width: pageWidth - 16,
          align: "center"
        });
      currentY += 26;
    } else {
      input.lignes.forEach((line, index) => {
        const descriptionText = line.note ? `${line.libelle} (${line.note})` : line.libelle;
        const labelHeight = doc
          .font("Helvetica")
          .fontSize(7.5)
          .heightOfString(descriptionText, { width: colLabel.w - 6 });
        const rowH = Math.max(18, Math.ceil(labelHeight) + 8);

        ensureSpace(rowH);

        if (index % 2 === 1) {
          doc.rect(leftX, currentY, pageWidth, rowH).fill("#f8fafc");
        }

        const debitMillimes = decimalToMillimes(line.debitTnd);
        const creditMillimes = decimalToMillimes(line.creditTnd);

        doc
          .fillColor("#0f172a")
          .font("Helvetica")
          .fontSize(7.5)
          .text(line.date, colDate.x + 4, currentY + 5, { width: colDate.w - 6 })
          .text(labelsMap[line.typeMouvement] ?? line.typeMouvement, colType.x + 3, currentY + 5, {
            width: colType.w - 6
          })
          .font("Helvetica-Bold")
          .text(line.numero, colRef.x + 3, currentY + 5, { width: colRef.w - 6 })
          .font("Helvetica")
          .fillColor("#334155")
          .text(descriptionText, colLabel.x + 3, currentY + 5, { width: colLabel.w - 6 })
          .fillColor(debitMillimes > 0n ? "#0f172a" : "#94a3b8")
          .text(
            debitMillimes > 0n ? formatTndDisplay(line.debitTnd) : "-",
            colDebit.x,
            currentY + 5,
            { width: colDebit.w - 4, align: "right" }
          )
          .fillColor(creditMillimes > 0n ? "#0f172a" : "#94a3b8")
          .text(
            creditMillimes > 0n ? formatTndDisplay(line.creditTnd) : "-",
            colCredit.x,
            currentY + 5,
            { width: colCredit.w - 4, align: "right" }
          )
          .font("Helvetica-Bold")
          .fillColor("#0f172a")
          .text(formatTndDisplay(line.soldeProgressifTnd), colBalance.x, currentY + 5, {
            width: colBalance.w - 4,
            align: "right"
          });

        doc
          .strokeColor("#e2e8f0")
          .lineWidth(0.5)
          .moveTo(leftX, currentY + rowH)
          .lineTo(leftX + pageWidth, currentY + rowH)
          .stroke();

        currentY += rowH;
      });
    }

    // 4. Summary Totals Block + Amount in Words
    const soldeFinalMillimes = decimalToMillimes(input.soldeFinalTnd);
    const absSoldeMillimes = soldeFinalMillimes < 0n ? -soldeFinalMillimes : soldeFinalMillimes;
    const wordsRaw = amountToWordsTnd(absSoldeMillimes, lang);
    const wordsLine =
      soldeFinalMillimes < 0n
        ? lang === "ar"
          ? `رصيد لصالح الحريف : ${wordsRaw}`
          : `Solde crediteur en faveur du client : ${wordsRaw}`
        : wordsRaw;

    const summaryHeight = 82;
    ensureSpace(summaryHeight + 12, false);
    currentY += 10;

    doc
      .fillColor("#f1f5f9")
      .rect(leftX, currentY, pageWidth, 22)
      .fill()
      .strokeColor("#94a3b8")
      .lineWidth(0.75)
      .rect(leftX, currentY, pageWidth, 22)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(
        lang === "ar"
          ? "TOTAUX PERIODE & SOLDE FINAL / المجاميع والرصيد النهائي"
          : "TOTAUX PERIODE & SOLDE FINAL NET A PAYER",
        leftX + 8,
        currentY + 7,
        { width: 320 }
      )
      .text(formatTndDisplay(input.totalDebitTnd), colDebit.x, currentY + 7, {
        width: colDebit.w - 4,
        align: "right"
      })
      .text(formatTndDisplay(input.totalCreditTnd), colCredit.x, currentY + 7, {
        width: colCredit.w - 4,
        align: "right"
      })
      .text(`${formatTndDisplay(input.soldeFinalTnd)} TND`, colBalance.x - 10, currentY + 7, {
        width: colBalance.w + 6,
        align: "right"
      });

    currentY += 30;

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(
        lang === "ar"
          ? "Arrete le present releve a la somme de :"
          : "Arrete le present releve de compte a la somme de :",
        leftX,
        currentY
      )
      .font("Helvetica-Oblique")
      .fontSize(8.5)
      .fillColor("#1e293b")
      .text(wordsLine, leftX, currentY + 13, { width: pageWidth });

    currentY += 34;

    // 5. Informative Box: Pointage & Trésorerie (only if portfolio > 0 or RS pending > 0 or advances > 0)
    const portfolioMillimes = decimalToMillimes(input.portfolioInProgress.montantTnd);
    const rsPendingMillimes = decimalToMillimes(input.rsPending.montantTnd);
    const advancesMillimes = decimalToMillimes(input.avancesNonLettreesTnd);
    const hasTreasuryNote =
      portfolioMillimes > 0n || rsPendingMillimes > 0n || advancesMillimes > 0n;

    if (hasTreasuryNote) {
      const noteLines: string[] = [];
      if (portfolioMillimes > 0n) {
        noteLines.push(
          `Portefeuille cheques/traites en cours (non encore encaisses) : ${input.portfolioInProgress.nbPieces} piece(s) pour un total de ${formatTndDisplay(input.portfolioInProgress.montantTnd)} TND (non additionne au solde exigible ci-dessus).`
        );
      }
      if (rsPendingMillimes > 0n) {
        noteLines.push(
          `Certificats de Retenue a la Source (RS) en attente de reception : ${input.rsPending.nbCertificats} certificat(s) pour un total de ${formatTndDisplay(input.rsPending.montantTnd)} TND.`
        );
      }
      if (advancesMillimes > 0n) {
        noteLines.push(
          `Avances / acomptes non lettres : ${formatTndDisplay(input.avancesNonLettreesTnd)} TND.`
        );
      }

      const boxHeight = 24 + noteLines.length * 16;
      ensureSpace(boxHeight + 8, false);
      currentY += 6;

      doc
        .fillColor("#fffbeb")
        .rect(leftX, currentY, pageWidth, boxHeight)
        .fill()
        .strokeColor("#f59e0b")
        .lineWidth(0.75)
        .rect(leftX, currentY, pageWidth, boxHeight)
        .stroke();

      doc
        .fillColor("#92400e")
        .font("Helvetica-Bold")
        .fontSize(8)
        .text("POINTAGE & TRESORERIE (A TITRE INFORMATIF)", leftX + 10, currentY + 8);

      doc.font("Helvetica").fontSize(7.8).fillColor("#78350f");
      let lineY = currentY + 22;
      for (const note of noteLines) {
        doc.text(`• ${note}`, leftX + 10, lineY, { width: pageWidth - 20 });
        lineY += 16;
      }
    }

    // 6. Stamp Footer + Page X / Y on every buffered page
    const range = doc.bufferedPageRange();
    const totalPages = range.count;
    for (let i = range.start; i < range.start + totalPages; i += 1) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 42;
      doc
        .strokeColor("#cbd5e1")
        .lineWidth(0.5)
        .moveTo(leftX, footerY - 6)
        .lineTo(leftX + pageWidth, footerY - 6)
        .stroke();

      doc
        .fillColor("#64748b")
        .font("Helvetica-Oblique")
        .fontSize(7.5)
        .text(
          lang === "ar"
            ? "Sauf erreur ou omission (S.E.O.) — ما عدا السهو أو الخطأ"
            : "Sauf erreur ou omission (S.E.O.)",
          leftX,
          footerY,
          { width: 320 }
        )
        .font("Helvetica")
        .text(`Page ${i + 1} / ${totalPages}`, leftX + 340, footerY, {
          width: pageWidth - 340,
          align: "right"
        });
    }

    doc.end();
  });
}
