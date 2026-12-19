import PDFDocument from "pdfkit";
import type { DeliveryNoteDto } from "../modules/delivery-notes/delivery-notes.service.js";

function safeText(value: string | null | undefined, fallback = "-"): string {
  if (!value || value.trim().length === 0) return fallback;
  return value.trim();
}

export async function generateDeliveryNotePdfBuffer(
  bl: DeliveryNoteDto,
  options: { lang: "fr" | "ar"; valued: boolean }
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const isPv = bl.type_document === "PV_RECEPTION";
    const docTitle = isPv
      ? options.lang === "ar"
        ? "PROCES-VERBAL DE RECEPTION"
        : "PROCÈS-VERBAL DE RÉCEPTION"
      : options.lang === "ar"
        ? "BON DE LIVRAISON"
        : "BON DE LIVRAISON";

    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: {
        Title: `${docTitle} ${bl.numero_bl}`,
        Author: "ERP Commercial Multi-Tenant"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;

    const linkedOrders =
      bl.commandes_liees && bl.commandes_liees.length > 0
        ? bl.commandes_liees
        : bl.commande
          ? [bl.commande]
          : [];
    const uniqueOrderNumbers = Array.from(new Set(linkedOrders.map((o) => o.numero_commande)));
    const uniqueClientPoRefs = Array.from(
      new Set(
        linkedOrders
          .map((o) => o.reference_bc_client?.trim())
          .filter((ref): ref is string => Boolean(ref))
      )
    );
    const isMultiOrder = uniqueOrderNumbers.length > 1;

    const originText =
      uniqueOrderNumbers.length > 0
        ? `${uniqueOrderNumbers.length > 1 ? "Commandes" : "Commande"} : ${uniqueOrderNumbers.join(", ")}`
        : "Livraison directe (sans commande)";

    const headerHeight = uniqueClientPoRefs.length > 0 ? 80 : 68;
    // Header Banner
    doc.rect(40, 40, pageWidth, headerHeight).fill(isPv ? "#1e3a5f" : "#0f172a");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(17)
      .text(docTitle, 54, 50);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(
        `N° ${bl.numero_bl}  |  Statut : ${bl.statut}  |  ${originText}  |  ${options.valued ? "Valorisé" : "Non valorisé"}`,
        54,
        74,
        { width: pageWidth - 28 }
      );

    if (uniqueClientPoRefs.length > 0) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#f8fafc")
        .text(`N° BC Client : ${uniqueClientPoRefs.join(", ")}`, 54, 90, {
          width: pageWidth - 28
        });
    }

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Date : ${bl.date_livraison}`, 380, 50, { width: 160, align: "right" });

    // Company & Client block
    const infoBoxY = 40 + headerHeight + 14;
    const boxHeight = isPv ? 88 : 116;
    doc
      .fillColor("#f8fafc")
      .rect(40, infoBoxY, pageWidth, boxHeight)
      .fill()
      .strokeColor("#cbd5e1")
      .lineWidth(0.75)
      .rect(40, infoBoxY, pageWidth, boxHeight)
      .stroke();

    const tenantName = bl.tenant_snapshot?.company_name ?? "Société Commerciale (TN)";
    const tenantMf = bl.tenant_snapshot?.tax_id ?? "0000000/A/M/000";
    const tenantRne = bl.tenant_snapshot?.rne_number ?? "-";
    const tenantAddress = bl.tenant_snapshot?.address ?? "Tunis, Tunisie";

    const snap = bl.client_snapshot;
    const clientName = bl.client?.raison_sociale ?? String(snap.raison_sociale ?? "-");
    const clientCode = bl.client?.code_client ?? String(snap.code_client ?? "-");
    const clientMf = bl.client?.matricule_fiscal ?? String(snap.matricule_fiscal ?? "-");
    const clientRne = bl.client?.registre_rne ?? (snap.registre_rne ? String(snap.registre_rne) : "-");
    const clientAddress = bl.client?.adresse ?? String(snap.adresse ?? "-");

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(isPv ? "PRESTATAIRE / ÉMETTEUR" : "EXPÉDITEUR", 52, infoBoxY + 10)
      .fontSize(10.5)
      .text(safeText(tenantName), 52, infoBoxY + 23, { width: 245 })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`MF : ${safeText(tenantMf)}  |  RNE : ${safeText(tenantRne)}`, 52, infoBoxY + 39)
      .text(`Adresse : ${safeText(tenantAddress)}`, 52, infoBoxY + 52, { width: 245 });

    if (!isPv) {
      doc
        .font("Helvetica-Bold")
        .fillColor("#0f172a")
        .text("TRANSPORT & LOGISTIQUE", 52, infoBoxY + 72)
        .font("Helvetica")
        .fillColor("#334155")
        .text(
          `Transporteur : ${safeText(bl.transporteur)}  |  Véhicule : ${safeText(bl.immatriculation_vehicule)}`,
          52,
          infoBoxY + 85,
          { width: 245 }
        )
        .text(`Chauffeur : ${safeText(bl.nom_chauffeur)}`, 52, infoBoxY + 98, { width: 245 });
    }

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(isPv ? "CLIENT / BÉNÉFICIAIRE" : "DESTINATAIRE", 315, infoBoxY + 10)
      .fontSize(10.5)
      .text(`${clientName} (${clientCode})`, 315, infoBoxY + 23, { width: 225 })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`MF : ${safeText(clientMf)}  |  RNE : ${safeText(clientRne)}`, 315, infoBoxY + 39)
      .text(`Adresse : ${safeText(clientAddress)}`, 315, infoBoxY + 52, { width: 225 });

    if (!isPv) {
      doc
        .font("Helvetica-Bold")
        .fillColor("#0f172a")
        .text("ADRESSE DE LIVRAISON", 315, infoBoxY + 72)
        .font("Helvetica")
        .fillColor("#334155")
        .text(safeText(bl.adresse_livraison ?? clientAddress), 315, infoBoxY + 85, { width: 225 });
    }

    // Lines table
    let cursorY = infoBoxY + boxHeight + 16;

    const drawHeader = (y: number) => {
      doc.rect(40, y, pageWidth, 22).fill("#e2e8f0");
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.5);
      if (options.valued) {
        doc.text("Code", 44, y + 7, { width: 54 });
        doc.text("Désignation", 100, y + 7, { width: 165 });
        doc.text("Qté", 268, y + 7, { width: 42, align: "right" });
        doc.text("Unité", 314, y + 7, { width: 32 });
        doc.text("PU HT", 348, y + 7, { width: 62, align: "right" });
        doc.text("Rem.%", 414, y + 7, { width: 36, align: "right" });
        doc.text("TVA%", 454, y + 7, { width: 32, align: "right" });
        doc.text("Net HT", 490, y + 7, { width: 62, align: "right" });
      } else {
        doc.text("Code", 44, y + 7, { width: 70 });
        doc.text("Désignation", 118, y + 7, { width: isPv ? 290 : 210 });
        if (!isPv) {
          doc.text("N° Série / Lot", 332, y + 7, { width: 95 });
        }
        doc.text("Unité", 430, y + 7, { width: 50 });
        doc.text("Qté Livrée", 482, y + 7, { width: 70, align: "right" });
      }
    };

    drawHeader(cursorY);
    cursorY += 24;

    for (const line of bl.lignes) {
      if (cursorY > 650) {
        doc.addPage();
        cursorY = 40;
        drawHeader(cursorY);
        cursorY += 24;
      }

      const parts = [line.designation_snapshot_fr];
      if (line.designation_complementaire) {
        parts.push(line.designation_complementaire);
      }
      if (isMultiOrder && (line.reference_bc_client || line.numero_commande)) {
        const refTag = line.reference_bc_client
          ? `BC: ${line.reference_bc_client}`
          : `Cmd: ${line.numero_commande}`;
        parts.push(`[${refTag}]`);
      }
      if (options.valued && !isPv && line.numero_serie_lot) {
        parts.push(`Lot/Série : ${line.numero_serie_lot}`);
      }
      const fullDesignation = parts.join(" — ");

      doc.fillColor("#0f172a").font("Helvetica").fontSize(8.5);
      if (options.valued) {
        doc.text(line.code_article_snapshot, 44, cursorY, { width: 54 });
        doc.text(fullDesignation, 100, cursorY, { width: 165 });
        doc.text(line.qte_livree, 268, cursorY, { width: 42, align: "right" });
        doc.text(line.unite_code_snapshot, 314, cursorY, { width: 32 });
        doc.text(line.prix_unitaire_ht, 348, cursorY, { width: 62, align: "right" });
        doc.text(`${line.taux_remise_pct}%`, 414, cursorY, { width: 36, align: "right" });
        doc.text(`${line.taux_tva_effectif}%`, 454, cursorY, { width: 32, align: "right" });
        doc.text(line.net_ht, 490, cursorY, { width: 62, align: "right" });
      } else {
        doc.text(line.code_article_snapshot, 44, cursorY, { width: 70 });
        doc.text(fullDesignation, 118, cursorY, { width: isPv ? 290 : 210 });
        if (!isPv) {
          doc.text(safeText(line.numero_serie_lot), 332, cursorY, { width: 95 });
        }
        doc.text(line.unite_code_snapshot, 430, cursorY, { width: 50 });
        doc.font("Helvetica-Bold").text(line.qte_livree, 482, cursorY, { width: 70, align: "right" });
      }

      const rowHeight = Math.max(18, Math.ceil(fullDesignation.length / 36) * 11 + 6);
      cursorY += rowHeight;
      doc
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .moveTo(40, cursorY - 3)
        .lineTo(40 + pageWidth, cursorY - 3)
        .stroke();
    }

    // Valued Totals Block (STRICTLY omitted when valued === false)
    if (options.valued) {
      if (cursorY > 620) {
        doc.addPage();
        cursorY = 40;
      }
      cursorY += 12;
      const totalsX = 335;
      const totalsWidth = pageWidth - (totalsX - 40);

      doc
        .fillColor("#f8fafc")
        .rect(totalsX, cursorY, totalsWidth, 94)
        .fill()
        .strokeColor("#cbd5e1")
        .lineWidth(0.75)
        .rect(totalsX, cursorY, totalsWidth, 94)
        .stroke();

      const drawRow = (label: string, val: string, y: number, bold = false) => {
        doc
          .fillColor("#0f172a")
          .font(bold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(bold ? 10 : 8.5)
          .text(label, totalsX + 10, y, { width: 110 })
          .text(`${val} TND`, totalsX + 120, y, { width: totalsWidth - 130, align: "right" });
      };

      drawRow("Total Net HT", bl.montant_ht, cursorY + 10);
      drawRow("Total FODEC", bl.montant_fodec, cursorY + 25);
      drawRow("Total TVA", bl.montant_tva, cursorY + 40);
      drawRow("Timbre Fiscal", "0.000", cursorY + 55);
      drawRow("TOTAL TTC", bl.montant_ttc, cursorY + 73, true);

      cursorY += 108;
    } else {
      cursorY += 18;
    }

    // Observations
    if (bl.observations && bl.observations.trim().length > 0) {
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text("Observations / Réserves :", 40, cursorY)
        .font("Helvetica")
        .fillColor("#334155")
        .text(bl.observations.trim(), 40, cursorY + 12, { width: pageWidth });
      cursorY += 38;
    }

    // Double Signature & Stamp Box
    if (cursorY > 680) {
      doc.addPage();
      cursorY = 40;
    }
    const sigY = Math.max(cursorY + 10, 675);
    const halfW = (pageWidth - 16) / 2;

    doc
      .strokeColor("#94a3b8")
      .lineWidth(0.75)
      .rect(40, sigY, halfW, 90)
      .stroke()
      .rect(40 + halfW + 16, sigY, halfW, 90)
      .stroke();

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(isPv ? "Cachet & Signature Prestataire" : "Cachet & Signature Expéditeur", 50, sigY + 10)
      .text(
        isPv ? "Cachet & Signature Client (Bon pour réception)" : "Cachet & Signature Réceptionnaire",
        50 + halfW + 16,
        sigY + 10
      )
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#64748b")
      .text("Date : ____ / ____ / ________", 50, sigY + 70)
      .text("Date & Nom : ________________________", 50 + halfW + 16, sigY + 70);

    doc.end();
  });
}
