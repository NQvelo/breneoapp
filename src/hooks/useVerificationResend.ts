import { useLayoutEffect, useState, type MouseEvent } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  type RegistrationCredentials,
  resendDeadline,
  resendVerificationCode,
  secondsRemaining,
  type VerificationRole,
} from "@/api/auth/emailVerification";
import { isDuplicateEmailError } from "@/api/auth/registration";
import { useTranslation } from "@/contexts/LanguageContext";

export function useVerificationResend(
  role: VerificationRole,
  registration: RegistrationCredentials | null,
  isVerifying: boolean,
  onResent: () => void,
) {
  const { emailVerification: t, auth } = useTranslation();
  const [isResending, setIsResending] = useState(false);
  const deadline = registration ? resendDeadline(role, registration.email) : 0;
  const [seconds, setSeconds] = useState(() => secondsRemaining(deadline));

  // Align ticks to the original send time, including after a background tab resumes.
  useLayoutEffect(() => {
    let timer: number | undefined;
    const tick = () => {
      const remaining = secondsRemaining(deadline);
      setSeconds(remaining);
      if (!remaining) return;
      const nextTick = deadline - (remaining - 1) * 1000;
      timer = window.setTimeout(tick, Math.max(0, nextTick - Date.now()));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [deadline]);

  const canResend =
    seconds === 0 && !isVerifying && !isResending && !!registration?.password;

  const handleResend = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (!canResend || !registration) return;
    setIsResending(true);
    try {
      const { delayed } = await resendVerificationCode(role, registration);
      onResent();
      if (delayed) toast.warning(t.deliveryDelayed);
      else toast.success(t.codeResent);
    } catch (err) {
      const data = axios.isAxiosError(err) ? err.response?.data : undefined;
      toast.error(isDuplicateEmailError(data) ? auth.emailExists : t.resendFailed);
    } finally {
      setIsResending(false);
    }
  };

  const resendText =
    seconds > 0
      ? t.resendCodeIn.replace("{seconds}", String(seconds))
      : isResending
        ? t.sending
        : t.resendCode;

  return { seconds, isResending, canResend, handleResend, resendText };
}
