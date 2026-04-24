interface TextFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function TextField({
  label,
  value,
  placeholder,
  disabled = false,
  onChange,
}: TextFieldProps) {
  return (
    <label className={["field", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <span>{label}</span>
      <input
        className="field__input"
        type="text"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  note: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function RangeField({
  label,
  value,
  min,
  max,
  step,
  note,
  disabled = false,
  onChange,
}: RangeFieldProps) {
  const decimals = step >= 1 ? 0 : step === 0.1 ? 1 : 2;

  return (
    <label className={["field field--range", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <strong>{value.toFixed(decimals)}</strong>
      </div>
      <input
        className="field__range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <small>{note}</small>
    </label>
  );
}

interface ToggleFieldProps {
  label: string;
  checked: boolean;
  note: string;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function ToggleField({
  label,
  checked,
  note,
  disabled = false,
  onChange,
}: ToggleFieldProps) {
  return (
    <label className={["field field--toggle", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <input
          className="field__checkbox"
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
      </div>
      <small>{note}</small>
    </label>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  note: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function SelectField({
  label,
  value,
  options,
  note,
  disabled = false,
  onChange,
}: SelectFieldProps) {
  return (
    <label className={["field", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <strong>{options.find((option) => option.value === value)?.label ?? value}</strong>
      </div>
      <select
        className="field__input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <small>{note}</small>
    </label>
  );
}
