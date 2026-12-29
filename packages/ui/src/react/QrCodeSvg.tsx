import React, { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import { Download, Printer } from 'lucide-react';
import { Button } from './primitives.tsx';

export interface QrCodeSvgProps {
  /** Data / URL encoded into the QR code (e.g. "https://example.chth.app/menu?table=t1"). */
  value: string;
  /** Accessible label describing what the QR code opens. */
  label: string;
  /** Optional displayed link text kept LTR under RTL. */
  displayUrl?: string;
  /** Rendered SVG width/height in pixels (default 148). */
  size?: number;
  /** Quiet zone modules around the QR matrix (default 4). */
  margin?: number;
  /** Show a Download SVG button (default false). */
  downloadable?: boolean;
  downloadLabel?: string;
  downloadFilename?: string;
  /** Show a Print button (default false). */
  printable?: boolean;
  printLabel?: string;
  /** Fallback text when value is empty/missing. */
  emptyLabel?: string;
  className?: string;
}

function buildQrSvgPath(value: string): { path: string; count: number } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const qr = qrcode(0, 'M');
  qr.addData(trimmed);
  qr.make();
  const count = qr.getModuleCount();
  const parts: string[] = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        parts.push(`M${col},${row}h1v1h-1z`);
      }
    }
  }
  return { path: parts.join(''), count };
}

/** Crisp inline SVG QR code rendered on a high-contrast white quiet zone so it scans in dark mode. */
export function QrCodeSvg({
  value,
  label,
  displayUrl,
  size = 148,
  margin = 4,
  downloadable = false,
  downloadLabel = 'Download SVG',
  downloadFilename = 'qr-code.svg',
  printable = false,
  printLabel = 'Print',
  emptyLabel = 'No link available',
  className,
}: QrCodeSvgProps) {
  const matrix = useMemo(() => buildQrSvgPath(value), [value]);

  if (!matrix) {
    return (
      <div className={className ? `ws-qr ws-qr--empty ${className}` : 'ws-qr ws-qr--empty'}>
        <span className="ws-hint">{emptyLabel}</span>
      </div>
    );
  }

  const viewSize = matrix.count + margin * 2;
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${size * 2}" height="${size * 2}" role="img" aria-label="${label.replace(/"/g, '&quot;')}"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/><path transform="translate(${margin},${margin})" d="${matrix.path}" fill="#000000"/></svg>`;

  const handleDownload = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadFilename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className={className ? `ws-qr ${className}` : 'ws-qr'}>
      <div className="ws-qr-frame" style={{ inlineSize: size, blockSize: size }}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          width={size}
          height={size}
          role="img"
          aria-label={label}
          className="ws-qr-svg"
        >
          <rect width={viewSize} height={viewSize} fill="#ffffff" />
          <path transform={`translate(${margin},${margin})`} d={matrix.path} fill="#000000" />
        </svg>
      </div>
      {displayUrl && (
        <code className="ws-qr-url" dir="ltr">
          {displayUrl}
        </code>
      )}
      {(downloadable || printable) && (
        <div className="ws-qr-actions">
          {downloadable && (
            <Button size="sm" variant="outline" icon={<Download width={14} height={14} aria-hidden="true" />} onClick={handleDownload}>
              {downloadLabel}
            </Button>
          )}
          {printable && (
            <Button size="sm" variant="outline" icon={<Printer width={14} height={14} aria-hidden="true" />} onClick={() => window.print()}>
              {printLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
