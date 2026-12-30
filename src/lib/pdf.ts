import { jsPDF } from 'jspdf';
import { QUOTE_STATUS_LABELS, type CurrencyCode, type ProductionBatch, type Quote } from '../types';
import { formatDateShort, formatMoney } from './format';
import { formatPounds } from './units';

const BRAND_RGB: [number, number, number] = [15, 81, 50]; // #0F5132
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_600: [number, number, number] = [71, 85, 105];
const SLATE_400: [number, number, number] = [148, 163, 184];
const BORDER_RGB: [number, number, number] = [226, 232, 240];
const HEADER_BG: [number, number, number] = [248, 250, 252];

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'documento';
}

function pdfText(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ');
}

/**
 * Generates and downloads a quote PDF.
 * When `includeBreakdown` is true and the quote has `quoteLines`, renders the
 * spreadsheet-style cost table matching the user's template:
 * Código | Ingrediente | Unidad | Cantidad | Costo Unitario | Costo en Receta
 * + Total / Costos indirectos / Costo total de producción / Precio de venta.
 */
export function downloadQuotePdf(
  quote: Quote,
  businessName: string,
  currency: CurrencyCode,
  includeBreakdown = true,
  businessLogo?: string,
  customerOnly = false
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const rightX = pageWidth - margin;

  const hasLines =
    !customerOnly &&
    includeBreakdown &&
    Array.isArray(quote.quoteLines) &&
    quote.quoteLines.length > 0;

  // Top accent bar
  doc.setFillColor(...BRAND_RGB);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header left: optional business logo + Business name
  let y = 20;
  let textStartX = margin;
  if (businessLogo && /^data:image\/(jpeg|png|webp);base64,/.test(businessLogo)) {
    try {
      const fmt = businessLogo.startsWith('data:image/png')
        ? 'PNG'
        : businessLogo.startsWith('data:image/webp')
          ? 'WEBP'
          : 'JPEG';
      doc.addImage(businessLogo, fmt, margin, 11.5, 14, 14);
      textStartX = margin + 17.5;
    } catch {
      textStartX = margin;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...SLATE_900);
  doc.text(businessName || 'Mi Repostería', textStartX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_600);
  doc.text(
    customerOnly
      ? 'Repostería artesanal · Cotización para cliente'
      : hasLines
        ? 'Repostería artesanal · Cotización y hoja de costos'
        : 'Repostería artesanal · Presupuesto por libra',
    textStartX,
    y + 5.8
  );

  // Header right: Document meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_400);
  doc.text('COTIZACIÓN', rightX, y - 1, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...SLATE_900);
  doc.text(quote.quoteNumber, rightX, y + 5, { align: 'right' });

  if (!customerOnly) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_600);
    doc.text(QUOTE_STATUS_LABELS[quote.status] || quote.status, rightX, y + 10, { align: 'right' });
  }

  // Divider
  y += 16;
  doc.setDrawColor(...BORDER_RGB);
  doc.setLineWidth(0.4);
  doc.line(margin, y, rightX, y);

  // Customer & Dates
  y += 8.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_400);
  doc.text('CLIENTE', margin, y);
  doc.text('VÁLIDA HASTA', rightX, y, { align: 'right' });

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...SLATE_900);
  doc.text(quote.customerName, margin, y);

  doc.setFont('courier', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text(formatDateShort(quote.validUntil), rightX, y, { align: 'right' });

  if (quote.eventDate) {
    y += 5.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_600);
    doc.text(`Entrega / Evento: ${formatDateShort(quote.eventDate)}`, margin, y);
  }

  if (hasLines && quote.quoteLines) {
    // EXACT SPREADSHEET-STYLE TABLE (7 columns when packageSize/packagePrice exist)
    y += 10;
    const hasPackageCols = quote.quoteLines.some(
      (l) => typeof l.packageSize === 'number' && typeof l.packagePrice === 'number'
    );

    const xCode = margin;
    const wCode = hasPackageCols ? 19 : 21;
    const xIng = xCode + wCode;
    const wIng = hasPackageCols ? 49 : 64;
    const xUnit = xIng + wIng;
    const wUnit = hasPackageCols ? 16 : 16;
    const xQty = xUnit + wUnit;
    const wQty = 18;
    const xPkg = xQty + wQty;
    const wPkg = hasPackageCols ? 25 : 0;
    const xUC = xPkg + wPkg;
    const wUC = hasPackageCols ? 24 : 28;
    const xTotal = xUC + wUC;
    const wTotal = contentWidth - (wCode + wIng + wUnit + wQty + wPkg + wUC);

    const drawColLines = (topY: number, rowH: number, mode: 'all' | 'summary' | 'yield' = 'all') => {
      doc.line(xCode, topY, xCode, topY + rowH);
      doc.line(xIng, topY, xIng, topY + rowH);
      if (mode === 'all') {
        doc.line(xUnit, topY, xUnit, topY + rowH);
        doc.line(xQty, topY, xQty, topY + rowH);
        if (hasPackageCols) doc.line(xPkg, topY, xPkg, topY + rowH);
        doc.line(xUC, topY, xUC, topY + rowH);
      } else if (mode === 'yield') {
        doc.line(xUC, topY, xUC, topY + rowH);
      }
      doc.line(xTotal, topY, xTotal, topY + rowH);
      doc.line(rightX, topY, rightX, topY + rowH);
    };

    const drawHeader = () => {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      // Title banner
      doc.setFillColor(...HEADER_BG);
      doc.rect(xCode, y, contentWidth, 9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...SLATE_900);
      doc.text(quote.recipeName, pageWidth / 2, y + 6.2, { align: 'center' });
      y += 9;

      // Column headers
      doc.setFillColor(255, 255, 255);
      doc.rect(xCode, y, contentWidth, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(hasPackageCols ? 7.5 : 8);
      doc.setTextColor(...SLATE_900);
      doc.text('Código', xCode + 1.5, y + 5.2);
      doc.text('Ingrediente', xIng + 1.8, y + 5.2);
      doc.text('Unidad', xUnit + wUnit - 1.5, y + 5.2, { align: 'right' });
      doc.text('Cantidad', xQty + wQty - 1.5, y + 5.2, { align: 'right' });
      if (hasPackageCols) {
        doc.text('Precio x lb', xPkg + wPkg - 1.5, y + 5.2, { align: 'right' });
      }
      doc.text('Costo Unitario', xUC + wUC - 1.5, y + 5.2, { align: 'right' });
      doc.text('Costo en Receta', xTotal + wTotal - 1.5, y + 5.2, { align: 'right' });
      doc.setLineWidth(0.25);
      drawColLines(y, 7.5, 'all');
      y += 7.5;
    };

    drawHeader();

    let ingredientsRawSum = 0;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(hasPackageCols ? 7.5 : 8);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);

    for (const line of quote.quoteLines) {
      const rowH = 6.8;
      if (y + rowH > pageHeight - 48) {
        doc.addPage();
        y = 18;
        drawHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(hasPackageCols ? 7.5 : 8);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.2);
      }

      const hasPkg =
        typeof line.packageSize === 'number' &&
        line.packageSize > 0 &&
        typeof line.packagePrice === 'number';
      const rawUnitCost = hasPkg ? line.packagePrice! / line.packageSize! : line.unitCost;
      const rawLineTotal = hasPkg
        ? line.quantity * rawUnitCost
        : typeof line.lineTotal === 'number'
          ? line.lineTotal
          : line.quantity * line.unitCost;
      ingredientsRawSum += rawLineTotal;

      doc.rect(xCode, y, contentWidth, rowH, 'S');
      drawColLines(y, rowH, 'all');

      doc.setFont('courier', 'normal');
      doc.setTextColor(...SLATE_900);
      doc.text(pdfText((line.code || '').slice(0, 10)), xCode + 1.5, y + 4.8);

      doc.setFont('helvetica', 'normal');
      const ingTxt = doc.splitTextToSize(line.name || '', wIng - 3) as string[];
      doc.text(pdfText(ingTxt[0] || ''), xIng + 1.8, y + 4.8);

      doc.setFont('courier', 'normal');
      if (hasPkg) {
        doc.text(`${line.packageSize}`, xUnit + wUnit - 1.5, y + 4.8, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'normal');
        doc.text(pdfText((line.unit || '').slice(0, 8)), xUnit + wUnit - 1.5, y + 4.8, { align: 'right' });
        doc.setFont('courier', 'normal');
      }

      doc.text(line.quantity.toFixed(2), xQty + wQty - 1.5, y + 4.8, { align: 'right' });
      if (hasPackageCols) {
        doc.text(
          hasPkg ? pdfText(formatMoney(line.packagePrice!, currency)) : '-',
          xPkg + wPkg - 1.5,
          y + 4.8,
          { align: 'right' }
        );
      }
      doc.text(rawUnitCost.toFixed(2), xUC + wUC - 1.5, y + 4.8, { align: 'right' });
      doc.text(pdfText(formatMoney(rawLineTotal, currency)), xTotal + wTotal - 1.5, y + 4.8, {
        align: 'right',
      });

      y += rowH;
    }

    const indirectRate = quote.indirectCostRate ?? 20;
    const indirectCostRaw = ingredientsRawSum * (indirectRate / 100);
    const totalProdRaw = ingredientsRawSum + indirectCostRaw;
    const salePrice = Math.max(0, quote.totalPrice - (quote.deliveryCost || 0));
    const yieldUnits =
      typeof quote.yieldUnits === 'number' && quote.yieldUnits > 0 ? quote.yieldUnits : 0;

    const summaryRows: { label: string; amount: number; bold?: boolean; highlight?: boolean }[] = [
      { label: 'Total', amount: ingredientsRawSum },
      { label: 'Costos indirectos (gas, luz, agua, desgaste, limpia)', amount: indirectCostRaw },
      { label: 'Costo total de producción', amount: totalProdRaw },
      { label: 'Precio de venta', amount: salePrice, bold: true, highlight: true },
    ];

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    for (const sRow of summaryRows) {
      const rowH = sRow.highlight ? 8.2 : 7;
      if (sRow.highlight) {
        doc.setFillColor(236, 253, 245);
        doc.rect(xCode, y, contentWidth, rowH, 'FD');
      } else {
        doc.rect(xCode, y, contentWidth, rowH, 'S');
      }
      drawColLines(y, rowH, 'summary');
      doc.setFont('helvetica', sRow.bold ? 'bold' : 'normal');
      doc.setFontSize(sRow.bold ? 9 : 8.2);
      doc.setTextColor(...SLATE_900);
      doc.text(sRow.label, xIng + 1.8, y + (sRow.highlight ? 5.6 : 4.9));

      doc.setFont('courier', sRow.bold ? 'bold' : 'normal');
      doc.setTextColor(...(sRow.highlight ? BRAND_RGB : SLATE_900));
      doc.text(
        pdfText(formatMoney(sRow.amount, currency)),
        xTotal + wTotal - 1.5,
        y + (sRow.highlight ? 5.6 : 4.9),
        { align: 'right' }
      );
      y += rowH;
    }

    if (yieldUnits > 0) {
      const rowH = 7;
      doc.rect(xCode, y, contentWidth, rowH, 'S');
      drawColLines(y, rowH, 'yield');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_900);
      doc.text(`Costo x ${yieldUnits}UND`, xUC + wUC - 1.5, y + 4.9, { align: 'right' });
      doc.setFont('courier', 'bold');
      doc.setTextColor(220, 38, 38);
      doc.text(pdfText(formatMoney(salePrice / yieldUnits, currency)), xTotal + wTotal - 1.5, y + 4.9, {
        align: 'right',
      });
      y += rowH;
    }

    if (quote.deliveryCost > 0) {
      const rowH = 7;
      doc.rect(xCode, y, contentWidth, rowH, 'S');
      drawColLines(y, rowH, 'summary');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...SLATE_600);
      doc.text('Envío / Entrega a domicilio', xIng + 1.8, y + 4.9);
      doc.setFont('courier', 'normal');
      doc.setTextColor(...SLATE_900);
      doc.text(pdfText(formatMoney(quote.deliveryCost, currency)), xTotal + wTotal - 1.5, y + 4.9, {
        align: 'right',
      });
      y += rowH;

      doc.setFillColor(248, 250, 252);
      doc.rect(xCode, y, contentWidth, 8.2, 'FD');
      drawColLines(y, 8.2, 'summary');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_900);
      doc.text('Total final con envío', xIng + 1.8, y + 5.6);
      doc.setFont('courier', 'bold');
      doc.setTextColor(...BRAND_RGB);
      doc.text(pdfText(formatMoney(quote.totalPrice, currency)), xTotal + wTotal - 1.5, y + 5.6, {
        align: 'right',
      });
      y += 8.2;
    }

    if (hasPackageCols) {
      y += 4.5;
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_400);
      doc.text(
        'Fórmula: Costo Unitario = Precio x lb / Unidad  |  Costo en Receta = Cantidad x Costo Unitario',
        rightX,
        y,
        { align: 'right' }
      );
    }

    if (quote.notes) {
      y += 5.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_600);
      doc.text(`Notas: ${quote.notes}`, margin, y, { maxWidth: contentWidth });
    }
  } else {
    // Customer-facing summary (private cost & profit hidden)
    y += 12;
    const colWeightX = rightX - 48;
    doc.setFillColor(...HEADER_BG);
    doc.setDrawColor(...BORDER_RGB);
    doc.rect(margin, y, contentWidth, 9.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_600);
    doc.text('DESCRIPCIÓN', margin + 4, y + 6.2);
    doc.text('PESO', colWeightX, y + 6.2, { align: 'right' });
    doc.text('MONTO', rightX - 4, y + 6.2, { align: 'right' });

    y += 9.5;
    const descMaxWidth = colWeightX - margin - 26;
    const noteLines = quote.notes ? (doc.splitTextToSize(quote.notes, descMaxWidth) as string[]) : [];
    const yieldUnits =
      typeof quote.yieldUnits === 'number' && quote.yieldUnits > 0 ? quote.yieldUnits : 0;
    const detailLine =
      yieldUnits > 0
        ? `Sabor: ${quote.flavor} · Cantidad: ${yieldUnits} UND`
        : `Sabor: ${quote.flavor}`;
    const rowHeight = 16 + noteLines.length * 4.5 + (quote.notes ? 2 : 0);
    const subtotalItem = Math.max(0, quote.totalPrice - quote.deliveryCost);

    doc.setDrawColor(...BORDER_RGB);
    doc.rect(margin, y, contentWidth, rowHeight, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text(quote.recipeName, margin + 4, y + 6.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_600);
    doc.text(detailLine, margin + 4, y + 12);

    if (noteLines.length > 0) {
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_400);
      doc.text(noteLines, margin + 4, y + 17.5);
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_600);
    doc.text(formatPounds(quote.pounds), colWeightX, y + 7.2, { align: 'right' });

    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_900);
    doc.text(pdfText(formatMoney(subtotalItem, currency)), rightX - 4, y + 7.2, { align: 'right' });

    y += rowHeight;

    if (quote.deliveryCost > 0) {
      doc.rect(margin, y, contentWidth, 10, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...SLATE_600);
      doc.text('Envío / Entrega a domicilio', margin + 4, y + 6.5);

      doc.setFont('courier', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...SLATE_900);
      doc.text(pdfText(formatMoney(quote.deliveryCost, currency)), rightX - 4, y + 6.5, { align: 'right' });
      y += 10;
    }

    y += 12;
    doc.setDrawColor(...BORDER_RGB);
    doc.line(margin, y, rightX, y);
    y += 11;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...SLATE_600);
    doc.text('Total cotizado', margin, y);

    doc.setFont('courier', 'bold');
    doc.setFontSize(19);
    doc.setTextColor(...BRAND_RGB);
    doc.text(pdfText(formatMoney(quote.totalPrice, currency)), rightX, y + 0.5, { align: 'right' });
  }

  // Footer validity note
  y += 14;
  if (y < pageHeight - 10) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_400);
    const footerText = `Esta cotización es válida hasta el ${formatDateShort(quote.validUntil)}. Precios sujetos a cambios después de esa fecha.`;
    doc.text(footerText, pageWidth / 2, y, { align: 'center', maxWidth: contentWidth });
  }

  const filePrefix = customerOnly ? `Cotizacion-Cliente-${quote.quoteNumber}` : quote.quoteNumber;
  doc.save(`${sanitizeFilename(filePrefix)}.pdf`);
}

