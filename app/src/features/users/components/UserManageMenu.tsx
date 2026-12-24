import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function UserManageMenu({ label, onEdit, onPermissions, onPassword, editDisabled, permissionsDisabled, passwordDisabled }: {
  label: string; onEdit: () => void; onPermissions: () => void; onPassword: () => void;
  editDisabled: boolean; permissionsDisabled: boolean; passwordDisabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(".user-actions-portal") && !target.closest(".user-actions-trigger")) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", onKey); };
  }, [open]);
  function toggle() {
    const button = triggerRef.current;
    if (open) { setOpen(false); return; }
    if (button) {
      const rect = button.getBoundingClientRect();
      const width = 190;
      setPosition({ top: Math.min(rect.bottom + 6, window.innerHeight - 160), left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)) });
    }
    setOpen(true);
  }
  const choose = (action: () => void) => { setOpen(false); action(); };
  return <>
    <button ref={triggerRef} type="button" className="user-actions-trigger" aria-label={label} aria-expanded={open} onClick={toggle}>Manage <span aria-hidden="true">⌄</span></button>
    {open && position ? createPortal(<div className="user-actions-portal" role="menu" style={{ position: "fixed", top: position.top, left: position.left }}>
      <button role="menuitem" type="button" disabled={editDisabled} onClick={() => choose(onEdit)}>Edit profile</button>
      <button role="menuitem" type="button" disabled={permissionsDisabled} onClick={() => choose(onPermissions)}>User permissions</button>
      <button role="menuitem" type="button" disabled={passwordDisabled} onClick={() => choose(onPassword)}>Change password</button>
    </div>, document.body) : null}
  </>;
}
