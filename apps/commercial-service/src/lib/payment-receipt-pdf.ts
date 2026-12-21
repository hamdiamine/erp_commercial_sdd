import PDFDocument from "pdfkit";
import { amountToWordsTnd } from "@repo/domain";
import type { CustomerPaymentDto } from "../modules/payments/payments.service.js";
import { tndToMillimesBigInt } from "../modules/payments/payments.repository.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

const MODE_LABELS: Record<CustomerPaymentDto["mode_reglement"], string> = {
  ESPECES: "Espèces",
  VIREMENT: "Virement bancaire",
  CHEQUE: "Chèque",
  EFFET_TRAITE: "Effet / Traite"
};

export async function generatePaymentReceiptPdfBuffer(
  payment: CustomerPaymentDto,
  lang: "fr" | "ar" = "fr"
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Reçu de Règlement ${payment.numero_reglement}`,
        Author: "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;

    // 1. Header Banner
    doc.rect(40, 36, pageWidth, 72).fill("#0f172a");

    const title =
      lang === "ar"
        ? "RECU DE REGLEMENT / وصل خلاص"
        : "RECU DE REGLEMENT CLIENT";

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(15)
      .text(title, 52, 48, { width: 320 });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(`Statut : ${payment.statut}`, 52, 74, { width: 250 });

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(`N° ${payment.numero_reglement}`, 340, 48, { width: 200, align: "right" })
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(`Date : ${payment.date_reglement}`, 340, 72, { width: 200, align: "right" });

    // 2. Client & Payment Method Box
    const infoY = 122;
    const infoHeight = 92;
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
      .text("CLIENT", 52, infoY + 10)
      .font("Helvetica")
      .fontSize(9)
      .text(`${payment.client.raison_sociale} (${payment.client.code_client})`, 52, infoY + 25, {
        width: 240
      })
      .text(`MF : ${safeText(payment.client.matricule_fiscal)}`, 52, infoY + 42, { width: 240 });

    const rightX = 310;
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("MODE & PIECE DE REGLEMENT", rightX, infoY + 10)
      .font("Helvetica")
      .fontSize(9)
      .text(`Mode : ${MODE_LABELS[payment.mode_reglement]}`, rightX, infoY + 25, { width: 230 })
      .text(
        `Ref. piece : ${safeText(payment.reference_piece)}${payment.banque_emettrice ? ` | ${payment.banque_emettrice}` : ""}`,
        rightX,
        infoY + 40,
        { width: 230 }
      )
      .text(
        payment.compte
          ? `Compte : ${payment.compte.code} - ${payment.compte.libelle_fr}`
          : payment.date_echeance_piece
            ? `Echeance piece : ${payment.date_echeance_piece}`
            : "En portefeuille (remise banque ulterieure)",
        rightX,
        infoY + 55,
        { width: 230 }
      );

    // 3. Amounts Summary Table
    let cursorY = infoY + infoHeight + 18;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("RECAPITULATIF DES MONTANTS (TND)", 40, cursorY);

    cursorY += 16;
    const summaryRows: Array<[string, string]> = [
      ["Montant encaisse", `${payment.montant_encaisse_tnd} TND`]
    ];
    if (tndToMillimesBigInt(payment.montant_rs_tnd) > 0n) {
      const rsLabel = payment.withholding_tax
        ? `Retenue a la Source (${payment.withholding_tax.taux_rs_pct}% sur ${payment.withholding_tax.assiette_type}${payment.withholding_tax.numero_certificat_rs ? ` - Cert. ${payment.withholding_tax.numero_certificat_rs}` : ""})`
        : "Retenue a la Source (RS)";
      summaryRows.push([rsLabel, `${payment.montant_rs_tnd} TND`]);
    }
    summaryRows.push(["Total reglement (disponible au lettrage)", `${payment.montant_total_tnd} TND`]);
    summaryRows.push(["Total impute sur factures", `${payment.montant_lettre_tnd} TND`]);
    if (tndToMillimesBigInt(payment.solde_non_lettre_tnd) > 0n) {
      summaryRows.push(["Solde non lettre (Avance / Acompte)", `${payment.solde_non_lettre_tnd} TND`]);
    }

    for (const [idx, [label, val]] of summaryRows.entries()) {
      const isHighlight = idx === summaryRows.length - 1 || label.startsWith("Total reglement");
      doc
        .fillColor(isHighlight ? "#f1f5f9" : "#ffffff")
        .rect(40, cursorY, pageWidth, 22)
        .fill()
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .rect(40, cursorY, pageWidth, 22)
        .stroke();

      doc
        .fillColor("#0f172a")
        .font(isHighlight ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9)
        .text(label, 50, cursorY + 6, { width: 340 })
        .text(val, 400, cursorY + 6, { width: 140, align: "right" });

      cursorY += 22;
    }

    // 4. Allocations Table
    const activeAllocations = payment.allocations.filter((a) => a.statut === "ACTIF");
    cursorY += 18;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("DETAIL DES FACTURES LETTREES", 40, cursorY);
    cursorY += 16;

    if (activeAllocations.length === 0) {
      doc
        .fillColor("#475569")
        .font("Helvetica-Oblique")
        .fontSize(9)
        .text("Aucune facture lettree a ce jour (Avance / Acompte client).", 40, cursorY);
      cursorY += 22;
    } else {
      // Table header
      doc.fillColor("#0f172a").rect(40, cursorY, pageWidth, 22).fill();
      doc
        .fillColor("#ffffff")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("N° Facture", 50, cursorY + 6, { width: 130 })
        .text("Date", 185, cursorY + 6, { width: 75 })
        .text("Net TTC (TND)", 265, cursorY + 6, { width: 90, align: "right" })
        .text("Montant impute", 360, cursorY + 6, { width: 90, align: "right" })
        .text("Reliquat restant", 455, cursorY + 6, { width: 90, align: "right" });
      cursorY += 22;

      for (const alloc of activeAllocations) {
        doc
          .fillColor("#ffffff")
          .rect(40, cursorY, pageWidth, 20)
          .fill()
          .strokeColor("#e2e8f0")
          .lineWidth(0.5)
          .rect(40, cursorY, pageWidth, 20)
          .stroke();

        doc
          .fillColor("#0f172a")
          .font("Helvetica")
          .fontSize(8.5)
          .text(alloc.facture_reference, 50, cursorY + 5, { width: 130 })
          .text(alloc.facture_date, 185, cursorY + 5, { width: 75 })
          .text(alloc.facture_net_a_payer_ttc, 265, cursorY + 5, { width: 90, align: "right" })
          .font("Helvetica-Bold")
          .text(alloc.montant_impute_tnd, 360, cursorY + 5, { width: 90, align: "right" })
          .font("Helvetica")
          .text(alloc.facture_reliquat_tnd, 455, cursorY + 5, { width: 90, align: "right" });

        cursorY += 20;
      }
    }

    // 5. Amount in Words (@repo/fiscal-tn)
    cursorY += 18;
    const wordsFr =
      payment.montant_lettres_fr ??
      amountToWordsTnd(Number(tndToMillimesBigInt(payment.montant_encaisse_tnd)), "fr");
    doc
      .fillColor("#f8fafc")
      .rect(40, cursorY, pageWidth, 42)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(40, cursorY, pageWidth, 42)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("Arrete le present recu a la somme encaissee de :", 50, cursorY + 8)
      .font("Helvetica")
      .fontSize(9)
      .text(wordsFr, 50, cursorY + 22, { width: pageWidth - 20 });

    // Footer
    cursorY += 66;
    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(8)
      .text("Cachet et signature de la societe", 40, cursorY)
      .text(`Document genere par ERP Commercial - ${payment.numero_reglement}`, 300, cursorY, {
        width: pageWidth - 260,
        align: "right"
      });

    doc.end();
  });
}
