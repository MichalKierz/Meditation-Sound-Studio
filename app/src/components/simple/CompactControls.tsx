import type { ReactNode } from "react";

interface SectionProps {
  title: string;
  status: string;
  action?: ReactNode;
  hiddenLayerCount?: number;
  children: ReactNode;
}

export function CompactSection({
  title,
  status,
  action,
  hiddenLayerCount = 0,
  children,
}: SectionProps) {
  return (
    <section className="compact-section">
      <div className="compact-section__header">
        <div>
          <h2>{title}</h2>
          <p>{status}</p>
        </div>
        <div className="compact-section__actions">
          {hiddenLayerCount > 0 ? (
            <span className="compact-section__meta">+{hiddenLayerCount} Hidden</span>
          ) : null}
          {action}
        </div>
      </div>
      <div className="compact-section__body">{children}</div>
    </section>
  );
}

interface FieldRowProps {
  label: string;
  note?: string;
  value?: string;
  className?: string;
  children: ReactNode;
}

export function FieldRow({
  label,
  note,
  value,
  className,
  children,
}: FieldRowProps) {
  return (
    <label className={["compact-field", className].filter(Boolean).join(" ")}>
      <div className="compact-field__header">
        <span>{label}</span>
        {value ? <strong>{value}</strong> : null}
      </div>
      {children}
      {note ? <small>{note}</small> : null}
    </label>
  );
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  note?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleRow({
  label,
  checked,
  disabled = false,
  note,
  onChange,
}: ToggleRowProps) {
  return (
    <FieldRow
      label={label}
      value={checked ? "On" : "Off"}
      note={note}
      className="compact-field--toggle"
    >
      <input
        className="compact-field__checkbox"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </FieldRow>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  note?: string;
  suffix?: string;
  onChange: (value: number) => void;
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  disabled = false,
  note,
  suffix = "",
  onChange,
}: SliderRowProps) {
  return (
    <FieldRow label={label} note={note}>
      <div className="compact-field__compound-input">
        <input
          className="compact-field__range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <div className="compact-field__number-wrap">
          <input
            className="compact-field__number"
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            onChange={(event) => {
              const nextValue = Number(event.target.value);
              if (Number.isFinite(nextValue)) {
                onChange(nextValue);
              }
            }}
          />
          {suffix ? <span className="compact-field__suffix">{suffix}</span> : null}
        </div>
      </div>
    </FieldRow>
  );
}

interface SelectRowProps {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  disabled?: boolean;
  note?: string;
  onChange: (value: string) => void;
}

export function SelectRow({
  label,
  value,
  options,
  disabled = false,
  note,
  onChange,
}: SelectRowProps) {
  return (
    <FieldRow label={label} note={note}>
      <select
        className="compact-field__input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
    </FieldRow>
  );
}

interface TextRowProps {
  label: string;
  value: string;
  placeholder?: string;
  disabled?: boolean;
  note?: string;
  onChange: (value: string) => void;
}

export function TextRow({
  label,
  value,
  placeholder,
  disabled = false,
  note,
  onChange,
}: TextRowProps) {
  return (
    <FieldRow label={label} note={note}>
      <input
        className="compact-field__input"
        type="text"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldRow>
  );
}

interface ActionRowProps {
  label: string;
  value?: string;
  children: ReactNode;
}

export function ActionRow({ label, value, children }: ActionRowProps) {
  return (
    <div className="compact-field">
      <div className="compact-field__header">
        <span>{label}</span>
        {value ? <strong>{value}</strong> : null}
      </div>
      <div className="compact-actions">{children}</div>
    </div>
  );
}

interface ToggleGroupRowProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  note?: string;
  children: ReactNode;
  onChange: (checked: boolean) => void;
}

export function ToggleGroupRow({
  label,
  checked,
  disabled = false,
  note,
  children,
  onChange,
}: ToggleGroupRowProps) {
  return (
    <div
      className={[
        "compact-toggle-group",
        checked ? "" : "compact-toggle-group--disabled",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="compact-toggle-group__lead">
        <div className="compact-toggle-group__header">
          <span>{label}</span>
          <button
            type="button"
            className={[
              "desktop-button",
              checked ? "desktop-button--positive" : "desktop-button--danger",
            ]
              .filter(Boolean)
              .join(" ")}
            disabled={disabled}
            aria-pressed={checked}
            onClick={() => onChange(!checked)}
          >
            {checked ? "Enabled" : "Disabled"}
          </button>
        </div>
        {note ? <small>{note}</small> : null}
      </div>
      <div className="compact-toggle-group__controls">{children}</div>
    </div>
  );
}
