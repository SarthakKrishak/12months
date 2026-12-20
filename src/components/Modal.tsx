import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Open layers (dialogs, drawers, menus), newest last. Only the top one reacts to keys. */
const stack: symbol[] = [];

/** Shared focus trap and Escape handling for dialogs and drawers. */
export function useLayer(panel: React.RefObject<HTMLElement | null>, onClose: () => void, autoFocus = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const me = Symbol('layer');
    stack.push(me);
    const prev = document.activeElement as HTMLElement | null;
    if (autoFocus) {
      const first = panel.current?.querySelector<HTMLElement>('[autofocus], input:not([type=checkbox]), textarea, select, .btn.primary');
      (first ?? panel.current)?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], [tabindex="0"]')].filter(
          (x) => !x.hasAttribute('disabled') && x.offsetParent !== null
        );
        if (!items.length) return;
        const [a, b] = [items[0], items[items.length - 1]];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          b.focus();
        } else if (!e.shiftKey && document.activeElement === b) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.classList.add('layer-open');
    return () => {
      document.removeEventListener('keydown', onKey, true);
      stack.splice(stack.indexOf(me), 1);
      if (!stack.length) document.body.classList.remove('layer-open');
      prev?.focus?.({ preventScroll: true });
    };
  }, [panel, autoFocus]);
}

export const anyLayerOpen = () => stack.length > 0;

interface Props {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  actions?: ReactNode;
}

export function Modal({ title, subtitle, onClose, children, footer, wide, actions }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useLayer(panel, onClose);
  return createPortal(
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={panel} tabIndex={-1}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <div className="modal-actions">
            {actions}
            <button className="icon-btn sm" onClick={onClose} aria-label="Close" title="Close (Esc)">
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}

export function Confirm({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`btn ${danger ? 'danger' : 'primary'}`}
            disabled={busy}
            autoFocus
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                onClose();
              }
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="muted" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {body}
      </div>
    </Modal>
  );
}

/** A small dropdown menu anchored to its trigger. */
export function Menu({
  trigger,
  children,
  label,
  placement = 'down',
}: {
  trigger: (open: boolean, toggle: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  label: string;
  placement?: 'up' | 'down';
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={wrap}>
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div className={`menu ${placement}`} role="menu" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
