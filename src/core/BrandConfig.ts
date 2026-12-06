export const BRAND_CONFIG = {
  id: 'penguin-mart-v4',
  nameZh: '企鹅便利店',
  nameEn: 'PENGUIN MART',
  fullTitleZh: '企鹅便利店 · PENGUIN MART',
  fullTitleEn: 'PENGUIN MART · 企鹅便利店',
  branchZh: '24小时营业 · 04号分店',
  branchEn: '24H OPEN · BRANCH #04',
  clerkNameZh: '林默',
  clerkNameEn: 'Lin Mo',
  clerkCode: '#14',
  prevClerkCode: '#13',
  shiftWindow: '00:00 - 06:00',
  colors: {
    neonCyan: '#6ce6f2',
    deepNavy: '#07141c',
    penguinWhite: '#eaf7fb',
    penguinBeak: '#ffb84d',
    alertRed: '#ff6b6b',
    uvPurple: '#b066ff',
    emeraldClock: '#45ff9a',
  },
} as const;

export function getPenguinEmblemSvg(size = 28): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#07141c" stroke="#6ce6f2" stroke-width="3"/>
    <ellipse cx="32" cy="36" rx="17" ry="20" fill="#132635" stroke="#6ce6f2" stroke-width="2.2"/>
    <ellipse cx="32" cy="39" rx="11" ry="14" fill="#eaf7fb"/>
    <circle cx="26" cy="26" r="2.6" fill="#6ce6f2"/>
    <circle cx="38" cy="26" r="2.6" fill="#6ce6f2"/>
    <polygon points="32,34 26,29 38,29" fill="#ffb84d"/>
    <path d="M19 42 Q32 48 45 42" fill="none" stroke="#ff6b6b" stroke-width="3.2" stroke-linecap="round"/>
  </svg>`;
}

export function getUnfoldiaLogoSvg(size = 18): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true" class="cobrand-svg">
    <rect x="3" y="3" width="114" height="114" rx="26" fill="#1F2E8C" stroke="#7aa2ff" stroke-opacity="0.48" stroke-width="5"/>
    <g transform="translate(60 61) scale(.74) translate(-60 -60)">
      <path d="M20 12H46V68A14 14 0 0 0 74 68V38H100V68A40 40 0 0 1 20 68Z" fill="#FFFFFF"/>
      <path d="M74 12L100 38V38.8H74Z" fill="#E2532A"/>
    </g>
  </svg>`;
}

export function getCoBrandingBadgeHtml(compact = false): string {
  const iconSize = compact ? 16 : 19;
  return `<div class="cobrand-badge ${compact ? 'cobrand-compact' : ''}" role="note" aria-label="Powered by Unfoldia Studio">
    <span class="cobrand-prefix">Powered by</span>
    <span class="cobrand-item cobrand-unfoldia">
      ${getUnfoldiaLogoSvg(iconSize)}
      <span class="cobrand-word-en">Unfoldia Studio</span>
    </span>
  </div>`;
}

export function getCreatorCreditsHtml(): string {
  return `<div class="studio-credits-line">Created by Bryan Tjandra &amp; Phan Ngoc Anh · © 2026 Unfoldia Studio</div>`;
}

export function drawPenguinEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer retro-neon badge ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#081822';
  ctx.fill();
  ctx.lineWidth = Math.max(2, radius * 0.09);
  ctx.strokeStyle = '#6ce6f2';
  ctx.stroke();

  // Penguin dark silhouette
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.08, radius * 0.56, radius * 0.66, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#142a3a';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, radius * 0.05);
  ctx.strokeStyle = '#6ce6f2';
  ctx.stroke();

  // White belly
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.18, radius * 0.36, radius * 0.44, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#eaf7fb';
  ctx.fill();

  // Glowing cyan eyes
  ctx.fillStyle = '#6ce6f2';
  ctx.beginPath();
  ctx.arc(-radius * 0.18, -radius * 0.18, radius * 0.085, 0, Math.PI * 2);
  ctx.arc(radius * 0.18, -radius * 0.18, radius * 0.085, 0, Math.PI * 2);
  ctx.fill();

  // Warm orange beak
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.06);
  ctx.lineTo(-radius * 0.17, -radius * 0.07);
  ctx.lineTo(radius * 0.17, -radius * 0.07);
  ctx.closePath();
  ctx.fillStyle = '#ffb84d';
  ctx.fill();

  // Red scarf stripe
  ctx.beginPath();
  ctx.moveTo(-radius * 0.38, radius * 0.22);
  ctx.quadraticCurveTo(0, radius * 0.38, radius * 0.38, radius * 0.22);
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = Math.max(2, radius * 0.1);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}
