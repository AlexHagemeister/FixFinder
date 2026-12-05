import { useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

/** A one-line text box. Label above, hint below. `big` is for editing a headline in place. */
export function TextInput({ id, label, hint, big, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "style"> & { id: string; label?: ReactNode; hint?: ReactNode; big?: boolean }) {
  return (
    <div>
      {label && <label className="ui-field-label" htmlFor={id}>{label}</label>}
      <input id={id} className={big ? "ui-input is-big" : "ui-input"} type="text" autoComplete="off" {...rest} />
      {hint && <p className="ui-small ui-hint">{hint}</p>}
    </div>
  );
}

/** A long text box, like the report text. It grows with its text, so a short draft leaves no empty space. */
export function TextArea({ value, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "style"> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} className="ui-input is-area" value={value} {...rest} />;
}

/** An optional on/off choice with a label that is part of the tap target. */
export function Checkbox({ label, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "style" | "type"> & { label: ReactNode }) {
  return (
    <label className="ui-checkbox">
      <input type="checkbox" {...rest} />
      {label}
    </label>
  );
}
