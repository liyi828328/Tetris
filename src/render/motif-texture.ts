import { CanvasTexture, SRGBColorSpace } from 'three';

export const TRIGRAM_GLYPHS = [
  '乾',
  '坎',
  '艮',
  '震',
  '巽',
  '离',
  '坤',
  '兑',
] as const;

export function createLeiwenTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;

  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error(
      'Unable to create leiwen texture: 2D canvas context unavailable',
    );
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = '#3b9f88';
  context.lineWidth = 3;
  context.lineJoin = 'miter';
  context.globalAlpha = 0.58;
  context.beginPath();
  context.moveTo(10, 42);
  context.lineTo(10, 10);
  context.lineTo(48, 10);
  context.lineTo(48, 30);
  context.lineTo(28, 30);
  context.lineTo(28, 58);
  context.lineTo(65, 58);
  context.lineTo(65, 25);
  context.lineTo(92, 25);
  context.lineTo(92, 48);
  context.lineTo(116, 48);
  context.lineTo(116, 10);
  context.stroke();

  context.strokeStyle = '#b69250';
  context.globalAlpha = 0.38;
  context.beginPath();
  context.moveTo(10, 86);
  context.lineTo(10, 116);
  context.lineTo(44, 116);
  context.lineTo(44, 96);
  context.lineTo(70, 96);
  context.lineTo(70, 116);
  context.lineTo(116, 116);
  context.lineTo(116, 78);
  context.lineTo(96, 78);
  context.stroke();

  context.fillStyle = '#8bd8c3';
  context.globalAlpha = 0.16;
  context.font = '54px serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(TRIGRAM_GLYPHS[0], 64, 70);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
