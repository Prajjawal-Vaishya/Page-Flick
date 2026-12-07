import { getDirectHitCoreRect } from '../../shared/physics';
import type { PlacedDiagram } from '../../shared/types';
import { roundRectPath } from './canvasUtils';

const INK = '#2b2620';
const OCHRE = '#d9a441';
const SAGE = '#7e9f7e';
const TERRA = '#c9684e';
const SLATE = '#5c7b99';
const ROSE = '#c4848a';
const CREAM = '#f6eedc';

function drawVectorArtwork(ctx: CanvasRenderingContext2D, id: string): void {
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.9;

  switch (id) {
    case 'volcano': {
      ctx.fillStyle = 'rgba(182, 175, 165, 0.55)';
      ctx.beginPath();
      ctx.arc(-6, -24, 9, 0, Math.PI * 2);
      ctx.arc(6, -27, 11, 0, Math.PI * 2);
      ctx.arc(17, -23, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#b58b67';
      ctx.beginPath();
      ctx.moveTo(-40, 30);
      ctx.lineTo(-10, -14);
      ctx.lineTo(10, -14);
      ctx.lineTo(40, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = TERRA;
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(-6, 16);
      ctx.quadraticCurveTo(-18, 22, -16, 30);
      ctx.lineTo(16, 30);
      ctx.quadraticCurveTo(18, 22, 6, 16);
      ctx.lineTo(4, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.moveTo(-11, -14);
      ctx.quadraticCurveTo(0, -24, 11, -14);
      ctx.quadraticCurveTo(5, -7, 0, -11);
      ctx.quadraticCurveTo(-6, -6, -11, -14);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'saturn': {
      ctx.rotate(-0.34);
      ctx.strokeStyle = SLATE;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 12, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 13.5, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(43, 38, 32, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-19, -5);
      ctx.quadraticCurveTo(0, -1, 19, -5);
      ctx.moveTo(-19, 6);
      ctx.quadraticCurveTo(0, 10, 19, 6);
      ctx.stroke();

      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 12, 0, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44.5, 13.8, 0, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 10, 0, 0.08, Math.PI - 0.08);
      ctx.stroke();

      ctx.fillStyle = INK;
      [
        [-34, -22],
        [35, -18],
        [29, 22],
      ].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'microscope': {
      ctx.fillStyle = SLATE;
      roundRectPath(ctx, -26, 22, 52, 9, 4);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = SLATE;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(8, 2, 22, -Math.PI * 0.55, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(8, 2, 25.5, -Math.PI * 0.55, Math.PI * 0.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 2, 18.5, -Math.PI * 0.55, Math.PI * 0.45);
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.fillRect(-24, 6, 30, 4);

      ctx.save();
      ctx.translate(-6, -12);
      ctx.rotate(0.32);
      ctx.fillStyle = OCHRE;
      ctx.fillRect(-6, -22, 12, 30);
      ctx.strokeRect(-6, -22, 12, 30);
      ctx.fillStyle = INK;
      ctx.fillRect(-8, -26, 16, 5);
      ctx.restore();

      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(24, -4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'flask': {
      ctx.fillStyle = 'rgba(230, 240, 244, 0.65)';
      ctx.beginPath();
      ctx.moveTo(-9, -30);
      ctx.lineTo(-9, -12);
      ctx.lineTo(-30, 26);
      ctx.quadraticCurveTo(-32, 31, -24, 31);
      ctx.lineTo(24, 31);
      ctx.quadraticCurveTo(32, 31, 30, 26);
      ctx.lineTo(9, -12);
      ctx.lineTo(9, -30);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = SAGE;
      ctx.beginPath();
      ctx.moveTo(-19, 6);
      ctx.lineTo(-30, 26);
      ctx.quadraticCurveTo(-32, 31, -24, 31);
      ctx.lineTo(24, 31);
      ctx.quadraticCurveTo(32, 31, 30, 26);
      ctx.lineTo(19, 6);
      ctx.quadraticCurveTo(0, 10, -19, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-12, -30);
      ctx.lineTo(12, -30);
      ctx.moveTo(-9, -30);
      ctx.lineTo(-9, -12);
      ctx.lineTo(-30, 26);
      ctx.quadraticCurveTo(-32, 31, -24, 31);
      ctx.lineTo(24, 31);
      ctx.quadraticCurveTo(32, 31, 30, 26);
      ctx.lineTo(9, -12);
      ctx.lineTo(9, -30);
      ctx.stroke();

      ctx.lineWidth = 1.3;
      [-2, 12, 20].forEach((ty) => {
        ctx.beginPath();
        ctx.moveTo(-5, ty);
        ctx.lineTo(3, ty);
        ctx.stroke();
      });
      ctx.fillStyle = CREAM;
      [
        [-6, 18, 3],
        [5, 14, 2.5],
        [1, -4, 3.2],
      ].forEach(([bx, by, br]) => {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    case 'frog': {
      ctx.fillStyle = SAGE;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(dir * 22, 16, 12, 8, dir * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(dir * 20, -8, 9, 5, -dir * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#8eb086';
      ctx.beginPath();
      ctx.ellipse(0, 3, 18, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      [-9, 9].forEach((ex) => {
        ctx.fillStyle = OCHRE;
        ctx.beginPath();
        ctx.arc(ex, -16, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex, -17, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = 'rgba(45, 88, 52, 0.45)';
      [
        [-6, 0, 3.2],
        [7, 6, 3.8],
        [-4, 13, 2.8],
      ].forEach(([sx, sy, sr]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'leaf': {
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-36, 24);
      ctx.quadraticCurveTo(-22, 14, -14, 8);
      ctx.stroke();

      ctx.fillStyle = SAGE;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-18, 12);
      ctx.quadraticCurveTo(-22, -22, 32, -26);
      ctx.quadraticCurveTo(28, 22, -18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-18, 12);
      ctx.quadraticCurveTo(6, -6, 29, -23);
      ctx.stroke();
      [
        [-8, 4, -10, -10],
        [2, -3, 0, -16],
        [12, -10, 12, -20],
        [-4, 2, 10, 8],
        [6, -5, 19, 1],
      ].forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      });
      break;
    }

    case 'atom': {
      ctx.lineWidth = 1.5;
      [0, Math.PI / 3, -Math.PI / 3].forEach((rot) => {
        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = SLATE;
        ctx.beginPath();
        ctx.ellipse(0, 0, 38, 13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = OCHRE;
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.arc(38, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      ctx.strokeStyle = INK;
      (
        [
          [-4, -3, TERRA],
          [4, -2, SLATE],
          [0, 4, TERRA],
          [-2, 1, OCHRE],
        ] as Array<[number, number, string]>
      ).forEach(([nx, ny, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(nx, ny, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    case 'prism': {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-44, 14);
      ctx.lineTo(-10, -2);
      ctx.stroke();

      const rays = [
        { col: TERRA, y2: -14 },
        { col: OCHRE, y2: -4 },
        { col: SAGE, y2: 6 },
        { col: SLATE, y2: 16 },
      ];
      rays.forEach((r) => {
        ctx.strokeStyle = r.col;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(10, -2);
        ctx.lineTo(44, r.y2);
        ctx.stroke();
      });

      ctx.fillStyle = 'rgba(220, 234, 242, 0.72)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(28, 24);
      ctx.lineTo(-28, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(10, -2);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'amoeba': {
      ctx.fillStyle = '#f4efe1';
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(126, 159, 126, 0.65)';
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.bezierCurveTo(-24, -22, 2, -26, 8, -12);
      ctx.bezierCurveTo(26, -14, 26, 8, 12, 10);
      ctx.bezierCurveTo(16, 24, -6, 26, -10, 12);
      ctx.bezierCurveTo(-28, 14, -24, -2, -14, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ROSE;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 7, 5.5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = CREAM;
      [
        [10, -4, 3.2],
        [-9, 9, 2.5],
      ].forEach(([vx, vy, vr]) => {
        ctx.beginPath();
        ctx.arc(vx, vy, vr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    case 'compass': {
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = OCHRE;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -19);
        ctx.lineTo(4, 0);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.fillStyle = i === 0 ? TERRA : SLATE;
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = CREAM;
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(-6, 0);
        ctx.lineTo(0, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rocket': {
      ctx.rotate(0.42);
      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.moveTo(-7, 20);
      ctx.quadraticCurveTo(0, 37, 7, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = TERRA;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.moveTo(dir * 10, 6);
        ctx.lineTo(dir * 22, 22);
        ctx.lineTo(dir * 10, 19);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(14, -12, 11, 20);
      ctx.lineTo(-11, 20);
      ctx.quadraticCurveTo(-14, -12, 0, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = TERRA;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(8, -19, 9, -12);
      ctx.lineTo(-9, -12);
      ctx.quadraticCurveTo(-8, -19, 0, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = SLATE;
      ctx.beginPath();
      ctx.arc(0, -1, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'pyramid': {
      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(-32, 16);
      ctx.lineTo(2, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = SLATE;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(2, 28);
      ctx.lineTo(34, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-32, 16);
      ctx.lineTo(2, 4);
      ctx.lineTo(34, 12);
      ctx.moveTo(0, -28);
      ctx.lineTo(0, 14);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
  }
}

export function drawIllustration(ctx: CanvasRenderingContext2D, diag: PlacedDiagram): void {
  const { x, y, w, h, id, label } = diag;
  ctx.save();

  ctx.fillStyle = 'rgba(241, 232, 212, 0.68)';
  ctx.strokeStyle = '#5c5043';
  ctx.lineWidth = 1.25;
  roundRectPath(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(92, 80, 67, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);

  // Faint inner 55%-area Direct Hit bullseye zone hairline
  const core = getDirectHitCoreRect(diag);
  ctx.save();
  ctx.strokeStyle = 'rgba(185, 56, 44, 0.16)';
  ctx.lineWidth = 0.9;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(core.x, core.y, core.w, core.h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 4, w - 8, h - 8);
  ctx.clip();

  const scale = Math.min((w - 14) / 100, (h - 14) / 80);
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);

  drawVectorArtwork(ctx, id);
  ctx.restore();

  ctx.fillStyle = '#4d4338';
  ctx.font = 'italic 600 10.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h + 13);

  ctx.restore();
}
