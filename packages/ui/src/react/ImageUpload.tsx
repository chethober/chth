import { tr } from './locale.tsx';
import React, { useId, useRef, useState } from 'react';
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { Button, Input } from './primitives.tsx';
import { canvasHasAlpha, encodeCanvas, encodeFormatForAlpha } from './image.ts';

/** Resize uploads before storing them in the existing image URL fields. Keeps PNG/WebP alpha. */
export async function prepareImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error(tr('Choose a JPEG, PNG, or WebP image.'));
  if (file.size > 10 * 1024 * 1024) throw new Error(tr('Choose an image smaller than 10 MB.'));
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error(tr('Your browser could not process this image.'));
    // Leave the canvas transparent; never fill a background before drawing.
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const format = encodeFormatForAlpha(canvasHasAlpha(pixels));
    const result = encodeCanvas(canvas, format);
    if (result.length > 900_000) throw new Error(tr('This image is too detailed. Choose a smaller image.'));
    return result;
  } finally { URL.revokeObjectURL(url); }
}

export function ImageUpload({ label, value, onChange, disabled = false }: {
  label: string; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file: File | null | undefined) => {
    if (!file || disabled || busy) return;
    setBusy(true);
    setError('');
    try {
      onChange(await prepareImage(file));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr('Could not read this image.'));
    } finally {
      setBusy(false);
    }
  };

  const openPicker = () => {
    if (disabled || busy) return;
    fileRef.current?.click();
  };

  return (
    <fieldset disabled={disabled || busy} className="ws-fieldset ws-field">
      <legend className="ws-label" style={{ marginBottom: 6 }}>{label}</legend>
      <div
        role="button"
        tabIndex={disabled || busy ? -1 : 0}
        aria-label={tr('Upload {label}', { label })}
        aria-disabled={disabled || busy || undefined}
        data-drag-over={dragOver ? 'true' : undefined}
        data-busy={busy ? 'true' : undefined}
        className="chth-dropzone"
        onClick={(e) => {
          // Do not double-trigger when clicking Replace/Remove buttons inside.
          if ((e.target as HTMLElement).closest('button')) return;
          openPicker();
        }}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (disabled || busy) return;
          dragDepthRef.current += 1;
          setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled && !busy && e.dataTransfer) {
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragDepthRef.current = 0;
          setDragOver(false);
          const file = e.dataTransfer?.files?.[0];
          void handleFile(file);
        }}
      >
        <div className="ws-panel ws-image-preview chth-dropzone__preview" style={{ width: 72, height: 72, padding: 0, display: 'grid', placeItems: 'center', overflow: 'hidden', flexShrink: 0 }}>
          {value ? (
            <img src={value} alt={tr('{label} preview', { label })} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            dragOver ? <UploadCloud aria-hidden="true" style={{ color: 'var(--chth-accent)' }} /> : <ImagePlus aria-hidden="true" style={{ color: 'var(--chth-muted)' }} />
          )}
        </div>
        <div className="chth-dropzone__body">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button size="sm" icon={<ImagePlus />} loading={busy} onClick={openPicker}>
              {busy ? tr('Preparing…') : value ? tr('Replace') : tr('Upload')}
            </Button>
            {value && (
              <Button size="sm" variant="danger-ghost" icon={<Trash2 />} onClick={() => { onChange(''); setError(''); }}>
                {tr('Remove')}
              </Button>
            )}
          </div>
          <span className="ws-hint">{tr('JPEG, PNG, or WebP up to 10 MB. Resized automatically. Transparency is kept.')}</span>
        </div>
      </div>
      <input
        ref={fileRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label={tr('Upload {label}', { label })}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void handleFile(file);
        }}
      />
      <Input
        type="url"
        aria-label={tr('{label} URL', { label })}
        value={value.startsWith('data:') ? '' : value}
        placeholder={tr('Or paste an image URL')}
        onChange={(event) => onChange(event.target.value)}
        style={{ marginTop: 10 }}
      />
      {error && <span role="alert" className="ws-error-text">{error}</span>}
    </fieldset>
  );
}
