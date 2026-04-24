import { useEffect, useRef } from "react";

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  currentProjectName: string | null;
  hasProjectPath: boolean;
  isBusy: boolean;
  cancelLabel: string;
  discardLabel: string;
  discardBusyLabel: string;
  saveExistingLabel: string;
  saveAsLabel: string;
  saveBusyLabel: string;
  onCancel: () => void;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
}

export function UnsavedChangesDialog({
  isOpen,
  title,
  description,
  currentProjectName,
  hasProjectPath,
  isBusy,
  cancelLabel,
  discardLabel,
  discardBusyLabel,
  saveExistingLabel,
  saveAsLabel,
  saveBusyLabel,
  onCancel,
  onSaveAndContinue,
  onDiscardAndContinue,
}: UnsavedChangesDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    cancelButtonRef.current?.focus();
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onCancel();
        }
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
        aria-describedby="unsaved-dialog-description"
        tabIndex={-1}
        ref={dialogRef}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !isBusy) {
            onCancel();
            return;
          }

          if (event.key !== "Tab") {
            return;
          }

          const focusableElements = getFocusableElements(dialogRef.current);
          if (focusableElements.length === 0) {
            return;
          }

          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];
          const currentElement =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;

          if (
            event.shiftKey &&
            (currentElement === firstElement || !dialogRef.current?.contains(currentElement))
          ) {
            event.preventDefault();
            lastElement.focus();
            return;
          }

          if (
            !event.shiftKey &&
            (currentElement === lastElement || !dialogRef.current?.contains(currentElement))
          ) {
            event.preventDefault();
            firstElement.focus();
          }
        }}
      >
        <div className="modal-card__header">
          <span className="eyebrow">Unsaved Changes</span>
          <h2 id="unsaved-dialog-title">{title}</h2>
        </div>

        <p id="unsaved-dialog-description" className="modal-card__description">
          {description}
        </p>

        <article className="modal-info-card">
          <span className="overview-card__label">Current State</span>
          <strong>{currentProjectName ?? "Untitled state"}</strong>
          <p>
            {hasProjectPath
              ? "A legacy project-file target is available, but this app normally restores the latest saved state automatically."
              : "Manual project files are no longer required. The app normally restores the latest saved state automatically."}
          </p>
        </article>

        <div className="modal-card__actions">
          <button
            type="button"
            className="action-button"
            ref={cancelButtonRef}
            onClick={onCancel}
            disabled={isBusy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="action-button"
            onClick={onDiscardAndContinue}
            disabled={isBusy}
          >
            {isBusy ? discardBusyLabel : discardLabel}
          </button>
          <button
            type="button"
            className="action-button action-button--primary"
            onClick={onSaveAndContinue}
            disabled={isBusy}
          >
            {isBusy ? saveBusyLabel : hasProjectPath ? saveExistingLabel : saveAsLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function getFocusableElements(container: HTMLElement | null) {
  if (!container) {
    return [];
  }

  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}
