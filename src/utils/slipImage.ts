export interface SlipCandidateDetails {
  candidateName?: string;
  fatherName?: string;
  qualificationLabel?: string;
  streamLabel?: string;
  otherDetails?: string;
  experienceLabel?: string;
}

export interface SlipDetailRow {
  label: string;
  value: string;
}

export interface SlipImageOptions {
  instituteName: string;
  eventName: string;
  eventDate: string;
  registrationId: string;
  details?: SlipCandidateDetails;
}

// =====================================================================
// रजिस्ट्रेशन स्लिप PNG जेनरेटर (src/utils/slipImage.ts)
// बिना सर्वर या बाहरी लाइब्रेरी के, सीधे ब्राउज़र Canvas पर हाई-क्वालिटी
// (2x retina) स्लिप बनाकर मोबाइल/कंप्यूटर पर PNG फ़ाइल डाउनलोड कराता है।
// =====================================================================

// स्लिप के लिए सुरक्षित PNG फ़ाइल नाम बनाता है (जैसे Mega-Job-Fair-R0001.png)
export function buildSlipFilename(registrationId: string, eventName: string): string {
  const safeEvent = String(eventName || 'Registration-Slip')
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeId = String(registrationId || 'SLIP')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '');
  const prefix = safeEvent || 'Registration-Slip';
  return safeId ? `${prefix}-${safeId}.png` : `${prefix}.png`;
}

export function formatSlipQualification(details: SlipCandidateDetails): string {
  const qual = String(details.qualificationLabel || '').trim();
  const stream = String(details.streamLabel || '').trim();
  const other = String(details.otherDetails || '').trim();
  if (!qual && !stream) return '';
  if (!stream) return qual;
  const streamPart = stream === 'Other' && other ? `Other (${other})` : stream;
  return qual ? `${qual} — ${streamPart}` : streamPart;
}

export function buildSlipDetailRows(details?: SlipCandidateDetails): SlipDetailRow[] {
  if (!details) return [];
  const rows: SlipDetailRow[] = [];
  const candidateName = String(details.candidateName || '').trim();
  const fatherName = String(details.fatherName || '').trim();
  const qualification = formatSlipQualification(details);
  const experience = String(details.experienceLabel || '').trim();

  if (candidateName) rows.push({ label: 'Candidate Name', value: candidateName });
  if (fatherName) rows.push({ label: "Father's Name", value: fatherName });
  if (qualification) rows.push({ label: 'Qualification', value: qualification });
  if (experience) rows.push({ label: 'Experience', value: experience });
  return rows;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function wrapTextLines(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
): string[] {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawHeaderEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  const s = r / 18;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(238, 240, 255, 0.90)';
  ctx.fillStyle = 'rgba(238, 240, 255, 0.92)';

  // Outer dashed circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 14.5 * s, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(238, 240, 255, 0.50)';
  ctx.lineWidth = 1.25 * s;
  ctx.setLineDash([2.5 * s, 2.5 * s]);
  ctx.stroke();
  ctx.restore();

  // Solid outer ring
  ctx.beginPath();
  ctx.arc(0, 0, 11 * s, 0, Math.PI * 2);
  ctx.lineWidth = 1.5 * s;
  ctx.stroke();

  // Subtle inner ring
  ctx.beginPath();
  ctx.arc(0, 0, 7.5 * s, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(238, 240, 255, 0.68)';
  ctx.lineWidth = 1 * s;
  ctx.stroke();

  // 8 radial ticks
  ctx.strokeStyle = 'rgba(238, 240, 255, 0.90)';
  ctx.lineWidth = 1.35 * s;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 7.5 * s, Math.sin(angle) * 7.5 * s);
    ctx.lineTo(Math.cos(angle) * 10.5 * s, Math.sin(angle) * 10.5 * s);
    ctx.stroke();
  }

  // Center 5-point star
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = (i % 2 === 0 ? 4.3 : 1.9) * s;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCalendarIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const s = size / 20;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 1.75 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Calendar frame
  drawRoundedRect(ctx, 2.5 * s, 4 * s, 15 * s, 13.5 * s, 2.5 * s);
  ctx.stroke();

  // Divider bar
  ctx.beginPath();
  ctx.moveTo(2.5 * s, 8.6 * s);
  ctx.lineTo(17.5 * s, 8.6 * s);
  // Top pins
  ctx.moveTo(6.6 * s, 2 * s);
  ctx.lineTo(6.6 * s, 5.2 * s);
  ctx.moveTo(13.4 * s, 2 * s);
  ctx.lineTo(13.4 * s, 5.2 * s);
  ctx.stroke();

  ctx.restore();
}

