// 生成 PWA 图标：node scripts/gen-icons.mjs（产物入库 public/icons/）
// 几何极简考拉（橙底圆角方 + 半圆耳朵 + 白头 + 眼鼻），纯 SVG 几何无字体依赖
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("public/icons", { recursive: true });

// 图形居中并留 10% 安全边距（maskable）。512 画布上绘制，其余尺寸缩放。
const svg = (size) => {
  const s = size;
  const ear = s * 0.2; // 耳朵半径
  const head = s * 0.3; // 头半径
  const cx = s / 2;
  const cy = s / 2 + s * 0.02;
  const eyeR = s * 0.035;
  const noseR = s * 0.05;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${s * 0.22}" fill="#F97316"/>
  <circle cx="${cx - head * 0.78}" cy="${cy - head * 0.82}" r="${ear}" fill="#FB923C"/>
  <circle cx="${cx + head * 0.78}" cy="${cy - head * 0.82}" r="${ear}" fill="#FB923C"/>
  <circle cx="${cx - head * 0.78}" cy="${cy - head * 0.82}" r="${ear * 0.45}" fill="#FDBA74"/>
  <circle cx="${cx + head * 0.78}" cy="${cy - head * 0.82}" r="${ear * 0.45}" fill="#FDBA74"/>
  <circle cx="${cx}" cy="${cy}" r="${head}" fill="#FFF7ED"/>
  <circle cx="${cx - head * 0.42}" cy="${cy - head * 0.18}" r="${eyeR}" fill="#1F2937"/>
  <circle cx="${cx + head * 0.42}" cy="${cy - head * 0.18}" r="${eyeR}" fill="#1F2937"/>
  <ellipse cx="${cx}" cy="${cy + head * 0.28}" rx="${noseR}" ry="${noseR * 1.3}" fill="#1F2937"/>
</svg>`;
};

for (const size of [512, 192, 180, 32]) {
  await sharp(Buffer.from(svg(size))).png().toFile(`public/icons/icon-${size}.png`);
  console.log(`public/icons/icon-${size}.png`);
}
