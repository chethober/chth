import { tr } from './locale.tsx';
import React, { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@heroui/react';
import { Button } from './primitives.tsx';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Blocks Escape, scrim taps, the close button and drag-to-dismiss (e.g. while saving). */
  busy?: boolean;
}

const MODAL_SIZE = { sm: 'sm', md: 'md', lg: 'lg' } as const;

/**
 * Workspace dialog on HeroUI v3. Desktop stays centered; phones use the same
 * overlay, which always stacks above the public tab-bar and Daily chrome.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', busy = false }: DialogProps) {
  return (
    <Modal isOpen={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <Modal.Backdrop isDismissable={!busy} isKeyboardDismissDisabled={busy}>
        <Modal.Container placement="auto" size={MODAL_SIZE[size]} scroll="inside">
          <Modal.Dialog>
            {!busy && <Modal.CloseTrigger />}
            <Modal.Header>
              <Modal.Heading>{title}</Modal.Heading>
              {description && <p className="ws-dialog-desc">{description}</p>}
            </Modal.Header>
            {children !== undefined && <Modal.Body>{children}</Modal.Body>}
            {footer && <Modal.Footer>{footer}</Modal.Footer>}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

/** Form dialog: the footer's submit button submits the body form. */
export function FormDialog({ open, onClose, title, description, size, busy, submitLabel, submitDisabled, onSubmit, children, destructive, secondaryAction }: Omit<DialogProps, 'footer' | 'children'> & {
  submitLabel: string;
  submitDisabled?: boolean;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
  destructive?: boolean;
  secondaryAction?: React.ReactNode;
}) {
  const formId = useId();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size={size}
      busy={busy}
      footer={
        <>
          {secondaryAction && <span className="ws-spacer">{secondaryAction}</span>}
          <Button variant="ghost" onClick={onClose} disabled={busy}>{tr('Cancel')}</Button>
          <Button type="submit" form={formId} variant={destructive ? 'danger' : 'primary'} loading={busy} disabled={submitDisabled}>{submitLabel}</Button>
        </>
      }
    >
      <form id={formId} className="ws-form" onSubmit={e => { e.stopPropagation(); onSubmit(e); }} aria-busy={busy || undefined}>
        <fieldset className="ws-fieldset ws-form" disabled={busy}>{children}</fieldset>
      </form>
    </Dialog>
  );
}

/** Confirmation for destructive, hard-to-undo actions only. */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Delete', tone = 'danger' }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: React.ReactNode; confirmLabel?: string; tone?: 'danger' | 'neutral';
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tr('Cancel')}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }} data-autofocus>{confirmLabel}</Button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        {tone === 'danger' && <AlertTriangle aria-hidden="true" style={{ width: 20, height: 20, color: 'var(--ws-danger)', flexShrink: 0, marginTop: 2 }} />}
        <div style={{ color: 'var(--ws-muted)' }}>{description}</div>
      </div>
    </Dialog>
  );
}
