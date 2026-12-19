import PDFDocument from "pdfkit";
import type { OrderDto } from "../modules/orders/orders.service.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

export async function generateOrderPdfBuffer(order: OrderDto): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Bon de Commande ${order.numero_commande}`,
        Author: "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;

    // Header Banner
    doc.rect(40, 40, pageWidth, 64).fill("#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(18)
      .text("BON DE COMMANDE CLIENT", 54, 52);

    const originText = order.devis
      ? `Origine : Devis ${order.devis.numero_devis} v${String(order.devis.version_num)}`
      : "Origine : Commande directe";

    const bcClientSuffix = order.reference_bc_client
      ? `  |  N° BC Client : ${order.reference_bc_client}`
      : "";

    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#cbd5e1")
      .text(
        `N° ${order.numero_commande}${bcClientSuffix}  |  Statut : ${order.statut}  |  ${originText}`,
        54,
        78
      );

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Date : ${order.date_commande}`, 380, 52, { width: 160, align: "right" })
      .font("Helvetica")
      .text(`Livraison : ${order.date_livraison_prevue}`, 380, 68, { width: 160, align: "right" });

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

    const clientName = order.client?.raison_sociale ?? order.client_snapshot.raison_sociale;
    const clientCode = order.client?.code_client ?? order.client_snapshot.code_client;
    const clientMf = order.client?.matricule_fiscal ?? order.client_snapshot.matricule_fiscal;
    const clientAddress = order.client?.adresse ?? order.client_snapshot.adresse;
    const clientPhone = order.client?.telephone ?? order.client_snapshot.telephone;
    const paymentLabel = order.modalite_paiement?.libelle_fr ?? "-";

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("CLIENT", 52, clientBoxY + 10)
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
      .text("CONDITIONS DE COMMANDE", 355, clientBoxY + 10)
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#334155")
      .text(`Modalité : ${paymentLabel}`, 355, clientBoxY + 24, { width: 190 })
      .text(
        `Pénalité : ${order.formule_penalite ? `${order.formule_penalite.code} — ${order.formule_penalite.intitule}` : "Aucune"}`,
        355,
        clientBoxY + 38,
        { width: 190 }
      )
      .text(
        `N° BC Client : ${safeText(order.reference_bc_client, "—")}`,
        355,
        clientBoxY + 52,
        { width: 190 }
      )
      .text("Devise : TND (Dinars Tunisiens)", 355, clientBoxY + 66);

    // Lines Table
    let cursorY = clientBoxY + 102;
    const cols = {
      code: 40,
      designation: 100,
      qty: 268,
      unit: 314,
      pu: 348,
      remise: 414,
      tva: 458,
      netHt: 495
    };

    const drawTableHeader = (y: number) => {
      doc.rect(40, y, pageWidth, 22).fill("#e2e8f0");
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.5);
      doc.text("Code", cols.code + 4, y + 7, { width: 56 });
      doc.text("Désignation", cols.designation, y + 7, { width: 165 });
      doc.text("Qté", cols.qty, y + 7, { width: 42, align: "right" });
      doc.text("Unité", cols.unit + 2, y + 7, { width: 32 });
      doc.text("PU HT", cols.pu, y + 7, { width: 62, align: "right" });
      doc.text("Rem.%", cols.remise, y + 7, { width: 38, align: "right" });
      doc.text("TVA%", cols.tva, y + 7, { width: 32, align: "right" });
      doc.text("Net HT", cols.netHt, y + 7, { width: 56, align: "right" });
    };

    drawTableHeader(cursorY);
    cursorY += 24;

    for (const line of order.lignes) {
      if (cursorY > 680) {
        doc.addPage();
        cursorY = 40;
        drawTableHeader(cursorY);
        cursorY += 24;
      }

      const fullDesignation = line.designation_complementaire
        ? `${line.designation_snapshot_fr} — ${line.designation_complementaire}`
        : line.designation_snapshot_fr;

      const rowHeight = Math.max(20, doc.heightOfString(fullDesignation, { width: 165 }) + 8);

      doc.fillColor("#0f172a").font("Helvetica").fontSize(8.5);
      doc.text(line.code_article_snapshot, cols.code + 4, cursorY + 4, { width: 56 });
      doc.text(fullDesignation, cols.designation, cursorY + 4, { width: 165 });
      doc.text(line.qte_commandee, cols.qty, cursorY + 4, { width: 42, align: "right" });
      doc.text(line.unite_code_snapshot, cols.unit + 2, cursorY + 4, { width: 32 });
      doc.text(line.prix_unitaire_ht, cols.pu, cursorY + 4, { width: 62, align: "right" });
      doc.text(`${line.taux_remise_pct}%`, cols.remise, cursorY + 4, { width: 38, align: "right" });
      doc.text(`${line.taux_tva_effectif}%`, cols.tva, cursorY + 4, { width: 32, align: "right" });
      doc.text(line.net_ht, cols.netHt, cursorY + 4, { width: 56, align: "right" });

      cursorY += rowHeight;
      doc
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .moveTo(40, cursorY)
        .lineTo(40 + pageWidth, cursorY)
        .stroke();
    }

    if (cursorY > 610) {
      doc.addPage();
      cursorY = 40;
    }
    cursorY += 16;

    // Left: VAT Breakdown
    const vatBoxY = cursorY;
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(9).text("VENTILATION TVA", 40, vatBoxY);

    let vatY = vatBoxY + 16;
    doc.rect(40, vatY, 245, 18).fill("#f1f5f9");
    doc.fillColor("#334155").font("Helvetica-Bold").fontSize(8);
    doc.text("Code", 44, vatY + 5, { width: 55 });
    doc.text("Base TVA", 100, vatY + 5, { width: 65, align: "right" });
    doc.text("Taux", 168, vatY + 5, { width: 40, align: "right" });
    doc.text("Montant TVA", 210, vatY + 5, { width: 70, align: "right" });
    vatY += 20;

    doc.font("Helvetica").fontSize(8).fillColor("#0f172a");
    for (const item of order.vat_breakdown) {
      const ratePct = (item.effective_vat_rate_bps / 100).toFixed(2);
      doc.text(item.vat_code, 44, vatY + 2, { width: 55 });
      doc.text(item.vat_base_tnd, 100, vatY + 2, { width: 65, align: "right" });
      doc.text(`${ratePct}%`, 168, vatY + 2, { width: 40, align: "right" });
      doc.text(item.vat_tnd, 210, vatY + 2, { width: 70, align: "right" });
      vatY += 15;
    }

    if (order.notes && order.notes.trim().length > 0) {
      vatY += 12;
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.5).text("Notes :", 40, vatY);
      doc.fillColor("#334155").font("Helvetica").fontSize(8).text(order.notes.trim(), 40, vatY + 13, {
        width: 250
      });
    }

    // Right: Totals
    const totalsX = 320;
    const totalsW = pageWidth - 280;
    let totY = vatBoxY;

    const totalRows: Array<{ label: string; value: string; bold?: boolean; highlight?: boolean }> = [
      { label: "Total Brut HT", value: `${order.total_brut_ht} TND` },
      { label: "Total Remises", value: `-${order.total_remise} TND` },
      { label: "Total Net HT", value: `${order.total_net_ht} TND`, bold: true },
      { label: "FODEC", value: `${order.total_fodec} TND` },
      { label: "Total TVA", value: `${order.total_tva} TND` },
      ...(order.total_tva_suspendue !== "0.000"
        ? [{ label: "TVA Suspendue (trace)", value: `${order.total_tva_suspendue} TND` }]
        : []),
      { label: "Timbre Fiscal", value: "0.000 TND" },
      { label: "NET À PAYER TTC", value: `${order.total_ttc} TND`, bold: true, highlight: true }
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

    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Document généré par ERP Commercial — Bon de Commande ${order.numero_commande}`,
        40,
        785,
        { width: pageWidth, align: "center" }
      );

    doc.end();
  });
}
