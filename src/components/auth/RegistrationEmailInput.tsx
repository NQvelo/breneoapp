import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/contexts/LanguageContext";

interface RegistrationEmailInputProps {
  id?: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  duplicate: boolean;
  onChange: (value: string) => void;
}

export function RegistrationEmailInput({
  id = "email",
  value,
  placeholder,
  disabled,
  duplicate,
  onChange,
}: RegistrationEmailInputProps) {
  const t = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (duplicate && !disabled) input.current?.focus();
  }, [duplicate, disabled]);

  return (
    <>
      <Input
        ref={input}
        id={id}
        type="email"
        autoComplete="email"
        placeholder={placeholder}
        className="mt-1 h-[3.2rem] aria-[invalid=true]:border-destructive"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        disabled={disabled}
        aria-invalid={duplicate}
        aria-describedby={duplicate ? `${id}-error` : undefined}
      />
      {duplicate && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">
          {t.auth.emailExists}
        </p>
      )}
    </>
  );
}