/**
 * Generates and downloads a customer-facing invoice PDF for a production batch.
 */
export function downloadInvoicePdf(
  batch: ProductionBatch,
  businessName: string,
  currency: CurrencyCode
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const rightX = pageWidth - margin;

  const isPaid = batch.paymentStatus === 'pagado';
  const saleAmount = batch.salePrice || 0;
  const invoiceNum = batch.invoiceNumber || 'SIN-NUM';

  // Top accent bar
  doc.setFillColor(...BRAND_RGB);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header left
  let y = 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...SLATE_900);
  doc.text(businessName || 'Mi Repostería', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_600);
  doc.text('Repostería artesanal · Producción por libra', margin, y + 6.5);

  // Header right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_400);
  doc.text('FACTURA', rightX, y - 1, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...SLATE_900);
  doc.text(invoiceNum, rightX, y + 5.5, { align: 'right' });

  doc.setFont('courier', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_600);
  doc.text(formatDateShort(batch.productionDate), rightX, y + 11, { align: 'right' });

  // Divider
  y += 18;
  doc.setDrawColor(...BORDER_RGB);
  doc.setLineWidth(0.4);
  doc.line(margin, y, rightX, y);

  // Customer & Status
  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_400);
  doc.text('CLIENTE / PEDIDO', margin, y);
  doc.text('ESTADO DE PAGO', rightX, y, { align: 'right' });

  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_900);
  doc.text(batch.customerOrOrder || 'Cliente de mostrador', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  if (isPaid) {
    doc.setTextColor(...BRAND_RGB);
    doc.text('PAGADO', rightX, y, { align: 'right' });
  } else {
    doc.setTextColor(180, 83, 9);
    doc.text('PENDIENTE DE PAGO', rightX, y, { align: 'right' });
  }

  // Table header
  y += 14;
  const colWeightX = rightX - 48;
  doc.setFillColor(...HEADER_BG);
  doc.setDrawColor(...BORDER_RGB);
  doc.rect(margin, y, contentWidth, 9.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_600);
  doc.text('DESCRIPCIÓN', margin + 4, y + 6.2);
  doc.text('PESO', colWeightX, y + 6.2, { align: 'right' });
  doc.text('IMPORTE', rightX - 4, y + 6.2, { align: 'right' });

  // Item row
  y += 9.5;
  const descMaxWidth = colWeightX - margin - 26;
  const noteLines = batch.notes ? doc.splitTextToSize(batch.notes, descMaxWidth) as string[] : [];
  const rowHeight = 16 + noteLines.length * 4.5 + (batch.notes ? 2 : 0);

  doc.rect(margin, y, contentWidth, rowHeight, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...SLATE_900);
  doc.text(batch.recipeName, margin + 4, y + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_600);
  doc.text(`Sabor: ${batch.flavor}`, margin + 4, y + 12);

  if (noteLines.length > 0) {
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_400);
    doc.text(noteLines, margin + 4, y + 17.5);
  }

  doc.setFont('courier', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_600);
  doc.text(formatPounds(batch.pounds), colWeightX, y + 7.2, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text(pdfText(formatMoney(saleAmount, currency)), rightX - 4, y + 7.2, { align: 'right' });

  y += rowHeight;

  // Total
  y += 12;
  doc.setDrawColor(...BORDER_RGB);
  doc.line(margin, y, rightX, y);
  y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_600);
  doc.text('Total', margin, y);

  doc.setFont('courier', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...SLATE_900);
  doc.text(pdfText(formatMoney(saleAmount, currency)), rightX, y + 0.5, { align: 'right' });

  // Footer
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_400);
  doc.text(
    'Comprobante generado automáticamente desde Cuadra · Gracias por tu pedido.',
    pageWidth / 2,
    y,
    { align: 'center', maxWidth: contentWidth }
  );

  doc.save(`${sanitizeFilename(invoiceNum)}.pdf`);
}
