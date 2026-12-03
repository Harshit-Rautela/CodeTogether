
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import "../styles/confirmation-modal.css";

const ICONS = {
  warning: AlertTriangle,
  archive: Archive,
  restore: RotateCcw,
  delete: Trash2,
};

function ConfirmationModal({
  open,
  onClose,
  onConfirm,
  title = "Are you sure?",
  description = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "warning",
  confirmationText = "",
  confirmationPlaceholder = "",
  loading = false,
}) {
  const [typedText, setTypedText] = useState("");

  useEffect(() => {
    if (!open) {
      setTypedText("");
      return;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, loading, onClose]);

  if (!open) return null;

  const Icon = ICONS[variant] || AlertTriangle;

  const requiresText = Boolean(confirmationText);
  const isConfirmationValid =
    !requiresText || typedText === confirmationText;

  const handleConfirm = () => {
    if (loading || !isConfirmationValid) return;
    onConfirm();
  };

  return (
    <div
      className="confirmation-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <section
        className={`confirmation-modal ${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmation-title"
        aria-describedby="confirmation-description"
      >
        <button
          type="button"
          className="confirmation-close"
          onClick={onClose}
          disabled={loading}
          aria-label="Close dialog"
        >
          <X size={19} />
        </button>

        <div className="confirmation-icon">
          <Icon size={23} />
        </div>

        <div className="confirmation-content">
          <h2 id="confirmation-title">{title}</h2>

          <p id="confirmation-description">
            {description}
          </p>
        </div>

        {requiresText && (
          <div className="confirmation-input-group">
            <label htmlFor="confirmation-input">
              Type <strong>{confirmationText}</strong> to confirm:
            </label>

            <input
              id="confirmation-input"
              type="text"
              value={typedText}
              onChange={(event) => setTypedText(event.target.value)}
              placeholder={confirmationPlaceholder}
              autoComplete="off"
              disabled={loading}
            />
          </div>
        )}

        <div className="confirmation-actions">
          <button
            type="button"
            className="confirmation-cancel"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            className="confirmation-submit"
            onClick={handleConfirm}
            disabled={loading || !isConfirmationValid}
          >
            {loading ? (
              <>
                <span className="confirmation-spinner" />
                Processing...
              </>
            ) : (
              <>
                {variant === "delete" && <Trash2 size={16} />}
                {confirmLabel}
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}

export default ConfirmationModal;