// नया नेवी-पर्पल ग्लो थीम वाला 900px चौड़ा (2x स्केल) स्लिप कार्ड Canvas पर बनाता है
export function renderSlipToCanvas(options: SlipImageOptions): HTMLCanvasElement {
  const width = 900;
  const cardX = 56;
  const cardW = width - cardX * 2;
  const innerX = cardX + 44;
  const innerW = cardW - 88;
  const fontFamily = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
  const isLong = options.eventName.trim().length > 26;
  const titleFontSize = isLong ? 38 : 50;
  const detailRows = buildSlipDetailRows(options.details);

  const labelColW = 210;
  const valueColW = innerW - labelColW - 64;
  const detailLineH = 28;
  const detailHeaderH = 48;

  // Measure wrapped text before sizing the final canvas
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  let titleLines = [options.eventName.trim() || 'Registration'];
  const measuredDetails = detailRows.map((row) => ({
    label: row.label,
    lines: [row.value],
    rowH: 52,
  }));

  if (measureCtx) {
    measureCtx.font = `800 ${titleFontSize}px ${fontFamily}`;
    titleLines = wrapTextLines(measureCtx, options.eventName, cardW - 96);

    measureCtx.font = `700 20px ${fontFamily}`;
    for (let i = 0; i < measuredDetails.length; i++) {
      const wrapped = wrapTextLines(measureCtx, detailRows[i].value, valueColW);
      const lines = wrapped.length > 0 ? wrapped : [''];
      measuredDetails[i].lines = lines;
      measuredDetails[i].rowH = Math.max(54, lines.length * detailLineH + 26);
    }
  }

  const titleLineHeight = isLong ? 46 : 58;
  const headerH = 178 + titleLines.length * titleLineHeight;
  const detailsTotalH =
    measuredDetails.length > 0
      ? detailHeaderH + measuredDetails.reduce((sum, r) => sum + r.rowH, 0) + 24
      : 0;
  const bodyContentH = 36 + 74 + 24 + 140 + detailsTotalH + 56;
  const height = 56 + headerH + bodyContentH + 56;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.scale(scale, scale);

  // Soft poster-inspired page backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#fffdf0');
  bgGrad.addColorStop(0.42, '#f5f3ff');
  bgGrad.addColorStop(0.74, '#eefaf4');
  bgGrad.addColorStop(1, '#fff3ec');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer card with subtle royal-purple shadow
  const cardY = 56;
  const cardH = height - 112;
  ctx.save();
  ctx.shadowColor = 'rgba(36, 7, 91, 0.16)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.strokeStyle = '#dfd6ec';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Clip header inside rounded card corners
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();

  // Further clip strictly to header area for glowing arcs
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX, cardY, cardW, headerH);
  ctx.clip();

  // Deep navy-blue to royal indigo to vibrant purple gradient header
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, '#081f4f');
  headerGrad.addColorStop(0.5, '#2b2278');
  headerGrad.addColorStop(1, '#651c98');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Soft ambient radial glows matching webpage header
  const sx = cardW / 780;
  const sy = headerH / 220;

  const glowTL = ctx.createRadialGradient(
    cardX + cardW * 0.08,
    cardY + headerH * 0.14,
    0,
    cardX + cardW * 0.08,
    cardY + headerH * 0.14,
    cardW * 0.56,
  );
  glowTL.addColorStop(0, 'rgba(7, 29, 86, 0.96)');
  glowTL.addColorStop(1, 'rgba(7, 29, 86, 0)');
  ctx.fillStyle = glowTL;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const glowR = ctx.createRadialGradient(
    cardX + cardW * 0.92,
    cardY + headerH * 0.40,
    0,
    cardX + cardW * 0.92,
    cardY + headerH * 0.40,
    cardW * 0.54,
  );
  glowR.addColorStop(0, 'rgba(157, 52, 219, 0.68)');
  glowR.addColorStop(1, 'rgba(157, 52, 219, 0)');
  ctx.fillStyle = glowR;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const glowBL = ctx.createRadialGradient(
    cardX + cardW * 0.18,
    cardY + headerH,
    0,
    cardX + cardW * 0.18,
    cardY + headerH,
    cardW * 0.44,
  );
  glowBL.addColorStop(0, 'rgba(124, 140, 255, 0.30)');
  glowBL.addColorStop(1, 'rgba(124, 140, 255, 0)');
  ctx.fillStyle = glowBL;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Subtle luminous curved rings on left side
  const drawGlowCircle = (
    cx: number,
    cy: number,
    r: number,
    fillStops: Array<[number, string]>,
    strokeColor: string,
    lineWidth: number,
    fxOffset = 0,
    fyOffset = 0,
  ) => {
    const grad = ctx.createRadialGradient(
      cx + fxOffset * r,
      cy + fyOffset * r,
      0,
      cx,
      cy,
      r,
    );
    for (const [offset, color] of fillStops) {
      grad.addColorStop(offset, color);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    if (lineWidth > 0) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  };

  drawGlowCircle(
    cardX + 14 * sx,
    cardY + 196 * sy,
    168 * sx,
    [
      [0, 'rgba(228, 224, 255, 0.24)'],
      [0.45, 'rgba(141, 132, 248, 0.09)'],
      [1, 'rgba(27, 20, 92, 0)'],
    ],
    'rgba(224, 231, 255, 0.28)',
    1.35,
    0.36,
    -0.55,
  );
  drawGlowCircle(
    cardX + 72 * sx,
    cardY + 252 * sy,
    118 * sx,
    [
      [0, 'rgba(228, 224, 255, 0.18)'],
      [0.5, 'rgba(141, 132, 248, 0.07)'],
      [1, 'rgba(27, 20, 92, 0)'],
    ],
    'rgba(224, 231, 255, 0.20)',
    1.1,
    0.32,
    -0.48,
  );
  drawGlowCircle(
    cardX + 118 * sx,
    cardY + 150 * sy,
    46 * sx,
    [
      [0, 'rgba(224, 231, 255, 0.30)'],
      [1, 'rgba(129, 140, 248, 0)'],
    ],
    '',
    0,
  );

  // Subtle luminous curved rings on right side
  drawGlowCircle(
    cardX + 712 * sx,
    cardY + 34 * sy,
    158 * sx,
    [
      [0, 'rgba(245, 194, 255, 0.28)'],
      [0.48, 'rgba(168, 85, 247, 0.11)'],
      [1, 'rgba(76, 29, 149, 0)'],
    ],
    'rgba(250, 232, 255, 0.28)',
    1.35,
    -0.45,
    -0.12,
  );
  drawGlowCircle(
    cardX + 766 * sx,
    cardY + 182 * sy,
    166 * sx,
    [
      [0, 'rgba(245, 194, 255, 0.20)'],
      [0.5, 'rgba(168, 85, 247, 0.08)'],
      [1, 'rgba(76, 29, 149, 0)'],
    ],
    'rgba(245, 208, 254, 0.18)',
    1.1,
    -0.42,
    -0.15,
  );
  ctx.beginPath();
  ctx.arc(cardX + 644 * sx, cardY + 10 * sy, 98 * sx, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(233, 213, 255, 0.14)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  drawGlowCircle(
    cardX + 614 * sx,
    cardY + 96 * sy,
    52 * sx,
    [
      [0, 'rgba(245, 208, 254, 0.28)'],
      [1, 'rgba(192, 132, 252, 0)'],
    ],
    '',
    0,
  );

  // Restore header clip
  ctx.restore();

  // Subtle divider line between header and white card body
  ctx.strokeStyle = 'rgba(43, 34, 120, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + headerH);
  ctx.lineTo(cardX + cardW, cardY + headerH);
  ctx.stroke();

  // Institute emblem + uppercase institute name centered together
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 18.5px ${fontFamily}`;
  const instText = options.instituteName.toUpperCase().trim();
  const instWidth = ctx.measureText(instText).width;
  const emblemRadius = 19;
  const instGap = 12;
  const instTotalW = emblemRadius * 2 + instGap + instWidth;
  const instStartX = width / 2 - instTotalW / 2;
  const instY = cardY + 52;

  drawHeaderEmblem(ctx, instStartX + emblemRadius, instY, emblemRadius);
  ctx.fillStyle = '#f1f0ff';
  ctx.fillText(instText, instStartX + emblemRadius * 2 + instGap, instY + 1);

  // Event title with soft drop shadow
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(8, 10, 40, 0.34)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${titleFontSize}px ${fontFamily}`;
  const titleStartY = cardY + 108;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, titleStartY + idx * titleLineHeight);
  });
  ctx.restore();

  // Translucent frosted calendar date pill matching webpage header
  const dateY = titleStartY + titleLines.length * titleLineHeight + 20;
  ctx.font = `500 19.5px ${fontFamily}`;
  const dateText = options.eventDate.trim();
  const dateTextWidth = ctx.measureText(dateText).width;
  const iconSize = 20;
  const badgeGap = 9;
  const badgePadX = 20;
  const badgeW = badgePadX * 2 + iconSize + badgeGap + dateTextWidth;
  const badgeH = 38;
  const badgeX = width / 2 - badgeW / 2;
  const badgeY = dateY - badgeH / 2;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawCalendarIcon(ctx, badgeX + badgePadX, dateY - iconSize / 2, iconSize);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fillText(dateText, badgeX + badgePadX + iconSize + badgeGap, dateY + 1);

  ctx.restore();

  // Re-apply centered text alignment after ctx.restore()
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Success banner
  const bannerY = cardY + headerH + 36;
  const bannerH = 74;
  drawRoundedRect(ctx, innerX, bannerY, innerW, bannerH, 14);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = '#0f8f3a';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0c4f24';
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillText('Registration Successful!', width / 2, bannerY + bannerH / 2 + 1);

  // Registration ID box
  const idBoxY = bannerY + bannerH + 24;
  const idBoxH = 140;
  drawRoundedRect(ctx, innerX, idBoxY, innerW, idBoxH, 18);
  ctx.fillStyle = '#f8f5fe';
  ctx.fill();
  ctx.strokeStyle = 'rgba(59, 15, 140, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#54466c';
  ctx.font = `600 19px ${fontFamily}`;
  ctx.fillText('Registration ID', width / 2, idBoxY + 42);

  ctx.fillStyle = '#3b0f8c';
  ctx.font = `800 56px ${fontFamily}`;
  ctx.fillText(options.registrationId || '', width / 2, idBoxY + 96);

  // Candidate Details section (sourced purely from client form payload — zero extra server load)
  let footerAnchorY = idBoxY + idBoxH;
  if (measuredDetails.length > 0) {
    const detailsY = idBoxY + idBoxH + 24;
    const detailsH = detailHeaderH + measuredDetails.reduce((sum, r) => sum + r.rowH, 0);

    drawRoundedRect(ctx, innerX, detailsY, innerW, detailsH, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#dfd6ec';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle header bar inside details card
    ctx.save();
    drawRoundedRect(ctx, innerX, detailsY, innerW, detailsH, 16);
    ctx.clip();
    ctx.fillStyle = '#f4effd';
    ctx.fillRect(innerX, detailsY, innerW, detailHeaderH);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3b0f8c';
    ctx.font = `700 17px ${fontFamily}`;
    ctx.fillText('CANDIDATE DETAILS', innerX + 24, detailsY + detailHeaderH / 2 + 1);

    let rowY = detailsY + detailHeaderH;
    for (let i = 0; i < measuredDetails.length; i++) {
      const row = measuredDetails[i];
      if (i > 0) {
        ctx.strokeStyle = '#ebe4f7';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerX + 24, rowY);
        ctx.lineTo(innerX + innerW - 24, rowY);
        ctx.stroke();
      }

      const firstLineCenterY = rowY + (row.rowH - (row.lines.length - 1) * detailLineH) / 2;
      ctx.fillStyle = '#54466c';
      ctx.font = `600 18.5px ${fontFamily}`;
      ctx.fillText(row.label, innerX + 24, firstLineCenterY);

      ctx.fillStyle = '#1a1236';
      ctx.font = `700 20px ${fontFamily}`;
      row.lines.forEach((line, lineIdx) => {
        ctx.fillText(line, innerX + 24 + labelColW + 16, firstLineCenterY + lineIdx * detailLineH);
      });

      rowY += row.rowH;
    }

    footerAnchorY = detailsY + detailsH;
  }

  // Subtle footer line
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6b5d82';
  ctx.font = `500 16px ${fontFamily}`;
  ctx.fillText(`${options.instituteName}  ·  ${options.eventDate}`, width / 2, footerAnchorY + 34);

  return canvas;
}

// Canvas को PNG Blob (या पुराने ब्राउज़र में Data URL) में बदलकर डाउनलोड शुरू करता है
export async function downloadRegistrationSlipPng(options: SlipImageOptions): Promise<string> {
  const filename = buildSlipFilename(options.registrationId, options.eventName);
  const canvas = renderSlipToCanvas(options);

  const triggerDownload = (href: string, revokeAfter: boolean) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revokeAfter) {
      window.setTimeout(() => URL.revokeObjectURL(href), 5000);
    }
  };

  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (blob) {
      const url = URL.createObjectURL(blob);
      triggerDownload(url, true);
      return filename;
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  triggerDownload(dataUrl, false);
  return filename;
}
