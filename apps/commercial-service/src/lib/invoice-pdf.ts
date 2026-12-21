import PDFDocument from "pdfkit";
import { amountToWordsTnd } from "@repo/domain";
import type { InvoiceDto } from "../modules/invoices/invoices.service.js";
import { tndStringToMillimesBigInt } from "../modules/invoices/invoices.repository.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

export async function generateInvoicePdfBuffer(
  invoice: InvoiceDto,
  _lang: "fr" | "ar" = "fr"
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `Facture ${invoice.reference_facture}`,
        Author: invoice.tenant_snapshot?.company_name ?? "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;
    const tenant = invoice.tenant_snapshot;
    const client = invoice.client_snapshot;

    // 1. Header Banner (Company + Legal Reference)
    doc.rect(40, 36, pageWidth, 74).fill("#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(17)
      .text(safeText(tenant?.company_name, "SOCIETE EMETTRICE"), 52, 46, { width: 310 });

    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#cbd5e1")
      .text(
        `MF : ${safeText(tenant?.tax_id)}  |  RNE : ${safeText(tenant?.rne_number)}`,
        52,
        68,
        { width: 310 }
      )
      .text(
        `${safeText(tenant?.address)}${tenant?.bank_rib ? `  |  RIB : ${tenant.bank_rib}` : ""}`,
        52,
        82,
        { width: 310 }
      );

    const isValantBl = Boolean(invoice.valant_bl);
    const baseTitle = isValantBl
      ? _lang === "ar"
        ? "FACTURE / BON DE LIVRAISON — فاتورة / وصل تسليم"
        : "FACTURE / BON DE LIVRAISON"
      : _lang === "ar"
        ? "FACTURE — فاتورة"
        : "FACTURE";
    const titleLabel =
      invoice.statut_facture === "VALIDEE" ? baseTitle : `${baseTitle} (PROVISOIRE)`;

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(isValantBl ? 10.5 : 13)
      .text(titleLabel, 330, 46, { width: 210, align: "right" })
      .fontSize(10.5)
      .text(`N° ${invoice.reference_facture}`, 340, 65, { width: 200, align: "right" })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#cbd5e1")
      .text(`Date : ${invoice.date_facture}  |  Echeance : ${invoice.date_echeance}`, 340, 82, {
        width: 200,
        align: "right"
      });

    // 2. Client & Document Metadata Box
    const infoY = 122;
    const uniqueClientPoRefs = Array.from(
      new Set([
        ...(invoice.references_bc_client ?? []),
        ...(invoice.commande?.reference_bc_client?.trim()
          ? [invoice.commande.reference_bc_client.trim()]
          : [])
      ])
    );
    const referenceBcClientText =
      uniqueClientPoRefs.length > 0 ? uniqueClientPoRefs.join(", ") : null;
    const linkedOrderNumbers = Array.from(
      new Set([
        ...(invoice.commandes_liees ?? []).map((o) => o.numero_commande),
        ...(invoice.commande ? [invoice.commande.numero_commande] : [])
      ])
    );
    const hasBls = Boolean(invoice.delivery_notes && invoice.delivery_notes.length > 0);
    const infoHeight =
      (invoice.vat_suspension_applied ? 98 : 84) +
      (hasBls ? 18 : 0) +
      (referenceBcClientText ? 16 : 0);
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
      .text(`${client.raison_sociale} (${client.code_client})`, 52, infoY + 21, { width: 295 })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(
        `Matricule Fiscal / CIN : ${safeText(client.matricule_fiscal)}${client.registre_rne ? `  |  RNE : ${client.registre_rne}` : ""}`,
        52,
        infoY + 37,
        { width: 295 }
      )
      .text(`Adresse : ${safeText(client.adresse)}`, 52, infoY + 50, { width: 295 })
      .text(`Tel : ${safeText(client.telephone)}`, 52, infoY + 64, { width: 295 });

    if (invoice.vat_suspension_applied) {
      doc
        .fillColor("#92400e")
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(
          `Vente en suspension de TVA — Attestation N° ${safeText(invoice.vat_suspension_cert_snapshot)}${invoice.vat_suspension_po_snapshot ? ` / BC visé N° ${invoice.vat_suspension_po_snapshot}` : ""}`,
          52,
          infoY + 79,
          { width: pageWidth - 24 }
        );
    }

    if (hasBls && invoice.delivery_notes) {
      const blLabel = invoice.delivery_notes
        .map((bl) => `${bl.numero_bl} (${bl.date_livraison})`)
        .join(", ");
      const blY = invoice.vat_suspension_applied ? infoY + 95 : infoY + 79;
      doc
        .fillColor("#1e293b")
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(`Bons de Livraison / PV rattachés : ${blLabel}`, 52, blY, {
          width: pageWidth - 24
        });
    }

    const originText =
      linkedOrderNumbers.length > 1
        ? `Commandes N° ${linkedOrderNumbers.join(", ")}`
        : linkedOrderNumbers.length === 1
          ? `Commande N° ${linkedOrderNumbers[0]!}`
          : invoice.devis
            ? `Devis N° ${invoice.devis.numero_devis} (v${String(invoice.devis.version_num)})`
            : hasBls
              ? "Consolidation BL"
              : "Facturation directe";

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("REFERENCES & CONDITIONS", 358, infoY + 8)
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`Origine : ${originText}`, 358, infoY + 23, { width: 185 });

    let metaRightY = infoY + 37;
    if (referenceBcClientText) {
      const bcLabel = _lang === "ar" ? "N° BC Client / رقم طلب الزبون" : "N° BC Client";
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(`${bcLabel} : ${referenceBcClientText}`, 358, metaRightY, { width: 185 });
      metaRightY += 16;
      doc.font("Helvetica").fillColor("#334155");
    }

    doc
      .text(
        `Modalite : ${safeText(invoice.modalite_paiement?.libelle_fr)}`,
        358,
        metaRightY,
        { width: 185 }
      )
      .text(`Exercice : ${String(invoice.exercice_comptable)}`, 358, metaRightY + 14, { width: 185 })
      .text("Devise : TND (Dinars Tunisiens)", 358, metaRightY + 28, { width: 185 });

    // 3. Lines Table
    let cursorY = infoY + infoHeight + 14;
    const cols = {
      code: 40,
      designation: 98,
      unit: 256,
      qty: 288,
      pu: 334,
      remise: 398,
      tva: 438,
      totalHt: 478
    };

    const drawTableHeader = (y: number) => {
      doc.rect(40, y, pageWidth, 21).fill("#e2e8f0");
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8);
      doc.text("Code", cols.code + 4, y + 7, { width: 54 });
      doc.text("Designation", cols.designation, y + 7, { width: 155 });
      doc.text("U", cols.unit, y + 7, { width: 28, align: "center" });
      doc.text("Qte", cols.qty, y + 7, { width: 42, align: "right" });
      doc.text("PU HT", cols.pu, y + 7, { width: 60, align: "right" });
      doc.text("Rem%", cols.remise, y + 7, { width: 36, align: "right" });
      doc.text("TVA%", cols.tva, y + 7, { width: 36, align: "right" });
      doc.text("Net HT", cols.totalHt, y + 7, { width: 74, align: "right" });
    };

    drawTableHeader(cursorY);
    cursorY += 23;

    for (const line of invoice.lignes) {
      if (cursorY > 680) {
        doc.addPage();
        cursorY = 40;
        drawTableHeader(cursorY);
        cursorY += 23;
      }

      const fullDesignation = line.designation_complementaire
        ? `${line.designation_snapshot_fr} — ${line.designation_complementaire}`
        : line.designation_snapshot_fr;

      const rowHeight = fullDesignation.length > 42 ? 26 : 18;

      doc.fillColor("#1e293b").font("Helvetica").fontSize(8);
      doc.text(line.code_article_snapshot, cols.code + 4, cursorY + 3, { width: 54 });
      doc.text(fullDesignation, cols.designation, cursorY + 3, { width: 155 });
      doc.text(line.unite_code_snapshot, cols.unit, cursorY + 3, { width: 28, align: "center" });
      doc.text(line.quantite, cols.qty, cursorY + 3, { width: 42, align: "right" });
      doc.text(line.prix_unitaire_ht, cols.pu, cursorY + 3, { width: 60, align: "right" });
      doc.text(
        line.discount_type === "FIXED" ? `${line.remise_fixe_tnd}` : `${line.taux_remise_pct}%`,
        cols.remise,
        cursorY + 3,
        { width: 36, align: "right" }
      );
      doc.text(`${line.taux_tva_effectif}%`, cols.tva, cursorY + 3, { width: 36, align: "right" });
      doc.font("Helvetica-Bold").text(line.net_ht, cols.totalHt, cursorY + 3, {
        width: 74,
        align: "right"
      });

      cursorY += rowHeight;
      doc
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .moveTo(40, cursorY)
        .lineTo(40 + pageWidth, cursorY)
        .stroke();
    }

    // 4. Footer: Left = VAT Breakdown + Payment Schedule, Right = Fiscal Summary
    cursorY += 14;
    if (cursorY > 580) {
      doc.addPage();
      cursorY = 40;
    }

    const leftX = 40;
    const leftW = 265;
    const rightX = 320;
    const rightW = pageWidth - 280;

    // Left: VAT Breakdown table
    let leftY = cursorY;
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("VENTILATION TVA", leftX, leftY);
    leftY += 13;

    doc.rect(leftX, leftY, leftW, 17).fill("#e2e8f0");
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.5);
    doc.text("Taux", leftX + 4, leftY + 5, { width: 55 });
    doc.text("Assiette HT", leftX + 60, leftY + 5, { width: 95, align: "right" });
    doc.text("Montant TVA", leftX + 160, leftY + 5, { width: 98, align: "right" });
    leftY += 19;

    for (const vat of invoice.ventilation_tva) {
      const ratePct = `${(vat.effective_vat_rate_bps / 100).toFixed(2)}%`;
      const baseTnd = (vat.vat_base_millimes / 1000).toFixed(3);
      const vatTnd = (vat.vat_millimes / 1000).toFixed(3);

      doc.fillColor("#334155").font("Helvetica").fontSize(8);
      doc.text(ratePct, leftX + 4, leftY + 2, { width: 55 });
      doc.text(baseTnd, leftX + 60, leftY + 2, { width: 95, align: "right" });
      doc.text(vatTnd, leftX + 160, leftY + 2, { width: 98, align: "right" });
      leftY += 15;
    }

    // Left: Payment Schedule table (if generated)
    if (invoice.echeancier.length > 0) {
      leftY += 10;
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("ECHEANCIER DE PAIEMENT", leftX, leftY);
      leftY += 13;

      doc.rect(leftX, leftY, leftW, 17).fill("#e2e8f0");
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.5);
      doc.text("Tranche", leftX + 4, leftY + 5, { width: 60 });
      doc.text("Echeance", leftX + 68, leftY + 5, { width: 85 });
      doc.text("Montant TND", leftX + 158, leftY + 5, { width: 100, align: "right" });
      leftY += 19;

      for (const tr of invoice.echeancier) {
        doc.fillColor("#334155").font("Helvetica").fontSize(8);
        doc.text(`#${String(tr.numero_tranche)} (${tr.pourcentage}%)`, leftX + 4, leftY + 2, {
          width: 64
        });
        doc.text(tr.date_echeance, leftX + 68, leftY + 2, { width: 85 });
        doc.text(tr.montant_tnd, leftX + 158, leftY + 2, { width: 100, align: "right" });
        leftY += 15;
      }
    }

    // Right: Fiscal Summary Box
    const hasPenalty = tndStringToMillimesBigInt(invoice.penalite_appliquee_tnd) > 0n;
    const summaryRows: Array<{ label: string; value: string; bold?: boolean }> = [
      { label: "Total Brut HT", value: `${invoice.montant_brut_ht} TND` },
      { label: "Total Remises", value: `- ${invoice.total_remise} TND` },
      { label: "Total Net HT", value: `${invoice.montant_ht} TND`, bold: true },
      { label: "FODEC", value: `${invoice.montant_fodec} TND` },
      { label: "Total TVA", value: `${invoice.montant_tva} TND` },
      { label: "Timbre Fiscal", value: `${invoice.timbre_fiscal} TND` }
    ];

    if (hasPenalty) {
      summaryRows.push({
        label: "Penalite de retard",
        value: `${invoice.penalite_appliquee_tnd} TND`
      });
    }

    const boxHeight = summaryRows.length * 16 + 34;
    doc
      .fillColor("#f8fafc")
      .rect(rightX, cursorY, rightW, boxHeight)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(rightX, cursorY, rightW, boxHeight)
      .stroke();

    let rightY = cursorY + 8;
    for (const row of summaryRows) {
      doc
        .fillColor("#334155")
        .font(row.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8.5)
        .text(row.label, rightX + 10, rightY, { width: 120 })
        .text(row.value, rightX + 125, rightY, { width: rightW - 135, align: "right" });
      rightY += 16;
    }

    doc.rect(rightX, rightY + 2, rightW, 24).fill("#0f172a");
    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("NET A PAYER TTC", rightX + 10, rightY + 9, { width: 115 })
      .text(`${invoice.net_a_payer_ttc} TND`, rightX + 120, rightY + 9, {
        width: rightW - 130,
        align: "right"
      });

    // 5. Amount in Words (FR)
    const bottomY = Math.max(leftY, cursorY + boxHeight) + 16;
    const netMillimes = tndStringToMillimesBigInt(invoice.net_a_payer_ttc);
    const wordsFr = invoice.montant_lettres_fr ?? amountToWordsTnd(netMillimes, "fr");

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(
        `Arretee la presente facture a la somme de : ${wordsFr}.`,
        40,
        bottomY,
        { width: pageWidth }
      );

    let afterWordsY = bottomY + 18;
    if (invoice.notes && invoice.notes.trim().length > 0) {
      doc
        .fillColor("#475569")
        .font("Helvetica")
        .fontSize(8)
        .text(`Observations : ${invoice.notes.trim()}`, 40, afterWordsY, { width: pageWidth });
      afterWordsY += 22;
    }

    // 6. Bloc Décharge / Réception Client si Facture valant Bon de Livraison
    if (isValantBl) {
      let sigY = afterWordsY + 10;
      if (sigY + 92 > doc.page.height - 40) {
        doc.addPage();
        sigY = 48;
      }

      const halfW = (pageWidth - 16) / 2;
      const boxH = 84;

      // Left box: Expéditeur / Vendeur
      doc
        .fillColor("#f8fafc")
        .rect(40, sigY, halfW, boxH)
        .fill()
        .strokeColor("#cbd5e1")
        .lineWidth(0.75)
        .rect(40, sigY, halfW, boxH)
        .stroke();

      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("CACHET & SIGNATURE EXPEDITEUR", 50, sigY + 8, { width: halfW - 20 })
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#475569")
        .text(`Date d'expedition : ${invoice.date_facture}`, 50, sigY + 24, { width: halfW - 20 });

      // Right box: Décharge / Réception Client
      const rightSigX = 40 + halfW + 16;
      doc
        .fillColor("#f8fafc")
        .rect(rightSigX, sigY, halfW, boxH)
        .fill()
        .strokeColor("#0f172a")
        .lineWidth(0.9)
        .rect(rightSigX, sigY, halfW, boxH)
        .stroke();

      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("DECHARGE / RECEPTION CLIENT", rightSigX + 10, sigY + 8, { width: halfW - 20 })
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#334155")
        .text("Date de reception : ____ / ____ / ________", rightSigX + 10, sigY + 24, {
          width: halfW - 20
        })
        .text("Signature & Cachet du Client :", rightSigX + 10, sigY + 40, {
          width: halfW - 20
        });
    }

    doc.end();
  });
}
