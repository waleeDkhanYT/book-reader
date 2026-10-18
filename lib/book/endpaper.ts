import * as THREE from 'three';

export interface EndpaperOptions {
  title?: string;
  numPages: number;
  aspect: number;
}

/**
 * Safely draws a rounded rectangle on a 2D canvas context across all browser engines.
 * Falls back to standard bezier arcs if ctx.roundRect is not implemented.
 */
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  const r = Math.min(radius, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
}

/**
 * Safely sets letter spacing on a Canvas 2D context without throwing if unsupported.
 */
function setLetterSpacing(ctx: CanvasRenderingContext2D, spacing: string): void {
  try {
    (ctx as unknown as { letterSpacing: string }).letterSpacing = spacing;
  } catch {
    // Unsupported in older browsers or environments; safely ignore
  }
}

/**
 * Creates a high-resolution, pixel-perfect front endpaper texture.
 * Fills the inside front cover (left side of spread 0) with project details,
 * creator attribution "Muhammad Waleed Khan", document metadata, and reading tips.
 */
export function createFrontEndpaperTexture(options: EndpaperOptions): THREE.CanvasTexture {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return new THREE.Texture() as unknown as THREE.CanvasTexture;
  }

  const { title = 'PDF Document', numPages = 1, aspect = 0.75 } = options;
  const safeAspect = aspect > 0 ? aspect : 0.75;

  const w = 1024;
  const h = Math.round(w / safeAspect);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  try {
    // 1. Warm cream paper background with subtle radial gradient
    const bgGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, h * 0.8);
    bgGrad.addColorStop(0, '#FAF7F0');
    bgGrad.addColorStop(0.7, '#F5EFE4');
    bgGrad.addColorStop(1, '#EDE4D5');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Spine shading along right edge (since this is the LEFT page at spread 0)
    const spineGrad = ctx.createLinearGradient(w - 60, 0, w, 0);
    spineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    spineGrad.addColorStop(1, 'rgba(40, 30, 20, 0.08)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(w - 60, 0, 60, h);

    // 3. Ornate Double Bookplate Border
    const pad = 44;
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    const innerPad = pad + 12;
    ctx.strokeStyle = '#C4B29E';
    ctx.lineWidth = 1;
    ctx.strokeRect(innerPad, innerPad, w - innerPad * 2, h - innerPad * 2);

    // Corner flourishes
    const corners = [
      [pad, pad],
      [w - pad, pad],
      [pad, h - pad],
      [w - pad, h - pad],
    ];
    ctx.fillStyle = '#8B5E3C';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Header Badge / Crest ("LEAF · EX LIBRIS")
    const crestY = pad + 90;
    ctx.save();
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, crestY, 36, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#D4C2B0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w / 2, crestY, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Leaf icon inside crest
    ctx.fillStyle = '#8B5E3C';
    ctx.beginPath();
    ctx.moveTo(w / 2, crestY - 18);
    ctx.quadraticCurveTo(w / 2 + 18, crestY, w / 2, crestY + 18);
    ctx.quadraticCurveTo(w / 2 - 18, crestY, w / 2, crestY - 18);
    ctx.fill();

    ctx.strokeStyle = '#FAF7F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w / 2, crestY - 14);
    ctx.lineTo(w / 2, crestY + 14);
    ctx.stroke();
    ctx.restore();

    // 5. Project Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#786655';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '5px');
    ctx.fillText('EX LIBRIS · 3D VIEWER', w / 2, crestY + 68);

    ctx.fillStyle = '#261C14';
    ctx.font = 'normal 56px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '8px');
    ctx.fillText('LEAF', w / 2, crestY + 120);

    ctx.fillStyle = '#8B5E3C';
    ctx.font = 'italic 18px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('Realistic 3D Document Reader', w / 2, crestY + 162);

    // Ornamental Divider
    const divY = crestY + 196;
    ctx.strokeStyle = '#C4B29E';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 140, divY);
    ctx.lineTo(w / 2 + 140, divY);
    ctx.stroke();

    ctx.fillStyle = '#8B5E3C';
    ctx.font = '16px serif';
    ctx.fillText('◆', w / 2, divY);

    // 6. Creator Attribution Section (Muhammad Waleed Khan)
    const authorY = divY + 64;
    ctx.fillStyle = '#8A7765';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '3px');
    ctx.fillText('DESIGNED & ENGINEERED BY', w / 2, authorY);

    ctx.fillStyle = '#221912';
    ctx.font = 'bold 36px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('Muhammad Waleed Khan', w / 2, authorY + 44);

    // 7. Document Info Card
    const cardW = w - 180;
    const cardH = 130;
    const cardX = (w - cardW) / 2;
    const cardY = authorY + 104;

    ctx.fillStyle = 'rgba(235, 227, 215, 0.7)';
    ctx.strokeStyle = '#D8CBBF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    // Document details inside card
    ctx.fillStyle = '#8B5E3C';
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('CURRENT DOCUMENT', w / 2, cardY + 28);

    // Clean filename/title
    let displayTitle = title;
    if (displayTitle.length > 38) {
      displayTitle = displayTitle.substring(0, 35) + '...';
    }
    ctx.fillStyle = '#221912';
    ctx.font = '600 20px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '1px');
    ctx.fillText(displayTitle, w / 2, cardY + 62);

    ctx.fillStyle = '#6E5F52';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '1px');
    ctx.fillText(`${numPages} Pages · Pure Client-Side WebAssembly`, w / 2, cardY + 95);

    // 8. Reading Gestures & Tips
    const tipsY = cardY + cardH + 40;
    ctx.fillStyle = '#7A6B5C';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('READING CONTROLS', w / 2, tipsY);

    const tips = [
      '• Touch & drag anywhere on page to curl from that point',
      '• Keyboard Arrow Keys (← / →) or Spacebar to turn',
      '• Press "T" for text selection · Press "F" for fullscreen',
    ];

    ctx.font = '14px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#4A3D31';
    setLetterSpacing(ctx, '0.5px');
    tips.forEach((tip, idx) => {
      ctx.fillText(tip, w / 2, tipsY + 34 + idx * 26);
    });

    // 9. Footer Guarantee
    const footerY = h - pad - 40;
    ctx.fillStyle = '#9C8C7D';
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '1.5px');
    ctx.fillText('100% PRIVATE · ZERO SERVER UPLOADS', w / 2, footerY);
  } catch (err) {
    // If complex canvas rendering encounters an issue, maintain clean fallback background
    console.warn('[Endpaper] Fallback rendering used for front endpaper:', err);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, w - 88, h - 88);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/**
 * Creates a high-resolution, pixel-perfect back endpaper texture.
 * Shown on the right side of the final spread (or blank final leaf back),
 * featuring "The End", credits to Muhammad Waleed Khan, and reading completion note.
 */
