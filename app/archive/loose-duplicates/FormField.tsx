import { cloneElement, isValidElement, useEffect, useId, useState, type ReactNode } from "react";

type ControlProps = {
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

type Props = {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
};

export function FormField({ label, htmlFor, hint, error, required = false, children }: Props) {
  const generatedId = useId();
  const hintId = hint ? `${generatedId}-hint` : undefined;
  const errorId = error ? `${generatedId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (!error) return;
    setShaking(true);
    const t = window.setTimeout(() => setShaking(false), 450);
    return () => window.clearTimeout(t);
  }, [error]);

  const control = isValidElement<ControlProps>(children)
    ? cloneElement(children, {
        id: children.props.id ?? htmlFor,
        "aria-invalid": error ? true : children.props["aria-invalid"],
        "aria-describedby": [children.props["aria-describedby"], describedBy].filter(Boolean).join(" ") || undefined,
      })
    : children;

  return (
    <div className={`ui-form-field${error ? " ui-form-field--error" : ""}${shaking ? " scag-shake" : ""}`}>
      <label htmlFor={htmlFor}>
        {label}
        {required ? <span className="ui-form-field__required" aria-hidden="true"> *</span> : null}
      </label>
      {control}
      {error ? <p id={errorId} className="ui-form-field__error" role="alert">{error}</p> : null}
      {!error && hint ? <p id={hintId} className="ui-form-field__hint">{hint}</p> : null}
    </div>
  );
}
