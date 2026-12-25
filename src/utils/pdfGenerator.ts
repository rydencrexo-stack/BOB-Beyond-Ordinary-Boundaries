// src/utils/pdfGenerator.ts
import { jsPDF } from 'jspdf';
import { fetchPrivateMediaDataUrl } from '../services/api.ts';
import type {
  HumanRecord,
  ReportCategory,
  ReportOptions,
  VehicleRecord,
} from '../types/index.ts';
import { formatDateTime, formatIsoDate, reportTypeLabel } from './format.ts';

export interface PdfGenerationInput {
  title: string;
  description?: string | null;
  reportType: ReportCategory;
  workspaceName: string;
  generatedByEmail: string;
  generatedAt: string;
  options: ReportOptions;
  humans: HumanRecord[];
  vehicles: VehicleRecord[];
  onProgress?: (message: string) => void;
}

const PAGE_W = 210; // A4 mm
const PAGE_H = 297;
const MARGIN = 18;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_H - 20;

const INK = [17, 17, 20] as const;
const MUTED = [100, 100, 110] as const;
const LIGHT = [150, 150, 160] as const;
const RULE = [220, 220, 225] as const;
const SOFT_BG = [245, 245, 247] as const;

async function getImageDimensions(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 4, h: img.naturalHeight || 3 });
    img.onerror = () => resolve({ w: 4, h: 3 });
    img.src = dataUrl;
  });
}

async function normalizeImageForPdf(
  dataUrl: string,
  format: 'JPEG' | 'PNG' | 'WEBP',
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG'; w: number; h: number } | null> {
  // jsPDF handles JPEG/PNG reliably; convert WebP to JPEG via canvas
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      // Downscale very large images to keep PDF memory-safe for large reports
      const maxDim = 1000;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const targetW = Math.max(1, Math.round(natW * scale));
      const targetH = Math.max(1, Math.round(natH * scale));

      if (format !== 'WEBP' && scale === 1) {
        resolve({ dataUrl, format, w: natW, h: natH });
        return;
      }

      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, format: format === 'PNG' ? 'PNG' : 'JPEG', w: natW, h: natH });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve({ dataUrl: outUrl, format: 'JPEG', w: targetW, h: targetH });
      } catch {
        resolve({ dataUrl, format: format === 'PNG' ? 'PNG' : 'JPEG', w: natW, h: natH });
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawBobMonogram(doc: jsPDF, x: number, y: number, size: number) {
  doc.setFillColor(17, 17, 20);
  doc.roundedRect(x, y, size, size, 2, 2, 'F');
  doc.setTextColor(250, 250, 250);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size * 1.9);
  doc.text('B', x + size / 2, y + size * 0.72, { align: 'center' });
}

function sanitizeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'bob-report'
  );
}

