import PDFDocument from "pdfkit";
import { amountToWordsTnd } from "@repo/domain";
import { tndToMillimesBigInt } from "../modules/payments/payments.repository.js";
import type { BankRemittanceDto } from "../modules/treasury-remittances/treasury-remittances.service.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

const TYPE_LABELS_FR: Record<BankRemittanceDto["type_bordereau"], string> = {
  CHEQUE: "Remise de Chèques à l'Encaissement",
  EFFET_ENCAISSEMENT: "Remise d'Effets / Traites à l'Encaissement",
  EFFET_ESCOMPTE: "Remise d'Effets / Traites à l'Escompte"
};

const TYPE_LABELS_AR: Record<BankRemittanceDto["type_bordereau"], string> = {
  CHEQUE: "Remise de Cheques / ايداع شيكات للتحصيل",
  EFFET_ENCAISSEMENT: "Remise d'Effets (Encaissement) / ايداع كمبيالات للتحصيل",
  EFFET_ESCOMPTE: "Remise d'Effets (Escompte) / ايداع كمبيالات للخصم"
};

export async function generateBankRemittancePdfBuffer(
  remittance: BankRemittanceDto,
  lang: "fr" | "ar" = "fr"
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Bordereau de Remise ${remittance.numero_bordereau}`,
        Author: "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;

    // 1. Header Banner
    doc.rect(40, 36, pageWidth, 74).fill("#0f172a");

    const title =
      lang === "ar"
        ? "BORDEREAU DE REMISE EN BANQUE / كشف إيداع بنكي"
        : "BORDEREAU DE REMISE EN BANQUE";

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(title, 52, 46, { width: 340 });

    const natureLabel =
      lang === "ar"
        ? TYPE_LABELS_AR[remittance.type_bordereau]
        : TYPE_LABELS_FR[remittance.type_bordereau];

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(natureLabel, 52, 70, { width: 340 });

    if (remittance.statut === "BROUILLON") {
      doc
        .fillColor("#fbbf24")
        .font("Helvetica-Bold")
        .fontSize(9)
        .text(lang === "ar" ? "BROUILLON / مسودة" : "BROUILLON (NON SOUMIS)", 52, 88, {
          width: 220
        });
    }

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(`N° ${remittance.numero_bordereau}`, 360, 46, { width: 185, align: "right" })
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(`Date remise : ${remittance.date_remise}`, 360, 68, { width: 185, align: "right" })
      .text(`Statut : ${remittance.statut}`, 360, 84, { width: 185, align: "right" });

    // 2. Bank & Depositor Information Box
    const infoY = 124;
    const infoHeight = 86;
    doc
      .fillColor("#f8fafc")
      .rect(40, infoY, pageWidth, infoHeight)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(40, infoY, pageWidth, infoHeight)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("BANQUE DESTINATAIRE", 52, infoY + 10)
      .font("Helvetica")
      .fontSize(9)
      .text(
        `Banque : ${safeText(remittance.compte_banque.banque_nom, remittance.compte_banque.libelle_fr)}`,
        52,
        infoY + 26,
        { width: 250 }
      )
      .text(`Agence : ${safeText(remittance.compte_banque.agence)}`, 52, infoY + 42, {
        width: 250
      })
      .font("Helvetica-Bold")
      .text(`RIB : ${safeText(remittance.compte_banque.rib_iban)}`, 52, infoY + 58, {
        width: 250
      });

    const rightX = 315;
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("RECAPITULATIF REMISE", rightX, infoY + 10)
      .font("Helvetica")
      .fontSize(9)
      .text(
        `Compte : ${remittance.compte_banque.code} - ${remittance.compte_banque.libelle_fr}`,
        rightX,
        infoY + 26,
        { width: 230 }
      )
      .text(`Nombre de pieces : ${remittance.nb_pieces}`, rightX, infoY + 42, { width: 230 })
      .font("Helvetica-Bold")
      .text(`Montant total : ${remittance.montant_total_tnd} TND`, rightX, infoY + 58, {
        width: 230
      });

    // 3. Pieces Table
    let cursorY = infoY + infoHeight + 20;
    const colX = {
      num: 44,
      piece: 68,
      bank: 165,
      client: 260,
      due: 395,
      amount: 465
    };

    doc.rect(40, cursorY, pageWidth, 22).fill("#e2e8f0");
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("#", colX.num, cursorY + 6, { width: 20 })
      .text("N° Piece", colX.piece, cursorY + 6, { width: 92 })
      .text("Banque tiree", colX.bank, cursorY + 6, { width: 90 })
      .text("Tireur / Client", colX.client, cursorY + 6, { width: 130 })
      .text("Echeance", colX.due, cursorY + 6, { width: 65 })
      .text("Montant TND", colX.amount, cursorY + 6, { width: 85, align: "right" });

    cursorY += 24;

    remittance.lignes.forEach((line, index) => {
      if (cursorY > 680) {
        doc.addPage();
        cursorY = 48;
      }

      if (index % 2 === 1) {
        doc.rect(40, cursorY - 2, pageWidth, 22).fill("#f8fafc");
      }

      const clientLabel = safeText(line.reglement.tireur, line.reglement.client.raison_sociale);
      const pieceRef = `${safeText(line.reglement.reference_piece)}${line.est_representation ? " (Rep.)" : ""}`;

      doc
        .fillColor("#0f172a")
        .font("Helvetica")
        .fontSize(8.5)
        .text(String(index + 1), colX.num, cursorY + 3, { width: 20 })
        .text(pieceRef, colX.piece, cursorY + 3, { width: 92 })
        .text(safeText(line.reglement.banque_emettrice), colX.bank, cursorY + 3, { width: 90 })
        .text(clientLabel, colX.client, cursorY + 3, { width: 130 })
        .text(safeText(line.reglement.date_echeance_piece), colX.due, cursorY + 3, { width: 65 })
        .font("Helvetica-Bold")
        .text(line.montant_tnd, colX.amount, cursorY + 3, { width: 85, align: "right" });

      cursorY += 22;
    });

    // Total row
    doc
      .strokeColor("#0f172a")
      .lineWidth(1)
      .moveTo(40, cursorY + 2)
      .lineTo(40 + pageWidth, cursorY + 2)
      .stroke();

    cursorY += 10;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`TOTAL (${remittance.nb_pieces} piece(s))`, colX.client, cursorY, { width: 190 })
      .text(`${remittance.montant_total_tnd} TND`, colX.amount - 15, cursorY, {
        width: 100,
        align: "right"
      });

    // 4. Amount in words (@repo/fiscal-tn)
    cursorY += 28;
    const totalMillimes = Number(tndToMillimesBigInt(remittance.montant_total_tnd));
    const wordsFr =
      remittance.montant_lettres_fr || amountToWordsTnd(totalMillimes, "fr");
    const wordsAr =
      remittance.montant_lettres_ar || amountToWordsTnd(totalMillimes, "ar");

    doc
      .fillColor("#f8fafc")
      .rect(40, cursorY, pageWidth, 44)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(40, cursorY, pageWidth, 44)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("Arrete le present bordereau a la somme de :", 50, cursorY + 8)
      .font("Helvetica")
      .fontSize(9)
      .text(lang === "ar" ? `${wordsFr} (${wordsAr})` : wordsFr, 50, cursorY + 22, {
        width: pageWidth - 20
      });

    // 5. Bank Visa & Depositor Signature Boxes
    cursorY += 62;
    if (cursorY > 680) {
      doc.addPage();
      cursorY = 60;
    }

    const boxWidth = (pageWidth - 16) / 2;
    const boxHeight = 84;

    doc
      .strokeColor("#94a3b8")
      .lineWidth(0.75)
      .rect(40, cursorY, boxWidth, boxHeight)
      .stroke()
      .rect(40 + boxWidth + 16, cursorY, boxWidth, boxHeight)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("Signature du Remettant", 52, cursorY + 10, { width: boxWidth - 24 })
      .text("Cachet & Visa de la Banque", 52 + boxWidth + 16, cursorY + 10, {
        width: boxWidth - 24
      });

    doc.end();
  });
}