export function createBackEndpaperTexture(options: EndpaperOptions): THREE.CanvasTexture {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return new THREE.Texture() as unknown as THREE.CanvasTexture;
  }

  const { title = 'PDF Document', numPages = 1, aspect = 0.75 } = options;
  const safeAspect = aspect > 0 ? aspect : 0.75;

  const w = 1024;
  const h = Math.round(w / safeAspect);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  try {
    // 1. Warm cream paper background
    const bgGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, h * 0.8);
    bgGrad.addColorStop(0, '#FAF7F0');
    bgGrad.addColorStop(0.7, '#F5EFE4');
    bgGrad.addColorStop(1, '#EDE4D5');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Spine shading along LEFT edge (since this is the RIGHT page at the end of the book)
    const spineGrad = ctx.createLinearGradient(0, 0, 60, 0);
    spineGrad.addColorStop(0, 'rgba(40, 30, 20, 0.08)');
    spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 60, h);

    // 3. Ornate Double Bookplate Border
    const pad = 44;
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    const innerPad = pad + 12;
    ctx.strokeStyle = '#C4B29E';
    ctx.lineWidth = 1;
    ctx.strokeRect(innerPad, innerPad, w - innerPad * 2, h - innerPad * 2);

    const corners = [
      [pad, pad],
      [w - pad, pad],
      [pad, h - pad],
      [w - pad, h - pad],
    ];
    ctx.fillStyle = '#8B5E3C';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Header Badge / "FINIS"
    const crestY = pad + 110;
    ctx.save();
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, crestY, 36, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#D4C2B0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w / 2, crestY, 42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#8B5E3C';
    ctx.font = 'bold 15px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINIS', w / 2, crestY);
    ctx.restore();

    // 5. "THE END" Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#261C14';
    ctx.font = 'normal 56px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '8px');
    ctx.fillText('THE END', w / 2, crestY + 90);

    ctx.fillStyle = '#8B5E3C';
    ctx.font = 'italic 18px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('You have reached the end of this book', w / 2, crestY + 140);

    // Ornamental Divider
    const divY = crestY + 180;
    ctx.strokeStyle = '#C4B29E';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 140, divY);
    ctx.lineTo(w / 2 + 140, divY);
    ctx.stroke();

    ctx.fillStyle = '#8B5E3C';
    ctx.font = '16px serif';
    ctx.fillText('◆', w / 2, divY);

    // 6. Creator Attribution Section
    const authorY = divY + 64;
    ctx.fillStyle = '#8A7765';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '3px');
    ctx.fillText('LEAF 3D BOOK READER · BUILT BY', w / 2, authorY);

    ctx.fillStyle = '#221912';
    ctx.font = 'bold 36px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('Muhammad Waleed Khan', w / 2, authorY + 44);

    // 7. Completion Summary Card
    const cardW = w - 180;
    const cardH = 130;
    const cardX = (w - cardW) / 2;
    const cardY = authorY + 104;

    ctx.fillStyle = 'rgba(235, 227, 215, 0.7)';
    ctx.strokeStyle = '#D8CBBF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8B5E3C';
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('READING SUMMARY', w / 2, cardY + 28);

    let displayTitle = title;
    if (displayTitle.length > 38) {
      displayTitle = displayTitle.substring(0, 35) + '...';
    }
    ctx.fillStyle = '#221912';
    ctx.font = '600 20px Georgia, "Times New Roman", serif';
    setLetterSpacing(ctx, '1px');
    ctx.fillText(displayTitle, w / 2, cardY + 62);

    ctx.fillStyle = '#2E7D32';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '1px');
    ctx.fillText(`✓ Completed ${numPages} of ${numPages} Pages`, w / 2, cardY + 95);

    // 8. Next Steps / Navigation
    const tipsY = cardY + cardH + 40;
    ctx.fillStyle = '#7A6B5C';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '2px');
    ctx.fillText('WHAT WOULD YOU LIKE TO DO NEXT?', w / 2, tipsY);

    const tips = [
      '• Turn backward with ← Arrow or drag left to review',
      '• Click "Open another PDF" in the toolbar to load a new book',
      '• Your current file remains private in local RAM',
    ];

    ctx.font = '14px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#4A3D31';
    setLetterSpacing(ctx, '0.5px');
    tips.forEach((tip, idx) => {
      ctx.fillText(tip, w / 2, tipsY + 34 + idx * 26);
    });

    // 9. Footer Guarantee
    const footerY = h - pad - 40;
    ctx.fillStyle = '#9C8C7D';
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    setLetterSpacing(ctx, '1.5px');
    ctx.fillText(`MUHAMMAD WALEED KHAN © ${new Date().getFullYear()} · ALL RIGHTS RESERVED`, w / 2, footerY);
  } catch (err) {
    console.warn('[Endpaper] Fallback rendering used for back endpaper:', err);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8B5E3C';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, w - 88, h - 88);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}
