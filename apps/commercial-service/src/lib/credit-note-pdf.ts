import PDFDocument from "pdfkit";
import { amountToWordsTnd } from "@repo/domain";
import type { CreditNoteDto } from "../modules/credit-notes/credit-notes.service.js";
import { tndStringToMillimesBigInt } from "../modules/credit-notes/credit-notes.repository.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

export async function generateCreditNotePdfBuffer(
  creditNote: CreditNoteDto,
  _lang: "fr" | "ar" = "fr"
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Facture d'Avoir ${creditNote.reference_avoir}`,
        Author: creditNote.tenant_snapshot?.company_name ?? "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;
    const tenant = creditNote.tenant_snapshot;
    const client = creditNote.client_snapshot;

    // 1. Header Banner (Company + Legal Credit Note Reference)
    doc.rect(40, 36, pageWidth, 78).fill("#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(17)
      .text(safeText(tenant?.company_name, "SOCIETE EMETTRICE"), 52, 46, { width: 300 });

    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#cbd5e1")
      .text(
        `MF : ${safeText(tenant?.tax_id)}  |  RNE : ${safeText(tenant?.rne_number)}`,
        52,
        68,
        { width: 300 }
      )
      .text(
        `${safeText(tenant?.address)}${tenant?.bank_rib ? `  |  RIB : ${tenant.bank_rib}` : ""}`,
        52,
        82,
        { width: 300 }
      );

    const titleLabel =
      creditNote.statut === "VALIDEE"
        ? "FACTURE D'AVOIR"
        : "FACTURE D'AVOIR (PROVISOIRE)";

    const typeLabel = creditNote.type_avoir === "FULL" ? "AVOIR TOTAL" : "AVOIR PARTIEL";

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(12.5)
      .text(titleLabel, 355, 45, { width: 185, align: "right" })
      .fontSize(10.5)
      .text(`N° ${creditNote.reference_avoir}`, 355, 62, { width: 185, align: "right" })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#cbd5e1")
      .text(`Date : ${creditNote.date_avoir}  |  ${typeLabel}`, 340, 79, {
        width: 200,
        align: "right"
      })
      .text(`Nature : ${creditNote.nature_avoir}`, 340, 92, {
        width: 200,
        align: "right"
      });

    // 2. Client & Origin Invoices Metadata Box
    const infoY = 126;
    const infoHeight = creditNote.vat_suspension_applied ? 106 : 92;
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
      .fontSize(8.5)
      .text("CLIENT / DESTINATAIRE", 52, infoY + 8)
      .fontSize(10.5)
      .text(`${client.raison_sociale} (${client.code_client})`, 52, infoY + 21, { width: 270 })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(
        `MF : ${safeText(client.matricule_fiscal)}${client.registre_rne ? `  |  RNE : ${client.registre_rne}` : ""}`,
        52,
        infoY + 37,
        { width: 270 }
      )
      .text(`Adresse : ${safeText(client.adresse)}`, 52, infoY + 50, { width: 270 })
      .text(`Tel : ${safeText(client.telephone)}  |  Email : ${safeText(client.email_facturation)}`, 52, infoY + 63, {
        width: 270
      });

    // Right column: Origin Invoices & Reason
    const originInvoicesText =
      creditNote.factures.length > 0
        ? creditNote.factures
            .map((f) => `${f.reference_facture ?? f.facture_id} (${f.date_facture ?? "-"})`)
            .join(", ")
        : "-";

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("FACTURE(S) D'ORIGINE & MOTIF", 330, infoY + 8, { width: 215 })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`Facture(s) : ${originInvoicesText}`, 330, infoY + 22, { width: 215 })
      .text(`Motif : ${safeText(creditNote.motif.libelle_fr)} (${creditNote.motif.code})`, 330, infoY + 46, {
        width: 215
      });

    if (creditNote.commentaire_motif) {
      doc.text(`Obs. : ${creditNote.commentaire_motif}`, 330, infoY + 62, {
        width: 215,
        ellipsis: true
      });
    }

    if (creditNote.vat_suspension_applied) {
      doc
        .fillColor("#92400e")
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(
          `Suspension TVA appliquee — Attestation N° ${safeText(creditNote.vat_suspension_cert_snapshot)}${
            creditNote.vat_suspension_po_snapshot
              ? ` | BC vise : ${creditNote.vat_suspension_po_snapshot}`
              : ""
          }`,
          52,
          infoY + 84,
          { width: pageWidth - 24 }
        );
    }

    // 3. Lines Table
    let y = infoY + infoHeight + 16;

    const cols = {
      code: { x: 40, w: 62 },
      desc: { x: 102, w: 162 },
      qty: { x: 264, w: 46 },
      pu: { x: 310, w: 62 },
      rem: { x: 372, w: 42 },
      netHt: { x: 414, w: 64 },
      tva: { x: 478, w: 36 },
      ttc: { x: 514, w: 41 }
    };

    const drawTableHeader = (topY: number) => {
      doc.rect(40, topY, pageWidth, 20).fill("#1e293b");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.5);
      doc.text("Code", cols.code.x + 3, topY + 6, { width: cols.code.w - 4 });
      doc.text("Designation", cols.desc.x + 3, topY + 6, { width: cols.desc.w - 4 });
      doc.text("Qte", cols.qty.x, topY + 6, { width: cols.qty.w - 3, align: "right" });
      doc.text("PU HT", cols.pu.x, topY + 6, { width: cols.pu.w - 3, align: "right" });
      doc.text("Rem.", cols.rem.x, topY + 6, { width: cols.rem.w - 3, align: "right" });
      doc.text("Net HT", cols.netHt.x, topY + 6, { width: cols.netHt.w - 3, align: "right" });
      doc.text("TVA%", cols.tva.x, topY + 6, { width: cols.tva.w - 3, align: "right" });
      doc.text("TTC", cols.ttc.x, topY + 6, { width: cols.ttc.w - 2, align: "right" });
    };

    drawTableHeader(y);
    y += 22;

    doc.font("Helvetica").fontSize(7.5);

    creditNote.lignes.forEach((line, idx) => {
      if (y > 680) {
        doc.addPage();
        y = 40;
        drawTableHeader(y);
        y += 22;
      }

      const rowHeight = line.designation_complementaire ? 24 : 18;
      if (idx % 2 === 1) {
        doc.rect(40, y - 2, pageWidth, rowHeight).fill("#f8fafc");
      }

      doc.fillColor("#0f172a").font("Helvetica").fontSize(7.5);
      doc.text(safeText(line.code_article_snapshot), cols.code.x + 3, y + 2, {
        width: cols.code.w - 4,
        ellipsis: true
      });
      doc.text(safeText(line.designation_snapshot_fr), cols.desc.x + 3, y + 2, {
        width: cols.desc.w - 4,
        ellipsis: true
      });
      if (line.designation_complementaire) {
        doc
          .fillColor("#64748b")
          .fontSize(6.5)
          .text(line.designation_complementaire, cols.desc.x + 3, y + 12, {
            width: cols.desc.w - 4,
            ellipsis: true
          });
      }

      doc.fillColor("#0f172a").fontSize(7.5);
      doc.text(`${line.quantite} ${line.unite_code_snapshot}`, cols.qty.x, y + 2, {
        width: cols.qty.w - 3,
        align: "right"
      });
      doc.text(line.prix_unitaire_ht, cols.pu.x, y + 2, {
        width: cols.pu.w - 3,
        align: "right"
      });
      const remLabel =
        line.discount_type === "FIXED"
          ? `${line.remise_fixe_tnd}`
          : `${line.taux_remise_pct}%`;
      doc.text(remLabel, cols.rem.x, y + 2, { width: cols.rem.w - 3, align: "right" });
      doc.text(line.net_ht, cols.netHt.x, y + 2, {
        width: cols.netHt.w - 3,
        align: "right"
      });
      doc.text(`${line.taux_tva_effectif}%`, cols.tva.x, y + 2, {
        width: cols.tva.w - 3,
        align: "right"
      });
      doc.text(line.montant_ttc, cols.ttc.x, y + 2, {
        width: cols.ttc.w - 2,
        align: "right"
      });

      y += rowHeight;
    });

    // 4. Footer: Left = VAT Breakdown + Allocations | Right = Financial Summary
    y += 14;
    if (y > 620) {
      doc.addPage();
      y = 40;
    }

    const leftX = 40;
    const leftW = 280;
    const rightX = 335;
    const rightW = pageWidth - 295;

    // VAT Breakdown Table
    let leftY = y;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("VENTILATION TVA PAR TAUX", leftX, leftY);
    leftY += 13;

    doc.rect(leftX, leftY, leftW, 16).fill("#e2e8f0");
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.5);
    doc.text("Code", leftX + 4, leftY + 4, { width: 55 });
    doc.text("Taux", leftX + 60, leftY + 4, { width: 45, align: "right" });
    doc.text("Base HT+FODEC", leftX + 110, leftY + 4, { width: 80, align: "right" });
    doc.text("Montant TVA", leftX + 195, leftY + 4, { width: 80, align: "right" });
    leftY += 18;

    doc.font("Helvetica").fontSize(7.5);
    for (const v of creditNote.ventilation_tva) {
      const ratePct = (v.effective_vat_rate_bps / 100).toFixed(2);
      const baseTnd = (v.vat_base_millimes / 1000).toFixed(3);
      const vatTnd = (v.vat_millimes / 1000).toFixed(3);
      doc.fillColor("#334155");
      doc.text(v.vat_code, leftX + 4, leftY, { width: 55 });
      doc.text(`${ratePct}%`, leftX + 60, leftY, { width: 45, align: "right" });
      doc.text(baseTnd, leftX + 110, leftY, { width: 80, align: "right" });
      doc.text(vatTnd, leftX + 195, leftY, { width: 80, align: "right" });
      leftY += 13;
    }

    // Imputed Invoices Table
    leftY += 10;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("IMPUTATION SUR FACTURES", leftX, leftY);
    leftY += 13;

    doc.rect(leftX, leftY, leftW, 16).fill("#e2e8f0");
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.5);
    doc.text("Ref. Facture", leftX + 4, leftY + 4, { width: 110 });
    doc.text("Date", leftX + 115, leftY + 4, { width: 65 });
    doc.text("Montant impute", leftX + 185, leftY + 4, { width: 90, align: "right" });
    leftY += 18;

    doc.font("Helvetica").fontSize(7.5);
    for (const f of creditNote.factures) {
      doc.fillColor("#334155");
      doc.text(f.reference_facture ?? f.facture_id, leftX + 4, leftY, { width: 110 });
      doc.text(f.date_facture ?? "-", leftX + 115, leftY, { width: 65 });
      doc.text(`${f.montant_impute_tnd} TND`, leftX + 185, leftY, { width: 90, align: "right" });
      leftY += 13;
    }

    // Right Financial Summary Box
    const summaryRows: Array<{ label: string; value: string; bold?: boolean }> = [
      { label: "Total Brut HT", value: `${creditNote.montant_brut_ht} TND` },
      { label: "Total Remises", value: `- ${creditNote.total_remise} TND` },
      { label: "Total Net HT", value: `${creditNote.montant_ht} TND`, bold: true },
      { label: "FODEC", value: `${creditNote.montant_fodec} TND` },
      { label: "Total TVA", value: `${creditNote.montant_tva} TND` }
    ];

    if (creditNote.rembourser_timbre) {
      summaryRows.push({
        label: "Timbre Fiscal (rembourse)",
        value: `${creditNote.timbre_fiscal} TND`
      });
    } else {
      summaryRows.push({
        label: "Timbre Fiscal (non rembourse)",
        value: "0.000 TND"
      });
    }

    const boxHeight = summaryRows.length * 16 + 34;
    doc
      .fillColor("#f8fafc")
      .rect(rightX, y, rightW, boxHeight)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(rightX, y, rightW, boxHeight)
      .stroke();

    let ry = y + 8;
    for (const row of summaryRows) {
      doc
        .fillColor("#0f172a")
        .font(row.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8.5)
        .text(row.label, rightX + 8, ry, { width: rightW - 95 })
        .text(row.value, rightX + rightW - 88, ry, { width: 80, align: "right" });
      ry += 16;
    }

    doc.rect(rightX, ry + 2, rightW, 24).fill("#0f172a");
    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("NET A CREDITER TTC", rightX + 8, ry + 8, { width: rightW - 105 })
      .text(`${creditNote.montant_ttc} TND`, rightX + rightW - 98, ry + 8, {
        width: 90,
        align: "right"
      });

    // 5. Amount in words (FR)
    const bottomY = Math.max(leftY, y + boxHeight) + 18;
    const totalMillimes = Number(tndStringToMillimesBigInt(creditNote.montant_ttc));
    const wordsFr = creditNote.montant_lettres_fr ?? amountToWordsTnd(totalMillimes, "fr");

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("Arrete la presente facture d'avoir a la somme de :", 40, bottomY)
      .font("Helvetica-Oblique")
      .fontSize(9)
      .fillColor("#1e293b")
      .text(wordsFr, 40, bottomY + 13, { width: pageWidth });

    // Footer legal mention
    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Document comptable officiel — Facture d'Avoir (Sens comptable : -1) — Reference : ${creditNote.reference_avoir}`,
        40,
        doc.page.height - 45,
        { width: pageWidth, align: "center" }
      );

    doc.end();
  });
}
