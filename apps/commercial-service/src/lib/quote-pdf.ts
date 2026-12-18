import PDFDocument from "pdfkit";
import type { QuoteDto } from "../modules/quotes/quotes.service.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

export async function generateQuotePdfBuffer(quote: QuoteDto): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Devis ${quote.numero_devis} v${String(quote.version_num)}`,
        Author: "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;

    // Header Banner
    doc
      .rect(40, 40, pageWidth, 64)
      .fill("#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(18)
      .text("DEVIS COMMERCIAL", 54, 52);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#cbd5e1")
      .text(`N° ${quote.numero_devis}  |  Version v${String(quote.version_num)}  |  Statut : ${quote.statut}`, 54, 78);

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Date : ${quote.date_devis}`, 380, 52, { width: 160, align: "right" })
      .font("Helvetica")
      .text(`Validité : ${quote.date_expiration}`, 380, 66, { width: 160, align: "right" })
      .text(`Livraison : ${quote.date_livraison_prevue}`, 380, 80, { width: 160, align: "right" });

    // Client & Terms block
    const clientBoxY = 118;
    doc
      .fillColor("#f8fafc")
      .rect(40, clientBoxY, pageWidth, 86)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(40, clientBoxY, pageWidth, 86)
      .stroke();

    const clientName = quote.client?.raison_sociale ?? quote.client_snapshot?.raison_sociale ?? "-";
    const clientCode = quote.client?.code_client ?? quote.client_snapshot?.code_client ?? "-";
    const clientMf = quote.client?.matricule_fiscal ?? quote.client_snapshot?.matricule_fiscal ?? "-";
    const clientAddress = quote.client?.adresse ?? quote.client_snapshot?.adresse ?? "-";
    const clientPhone = quote.client?.telephone ?? quote.client_snapshot?.telephone ?? "-";
    const paymentLabel = quote.modalite_paiement?.libelle_fr ?? "-";

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("CLIENT", 52, clientBoxY + 10)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(`${clientName} (${clientCode})`, 52, clientBoxY + 24, { width: 290 })
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#334155")
      .text(`Matricule Fiscal : ${clientMf}`, 52, clientBoxY + 42)
      .text(`Adresse : ${safeText(clientAddress)}`, 52, clientBoxY + 55, { width: 290 })
      .text(`Tél : ${safeText(clientPhone)}`, 52, clientBoxY + 68);

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("CONDITIONS COMMERCIALES", 355, clientBoxY + 10)
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#334155")
      .text(`Modalité : ${paymentLabel}`, 355, clientBoxY + 26, { width: 190 })
      .text(`Durée validité : ${String(quote.duree_validite_jours)} jours`, 355, clientBoxY + 42)
      .text(`Devise : TND (Dinars Tunisiens)`, 355, clientBoxY + 56);

    if (quote.vat_suspension_status === "VALID" && quote.client?.vat_suspension_cert_number) {
      doc
        .fillColor("#0369a1")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(
          `Suspension TVA : Attestation ${quote.client.vat_suspension_cert_number}`,
          355,
          clientBoxY + 70,
          { width: 190 }
        );
    }

    // Lines Table
    let cursorY = clientBoxY + 102;
    const cols = {
      code: 40,
      designation: 105,
      qty: 280,
      unit: 325,
      pu: 360,
      remise: 425,
      tva: 468,
      netHt: 500
    };

    const drawTableHeader = (y: number) => {
      doc.rect(40, y, pageWidth, 22).fill("#e2e8f0");
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.5);
      doc.text("Code", cols.code + 4, y + 7, { width: 60 });
      doc.text("Désignation", cols.designation, y + 7, { width: 170 });
      doc.text("Qté", cols.qty, y + 7, { width: 42, align: "right" });
      doc.text("Unité", cols.unit + 4, y + 7, { width: 32 });
      doc.text("PU HT", cols.pu, y + 7, { width: 60, align: "right" });
      doc.text("Rem.%", cols.remise, y + 7, { width: 38, align: "right" });
      doc.text("TVA%", cols.tva, y + 7, { width: 30, align: "right" });
      doc.text("Net HT", cols.netHt, y + 7, { width: 52, align: "right" });
    };

    drawTableHeader(cursorY);
    cursorY += 24;

    doc.font("Helvetica").fontSize(8.5).fillColor("#0f172a");
    for (const line of quote.lignes) {
      if (cursorY > 680) {
        doc.addPage();
        cursorY = 40;
        drawTableHeader(cursorY);
        cursorY += 24;
      }

      const fullDesignation = line.designation_complementaire
        ? `${line.designation_snapshot_fr} — ${line.designation_complementaire}`
        : line.designation_snapshot_fr;

      const rowHeight = Math.max(20, doc.heightOfString(fullDesignation, { width: 170 }) + 8);

      doc.fillColor("#0f172a").font("Helvetica").fontSize(8.5);
      doc.text(line.code_article_snapshot, cols.code + 4, cursorY + 4, { width: 60 });
      doc.text(fullDesignation, cols.designation, cursorY + 4, { width: 170 });
      doc.text(line.quantite, cols.qty, cursorY + 4, { width: 42, align: "right" });
      doc.text(line.unite_code_snapshot, cols.unit + 4, cursorY + 4, { width: 32 });
      doc.text(line.prix_unitaire_ht, cols.pu, cursorY + 4, { width: 60, align: "right" });
      doc.text(`${line.taux_remise_pct}%`, cols.remise, cursorY + 4, { width: 38, align: "right" });
      doc.text(`${line.taux_tva_effectif}%`, cols.tva, cursorY + 4, { width: 30, align: "right" });
      doc.text(line.net_ht, cols.netHt, cursorY + 4, { width: 52, align: "right" });

      cursorY += rowHeight;
      doc
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .moveTo(40, cursorY)
        .lineTo(40 + pageWidth, cursorY)
        .stroke();
    }

    // Bottom section: VAT Breakdown (left) + Totals (right)
    if (cursorY > 610) {
      doc.addPage();
      cursorY = 40;
    }
    cursorY += 16;

    // Left: VAT Breakdown
    const vatBoxY = cursorY;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("VENTILATION TVA", 40, vatBoxY);

    let vatY = vatBoxY + 16;
    doc.rect(40, vatY, 245, 18).fill("#f1f5f9");
    doc.fillColor("#334155").font("Helvetica-Bold").fontSize(8);
    doc.text("Code", 44, vatY + 5, { width: 55 });
    doc.text("Base TVA", 100, vatY + 5, { width: 65, align: "right" });
    doc.text("Taux", 168, vatY + 5, { width: 40, align: "right" });
    doc.text("Montant TVA", 210, vatY + 5, { width: 70, align: "right" });
    vatY += 20;

    doc.font("Helvetica").fontSize(8).fillColor("#0f172a");
    for (const item of quote.vat_breakdown) {
      const ratePct = (item.effective_vat_rate_bps / 100).toFixed(2);
      doc.text(item.vat_code, 44, vatY + 2, { width: 55 });
      doc.text(item.vat_base_tnd, 100, vatY + 2, { width: 65, align: "right" });
      doc.text(`${ratePct}%`, 168, vatY + 2, { width: 40, align: "right" });
      doc.text(item.vat_tnd, 210, vatY + 2, { width: 70, align: "right" });
      vatY += 15;
    }

    if (quote.notes && quote.notes.trim().length > 0) {
      vatY += 12;
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("Notes / Conditions :", 40, vatY);
      doc
        .fillColor("#334155")
        .font("Helvetica")
        .fontSize(8)
        .text(quote.notes.trim(), 40, vatY + 13, { width: 250 });
    }

    // Right: Totals Card
    const totalsX = 320;
    const totalsW = pageWidth - 280;
    let totY = vatBoxY;

    const totalRows: Array<{ label: string; value: string; bold?: boolean; highlight?: boolean }> = [
      { label: "Total Brut HT", value: `${quote.total_brut_ht} TND` },
      { label: "Total Remises", value: `-${quote.total_remise} TND` },
      { label: "Total Net HT", value: `${quote.total_net_ht} TND`, bold: true },
      { label: "FODEC", value: `${quote.total_fodec} TND` },
      { label: "Total TVA", value: `${quote.total_tva} TND` },
      ...(quote.total_tva_suspendue !== "0.000"
        ? [{ label: "TVA Suspendue (trace)", value: `${quote.total_tva_suspendue} TND` }]
        : []),
      { label: "Timbre Fiscal", value: "0.000 TND" },
      { label: "NET À PAYER TTC", value: `${quote.total_ttc} TND`, bold: true, highlight: true }
    ];

    for (const row of totalRows) {
      if (row.highlight) {
        doc.rect(totalsX, totY - 2, totalsW, 24).fill("#0f172a");
        doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(10);
        doc.text(row.label, totalsX + 8, totY + 4, { width: 120 });
        doc.text(row.value, totalsX + 128, totY + 4, { width: totalsW - 136, align: "right" });
        totY += 28;
      } else {
        doc
          .fillColor("#334155")
          .font(row.bold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(8.5);
        doc.text(row.label, totalsX + 8, totY + 2, { width: 120 });
        doc.text(row.value, totalsX + 128, totY + 2, { width: totalsW - 136, align: "right" });
        totY += 16;
      }
    }

    // Footer
    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Document généré par ERP Commercial — Devis ${quote.numero_devis} v${String(quote.version_num)} — Valable jusqu'au ${quote.date_expiration}`,
        40,
        785,
        { width: pageWidth, align: "center" }
      );

    doc.end();
  });
}
