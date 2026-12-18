import { tr, useUiLocale } from './locale.tsx';
import React, { useId, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <fieldset disabled={disabled || busy} className="ws-fieldset ws-field">
      <legend className="ws-label" style={{ marginBottom: 6 }}>{label}</legend>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="ws-panel ws-image-preview" style={{ width: 88, height: 88, padding: 0, display: 'grid', placeItems: 'center', overflow: 'hidden', flexShrink: 0 }}>
          {value ? <img src={value} alt={tr('{label} preview', { label })} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <ImagePlus aria-hidden="true" style={{ color: 'var(--ws-muted)' }} />}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button size="sm" icon={<ImagePlus />} loading={busy} onClick={() => fileRef.current?.click()}>{busy ? tr('Preparing…') : value ? tr('Replace') : tr('Upload')}</Button>
            {value && <Button size="sm" variant="danger-ghost" icon={<Trash2 />} onClick={() => { onChange(''); setError(''); }}>{tr('Remove')}</Button>}
          </div>
          <span className="ws-hint">{tr('JPEG, PNG, or WebP up to 10 MB. Resized automatically. Transparency is kept.')}</span>
        </div>
      </div>
      <input ref={fileRef} id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={tr('Upload {label}', { label })} onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setBusy(true); setError('');
        try { onChange(await prepareImage(file)); }
        catch (reason) { setError(reason instanceof Error ? reason.message : tr('Could not read this image.')); }
        finally { setBusy(false); }
      }} />
      <Input type="url" aria-label={tr('{label} URL', { label })} value={value.startsWith('data:') ? '' : value} placeholder={tr('Or paste an image URL')} onChange={event => onChange(event.target.value)} style={{ marginTop: 10 }} />
      {error && <span role="alert" className="ws-error-text">{error}</span>}
    </fieldset>
  );
}
