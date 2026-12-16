import type { ChangeEvent } from "react";

export function SuggestField({
  name,
  options,
  defaultValue,
  value,
  onChange,
  placeholder,
}: {
  name: string;
  options: string[];
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}) {
  const listId = `${name}-suggestions`;
  const isControlled = value !== undefined;

  return (
    <>
      <input
        type="text"
        name={name}
        list={listId}
        placeholder={placeholder}
        className="field-input"
        {...(isControlled
          ? { value, onChange: (e: ChangeEvent<HTMLInputElement>) => onChange?.(e.target.value) }
          : { defaultValue: defaultValue ?? "" })}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </>
  );
}
