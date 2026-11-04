'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { PAGE, layoutText, resolveFieldText, type CertificateRecord, type TemplateField } from './templates';
import { measureText, previewFontFamily } from './livePreview';

const W = PAGE.width;
const H = PAGE.height;
const SNAP = 4; // pt

interface Drag {
  id: string;
  pointerId: number;
  startPt: { x: number; y: number };
  startField: { x: number; y: number };
  moved: boolean;
}

/**
 * Certificate with an interactive SVG text layer. Coordinates are PDF points (origin bottom-left),
 * so field positions map 1:1 to the generated PDF.
 */
export default function CertificateCanvas({
  background,
  bgError,
  fields,
  record,
  selectedId,
  fontsVersion,
  onSelect,
  onMove,
}: {
  background: string | null;
  bgError: string | null;
  fields: TemplateField[];
  record: CertificateRecord;
  selectedId: string | null;
  /** Bumped when preview fonts finish loading, to re-measure text. */
  fontsVersion: number;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const frame = useRef<number | null>(null);
  const [guideX, setGuideX] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  const toPt = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: H - p.y };
  };

  const startDrag = (e: PointerEvent, f: TemplateField) => {
    e.stopPropagation();
    onSelect(f.id);
    const pt = toPt(e);
    if (!pt) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = { id: f.id, pointerId: e.pointerId, startPt: pt, startField: { x: f.x, y: f.y }, moved: false };
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const pt = toPt(e);
    if (!pt) return;
    const field = fields.find((f) => f.id === d.id);
    if (!field) return;
    let x = d.startField.x + (pt.x - d.startPt.x);
    const y = d.startField.y + (pt.y - d.startPt.y);
    if (!d.moved && Math.hypot(pt.x - d.startPt.x, pt.y - d.startPt.y) < 1.5) return;
    d.moved = true;

    // Snap the anchor to the page centre (centred text) or the field's own centre line.
    const anchorCenter = field.kind === 'text' ? (field.align === 'center' ? x : null) : x + field.w / 2;
    let guide: number | null = null;
    if (anchorCenter !== null && Math.abs(anchorCenter - W / 2) < SNAP) {
      x += W / 2 - anchorCenter;
      guide = W / 2;
    }

    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      setDragging(true);
      setGuideX(guide);
      onMove(d.id, Math.round(x * 2) / 2, Math.round(y * 2) / 2);
    });
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      svgRef.current?.releasePointerCapture(e.pointerId);
      dragRef.current = null;
      setDragging(false);
      setGuideX(null);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const f = fields.find((x) => x.id === selectedId);
    if (!f) return;
    const step = e.shiftKey ? 10 : e.altKey ? 0.5 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const d = delta[e.key];
    if (d) {
      e.preventDefault();
      onMove(f.id, Math.round((f.x + d[0]) * 2) / 2, Math.round((f.y + d[1]) * 2) / 2);
    } else if (e.key === 'Escape') {
      onSelect(null);
    }
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Certificate canvas. Select a field, then drag it or use the arrow keys to move it."
      className="relative w-full select-none overflow-hidden rounded-lg bg-white shadow-[0_20px_60px_-20px_rgba(15,23,41,0.35)] ring-1 ring-border focus:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={cn('absolute inset-0 size-full touch-none', dragging && 'cursor-grabbing')}
        onPointerDown={() => onSelect(null)}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {background && <image href={background} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />}

        {/* Boxes beneath text, like the PDF */}
        {fields.map((f) =>
          f.kind === 'rect' && f.visible ? (
            <rect
              key={f.id}
              x={f.x}
              y={H - f.y - f.h}
              width={Math.max(f.w, 0.5)}
              height={Math.max(f.h, 0.5)}
              fill={f.color}
              className={dragging ? undefined : 'cursor-grab'}
              onPointerDown={(e) => startDrag(e, f)}
            />
          ) : null,
        )}

        {fields.map((f) => {
          if (f.kind !== 'text' || !f.visible) return null;
          const resolved = resolveFieldText(f, record);
          const placeholder = !resolved;
          const text = resolved || `[${f.label}]`;
          void fontsVersion; // re-measure after font load
          const { size, width, x } = layoutText(f, (s) => measureText(f.font, text, s));
          const top = H - f.y - size * 0.82;
          return (
            <g key={f.id} onPointerDown={(e) => startDrag(e, f)} className={dragging ? undefined : 'cursor-grab'}>
              <rect x={x - 2} y={top - 1.5} width={width + 4} height={size * 1.12 + 3} fill="transparent" />
              <text
                x={x}
                y={H - f.y}
                fontSize={size}
                fill={f.color}
                opacity={placeholder ? 0.35 : 1}
                style={{ fontFamily: `"${previewFontFamily(f.font)}", sans-serif`, whiteSpace: 'pre' }}
              >
                {text}
              </text>
            </g>
          );
        })}

        {/* Selection outline + max-width guide */}
        {(() => {
          const f = fields.find((x) => x.id === selectedId);
          if (!f || !f.visible) return null;
          if (f.kind === 'rect') {
            return (
              <rect x={f.x - 1.5} y={H - f.y - f.h - 1.5} width={f.w + 3} height={f.h + 3} fill="none" stroke="#283F8F" strokeWidth={0.8} strokeDasharray="3 2" pointerEvents="none" />
            );
          }
          const text = resolveFieldText(f, record) || `[${f.label}]`;
          const { size, width, x } = layoutText(f, (s) => measureText(f.font, text, s));
          const top = H - f.y - size * 0.82;
          const mwLeft = f.align === 'center' ? f.x - f.maxWidth / 2 : f.align === 'right' ? f.x - f.maxWidth : f.x;
          return (
            <g pointerEvents="none">
              {f.maxWidth > 0 && (
                <rect x={mwLeft} y={top - 3} width={f.maxWidth} height={size * 1.12 + 6} fill="rgba(40,63,143,0.04)" stroke="#23879A" strokeWidth={0.5} strokeDasharray="1.5 2" />
              )}
              <rect x={x - 2.5} y={top - 2} width={width + 5} height={size * 1.12 + 4} fill="none" stroke="#283F8F" strokeWidth={0.9} rx={1.5} />
              <circle cx={f.x} cy={H - f.y} r={1.6} fill="#283F8F" />
              <g transform={`translate(${x - 2.5}, ${Math.max(top - 13, 1)})`}>
                <rect width={Math.max(f.label.length * 4.4 + 10, 30)} height={10} rx={2.5} fill="#283F8F" />
                <text x={5} y={7.2} fontSize={6.5} fill="#fff" style={{ fontFamily: 'var(--font-figtree), sans-serif', fontWeight: 600 }}>
                  {f.label}
                </text>
              </g>
            </g>
          );
        })()}

        {guideX !== null && <line x1={guideX} x2={guideX} y1={0} y2={H} stroke="#34BD98" strokeWidth={0.8} strokeDasharray="4 3" pointerEvents="none" />}
      </svg>

      {!background && !bgError && (
        <div className="absolute inset-0 grid place-items-center bg-surface-2/80">
          <div className="flex flex-col items-center gap-2 text-center">
            <Spinner />
            <p className="text-xs text-muted">Preparing template preview…</p>
          </div>
        </div>
      )}
      {bgError && (
        <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-warning-soft px-3 py-2 text-xs text-warning">
          <AlertTriangle className="size-4 shrink-0" /> Template image unavailable ({bgError}). Fields can still be positioned.
        </div>
      )}
    </div>
  );
}
