import type { ReactNode } from "react";

type Props = {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
};

export function FormField({ label, htmlFor, hint, error, required = false, children }: Props) {
  return (
    <div className="ui-form-field">
      <label htmlFor={htmlFor}>{label}{required ? <span className="ui-form-field__required" aria-hidden="true"> *</span> : null}</label>
      {children}
      {error ? <p className="ui-form-field__error">{error}</p> : null}
      {!error && hint ? <p className="ui-form-field__hint">{hint}</p> : null}
    </div>
  );
}