export async function generateAndDownloadPdf(input: PdfGenerationInput): Promise<void> {
  const {
    title,
    description,
    reportType,
    workspaceName,
    generatedByEmail,
    generatedAt,
    options,
    humans,
    vehicles,
    onProgress,
  } = input;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  let y = MARGIN;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN + 8;
    }
  };

  const drawKeyValue = (label: string, value: string | number | null | undefined, colX: number, colW: number, curY: number): number => {
    const valStr = value !== null && value !== undefined && String(value).trim().length > 0 ? String(value) : '—';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), colX, curY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(valStr, colW) as string[];
    doc.text(lines, colX, curY + 4.2);
    return curY + 4.2 + lines.length * 4.1 + 2.5;
  };

  const drawWrappedSection = (label: string, content: string | null | undefined) => {
    if (!content || !content.trim()) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(content.trim(), CONTENT_W - 6) as string[];
    const boxHeight = Math.max(12, lines.length * 4.2 + 8);
    ensureSpace(boxHeight + 4);

    doc.setFillColor(...SOFT_BG);
    doc.rect(MARGIN, y, CONTENT_W, boxHeight, 'F');
    doc.setDrawColor(...RULE);
    doc.rect(MARGIN, y, CONTENT_W, boxHeight, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), MARGIN + 3, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(lines, MARGIN + 3, y + 9);
    y += boxHeight + 4;
  };

  // ==================== COVER PAGE ====================
  drawBobMonogram(doc, MARGIN, 24, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text('BOB', MARGIN + 19, 30.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text('Beyond Ordinary Boundaries', MARGIN + 19, 35.5);

  doc.setDrawColor(...INK);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, 48, PAGE_W - MARGIN, 48);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text('INTELLIGENCE DATABASE REPORT', MARGIN, 72);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...INK);
  const titleLines = doc.splitTextToSize(title, CONTENT_W) as string[];
  doc.text(titleLines, MARGIN, 84);
  let coverY = 84 + titleLines.length * 10.5 + 4;

  if (description && description.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    const descLines = doc.splitTextToSize(description.trim(), CONTENT_W) as string[];
    doc.text(descLines, MARGIN, coverY);
    coverY += descLines.length * 5.8 + 10;
  } else {
    coverY += 10;
  }

  // Cover Metrics Box
  const metricsY = Math.max(coverY + 8, 138);
  doc.setFillColor(...SOFT_BG);
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN, metricsY, CONTENT_W, 34, 'FD');

  const third = CONTENT_W / 3;
  const stats = [
    { label: 'HUMAN RECORDS', val: String(humans.length) },
    { label: 'VEHICLE RECORDS', val: String(vehicles.length) },
    { label: 'TOTAL RECORDS', val: String(humans.length + vehicles.length) },
  ];
  stats.forEach((s, i) => {
    const sx = MARGIN + i * third + 6;
    if (i > 0) {
      doc.setDrawColor(...RULE);
      doc.line(MARGIN + i * third, metricsY + 6, MARGIN + i * third, metricsY + 28);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(s.label, sx, metricsY + 11);
    doc.setFont('courier', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...INK);
    doc.text(s.val, sx, metricsY + 24);
  });

  // Cover Metadata Block
  let metaY = metricsY + 52;
  doc.setDrawColor(...RULE);
  doc.line(MARGIN, metaY - 6, PAGE_W - MARGIN, metaY - 6);
  const metaRows: Array<[string, string]> = [
    ['Report Category', reportTypeLabel(reportType)],
    ['Workspace', workspaceName],
    ['Generated By', generatedByEmail],
    ['Generated Date', formatDateTime(generatedAt)],
    ['Photographs Included', options.includePhotographs ? 'Yes' : 'No'],
  ];
  metaRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(k, MARGIN, metaY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(v, MARGIN + 54, metaY);
    metaY += 8;
  });

  // Cover Confidentiality Footer
  doc.setDrawColor(...RULE);
  doc.line(MARGIN, PAGE_H - 36, PAGE_W - MARGIN, PAGE_H - 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...INK);
  doc.text('CONFIDENTIAL — AUTHORIZED USE ONLY', MARGIN, PAGE_H - 29);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  const confText = doc.splitTextToSize(
    'This report contains structured records managed within BOB (Beyond Ordinary Boundaries). Unauthorized reproduction, distribution, or disclosure is prohibited.',
    CONTENT_W,
  ) as string[];
  doc.text(confText, MARGIN, PAGE_H - 24);

  // ==================== HUMAN RECORDS SECTION ====================
  if (humans.length > 0) {
    doc.addPage();
    y = MARGIN + 8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(`Human Records (${humans.length})`, MARGIN, y);
    y += 4;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 8;

    for (let idx = 0; idx < humans.length; idx++) {
      const h = humans[idx];
      onProgress?.(`Processing human record ${idx + 1} of ${humans.length}...`);
      ensureSpace(64);

      // Record header bar
      doc.setFillColor(...SOFT_BG);
      doc.rect(MARGIN, y, CONTENT_W, 13, 'F');
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.35);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...INK);
      doc.text(`${idx + 1}. ${h.fullName}`, MARGIN + 3, y + 6.5);

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      const headerRight = options.includeVerificationStatus
        ? `${h.recordCode}  |  ${h.verificationStatus}`
        : h.recordCode;
      doc.text(headerRight, PAGE_W - MARGIN - 3, y + 6.5, { align: 'right' });

      if (options.includeCreationDates) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...LIGHT);
        doc.text(
          `Added ${formatDateTime(h.createdAt)} · Updated ${formatDateTime(h.updatedAt)}`,
          MARGIN + 3,
          y + 11,
        );
      }
      y += 17;

      // Primary photo + Basic grid
      const halfW = (CONTENT_W - 6) / 2;
      let textStartX = MARGIN;
      let textAreaW = CONTENT_W;
      let photoBottomY = y;

      if (options.includePhotographs && h.images && h.images.length > 0) {
        const primary = h.images[0];
        const fetched = await fetchPrivateMediaDataUrl('human', primary.id);
        if (fetched) {
          const norm = await normalizeImageForPdf(fetched.dataUrl, fetched.format);
          if (norm) {
            const boxW = 36;
            const boxH = 42;
            const ratio = Math.min(boxW / norm.w, boxH / norm.h);
            const drawW = norm.w * ratio;
            const drawH = norm.h * ratio;
            doc.setDrawColor(...RULE);
            doc.rect(MARGIN, y, boxW, boxH, 'S');
            doc.addImage(
              norm.dataUrl,
              norm.format,
              MARGIN + (boxW - drawW) / 2,
              y + (boxH - drawH) / 2,
              drawW,
              drawH,
            );
            textStartX = MARGIN + boxW + 6;
            textAreaW = CONTENT_W - boxW - 6;
            photoBottomY = y + boxH + 4;
          }
        }
      }

      const colW = (textAreaW - 4) / 2;
      let cy1 = y;
      let cy2 = y;

      cy1 = drawKeyValue('Record ID', h.recordCode, textStartX, colW, cy1);
      cy2 = drawKeyValue('Date of Birth', h.dateOfBirth ? formatIsoDate(h.dateOfBirth) : null, textStartX + colW + 4, colW, cy2);

      if (options.includeCompleteDetails) {
        cy1 = drawKeyValue('Gender', h.gender, textStartX, colW, cy1);
        cy2 = drawKeyValue('Nationality', h.nationality, textStartX + colW + 4, colW, cy2);
        cy1 = drawKeyValue('Profession', h.profession, textStartX, colW, cy1);
        cy2 = drawKeyValue('Lawful Basis', h.lawfulBasis, textStartX + colW + 4, colW, cy2);
        if (h.phoneNumbers && h.phoneNumbers.length > 0) {
          cy1 = drawKeyValue('Phone Numbers', h.phoneNumbers.join(', '), textStartX, colW, cy1);
        }
        if (h.emailAddresses && h.emailAddresses.length > 0) {
          cy2 = drawKeyValue('Email Addresses', h.emailAddresses.join(', '), textStartX + colW + 4, colW, cy2);
        }
        if (h.investigationId) {
          cy1 = drawKeyValue('Investigation Ref', h.investigationId, textStartX, colW, cy1);
        }
      }
      if (options.includeVerificationStatus) {
        cy2 = drawKeyValue('Verification Status', h.verificationStatus, textStartX + colW + 4, colW, cy2);
      }

      y = Math.max(cy1, cy2, photoBottomY) + 2;

      if (options.includePhysicalDescriptions) {
        const hasPhys =
          h.height || h.build || h.hairColour || h.eyeColour || h.distinguishingFeatures || h.otherPhysicalDescription;
        if (hasPhys) {
          ensureSpace(26);
          let p1 = y;
          let p2 = y;
          p1 = drawKeyValue('Height', h.height, MARGIN, halfW, p1);
          p2 = drawKeyValue('Build', h.build, MARGIN + halfW + 6, halfW, p2);
          p1 = drawKeyValue('Hair Colour', h.hairColour, MARGIN, halfW, p1);
          p2 = drawKeyValue('Eye Colour', h.eyeColour, MARGIN + halfW + 6, halfW, p2);
          y = Math.max(p1, p2);
          if (h.distinguishingFeatures) {
            drawWrappedSection('Distinguishing Features', h.distinguishingFeatures);
          }
          if (h.otherPhysicalDescription) {
            drawWrappedSection('Other Physical Description', h.otherPhysicalDescription);
          }
        }
      }

      if (options.includeSourceInformation && h.sourceInformation) {
        drawWrappedSection('Source of Information', h.sourceInformation);
      }
      if (options.includeNotes && h.notes) {
        drawWrappedSection('Notes', h.notes);
      }

      // Additional gallery photos
      if (options.includePhotographs && h.images && h.images.length > 1) {
        const extraImgs = h.images.slice(1, 7);
        const slotW = (CONTENT_W - 8) / 3;
        const slotH = 34;
        ensureSpace(slotH + 12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text('ADDITIONAL PHOTOGRAPHS', MARGIN, y + 3);
        y += 5;
        let col = 0;
        for (const imgMeta of extraImgs) {
          if (col === 3) {
            col = 0;
            y += slotH + 8;
            ensureSpace(slotH + 10);
          }
          const fetched = await fetchPrivateMediaDataUrl('human', imgMeta.id);
          if (fetched) {
            const norm = await normalizeImageForPdf(fetched.dataUrl, fetched.format);
            if (norm) {
              const x = MARGIN + col * (slotW + 4);
              const ratio = Math.min(slotW / norm.w, slotH / norm.h);
              const dw = norm.w * ratio;
              const dh = norm.h * ratio;
              doc.setDrawColor(...RULE);
              doc.rect(x, y, slotW, slotH, 'S');
              doc.addImage(norm.dataUrl, norm.format, x + (slotW - dw) / 2, y + (slotH - dh) / 2, dw, dh);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(7);
              doc.setTextColor(...MUTED);
              doc.text(imgMeta.imageType, x, y + slotH + 3.5);
              col += 1;
            }
          }
        }
        if (col > 0) y += slotH + 9;
      }

      y += 6;
    }
  }

  // ==================== VEHICLE RECORDS SECTION ====================
  if (vehicles.length > 0) {
    doc.addPage();
    y = MARGIN + 8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(`Vehicle Records (${vehicles.length})`, MARGIN, y);
    y += 4;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 8;

    for (let idx = 0; idx < vehicles.length; idx++) {
      const v = vehicles[idx];
      onProgress?.(`Processing vehicle record ${idx + 1} of ${vehicles.length}...`);
      ensureSpace(64);

      doc.setFillColor(...SOFT_BG);
      doc.rect(MARGIN, y, CONTENT_W, 13, 'F');
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.35);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...INK);
      const vTitle = `${idx + 1}. ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ''}`;
      doc.text(vTitle, MARGIN + 3, y + 6.5);

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      const vRight = options.includeVerificationStatus
        ? `${v.recordCode}  |  ${v.verificationStatus}`
        : v.recordCode;
      doc.text(vRight, PAGE_W - MARGIN - 3, y + 6.5, { align: 'right' });

      if (options.includeCreationDates) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...LIGHT);
        doc.text(
          `Added ${formatDateTime(v.createdAt)} · Updated ${formatDateTime(v.updatedAt)}`,
          MARGIN + 3,
          y + 11,
        );
      }
      y += 17;

      const colW = (CONTENT_W - 6) / 3;
      let c1 = y;
      let c2 = y;
      let c3 = y;

      c1 = drawKeyValue('Record ID', v.recordCode, MARGIN, colW, c1);
      c2 = drawKeyValue('Manufacturer', v.manufacturer, MARGIN + colW + 3, colW, c2);
      c3 = drawKeyValue('Year', v.manufacturingYear, MARGIN + (colW + 3) * 2, colW, c3);

      c1 = drawKeyValue('Registration Number', v.registrationNumber, MARGIN, colW, c1);
      c2 = drawKeyValue('Registration State', v.registrationState, MARGIN + colW + 3, colW, c2);
      c3 = drawKeyValue('Colour', v.colour, MARGIN + (colW + 3) * 2, colW, c3);

      if (options.includeCompleteDetails) {
        c1 = drawKeyValue('Vehicle Type', v.vehicleType, MARGIN, colW, c1);
        c2 = drawKeyValue('Body Type', v.bodyType, MARGIN + colW + 3, colW, c2);
        c3 = drawKeyValue('Lawful Basis', v.lawfulBasis, MARGIN + (colW + 3) * 2, colW, c3);
        if (v.investigationId) {
          c1 = drawKeyValue('Investigation Ref', v.investigationId, MARGIN, colW, c1);
        }
      }
      if (options.includeVerificationStatus) {
        c2 = drawKeyValue('Verification Status', v.verificationStatus, MARGIN + colW + 3, colW, c2);
      }

      y = Math.max(c1, c2, c3) + 2;

      if (options.includeVehicleDescriptions) {
        if (v.distinguishingFeatures) {
          drawWrappedSection('Distinguishing Features', v.distinguishingFeatures);
        }
        if (v.modifications) {
          drawWrappedSection('Modifications', v.modifications);
        }
        if (v.description) {
          drawWrappedSection('Vehicle Description', v.description);
        }
      }

      if (options.includeSourceInformation && v.sourceInformation) {
        drawWrappedSection('Source of Information', v.sourceInformation);
      }
      if (options.includeNotes && v.notes) {
        drawWrappedSection('Notes', v.notes);
      }

      // Vehicle Photographs Grid
      if (options.includePhotographs && v.images && v.images.length > 0) {
        const imgs = v.images.slice(0, 9);
        const slotW = (CONTENT_W - 8) / 3;
        const slotH = 34;
        ensureSpace(slotH + 12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text('VEHICLE PHOTOGRAPHS', MARGIN, y + 3);
        y += 5;

        let col = 0;
        for (const imgMeta of imgs) {
          if (col === 3) {
            col = 0;
            y += slotH + 8;
            ensureSpace(slotH + 10);
          }
          const fetched = await fetchPrivateMediaDataUrl('vehicle', imgMeta.id);
          if (fetched) {
            const norm = await normalizeImageForPdf(fetched.dataUrl, fetched.format);
            if (norm) {
              const dims = norm.w && norm.h ? norm : await getImageDimensions(norm.dataUrl);
              const x = MARGIN + col * (slotW + 4);
              const ratio = Math.min(slotW / dims.w, slotH / dims.h);
              const dw = dims.w * ratio;
              const dh = dims.h * ratio;
              doc.setDrawColor(...RULE);
              doc.rect(x, y, slotW, slotH, 'S');
              doc.addImage(norm.dataUrl, norm.format, x + (slotW - dw) / 2, y + (slotH - dh) / 2, dw, dh);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(7);
              doc.setTextColor(...MUTED);
              doc.text(imgMeta.imageType, x, y + slotH + 3.5);
              col += 1;
            }
          }
        }
        if (col > 0) y += slotH + 9;
      }

      y += 6;
    }
  }

  // ==================== FINAL SUMMARY PAGE ====================
  doc.addPage();
  y = MARGIN + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text('Report Summary & Confidentiality Notice', MARGIN, y);
  y += 4;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 12;

  doc.setFillColor(...SOFT_BG);
  doc.setDrawColor(...RULE);
  doc.rect(MARGIN, y, CONTENT_W, 44, 'FD');

  let sy = y + 9;
  const summaryPairs: Array<[string, string]> = [
    ['Report Title', title],
    ['Category', reportTypeLabel(reportType)],
    ['Human Records Included', String(humans.length)],
    ['Vehicle Records Included', String(vehicles.length)],
    ['Total Records Included', String(humans.length + vehicles.length)],
  ];
  summaryPairs.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(k, MARGIN + 6, sy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(v, MARGIN + 64, sy);
    sy += 7;
  });

  y += 58;
  drawKeyValue('Workspace', workspaceName, MARGIN, CONTENT_W / 2, y);
  const nextY = drawKeyValue('Generated By', generatedByEmail, MARGIN + CONTENT_W / 2, CONTENT_W / 2, y);
  y = nextY + 2;
  y = drawKeyValue('Generation Timestamp', formatDateTime(generatedAt), MARGIN, CONTENT_W, y);

  y += 12;
  doc.setDrawColor(...RULE);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text('Confidentiality & Data Handling Notice', MARGIN, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const notice = doc.splitTextToSize(
    'This document was exported from BOB (Beyond Ordinary Boundaries) by an authorized workspace member. All records herein were manually entered under documented lawful bases. Handle, store, and share this file strictly in accordance with applicable privacy laws, organizational retention policies, and authorized investigative mandates.',
    CONTENT_W,
  ) as string[];
  doc.text(notice, MARGIN, y);

  // ==================== RUNNING HEADERS & FOOTERS ====================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text('BOB — Beyond Ordinary Boundaries', MARGIN, 11);
      doc.setFont('helvetica', 'normal');
      doc.text(title.slice(0, 60), PAGE_W - MARGIN, 11, { align: 'right' });
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, 13.5, PAGE_W - MARGIN, 13.5);
    }

    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, PAGE_H - 13, PAGE_W - MARGIN, PAGE_H - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...LIGHT);
    doc.text(`Confidential · ${workspaceName}`, MARGIN, PAGE_H - 8.5);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 8.5, { align: 'right' });
  }

  onProgress?.('Downloading PDF...');
  const filename = `${sanitizeFileSlug(title)}-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}
