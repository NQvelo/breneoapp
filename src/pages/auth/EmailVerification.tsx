import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import apiClient from "@/api/auth/apiClient";
import { API_ENDPOINTS } from "@/api/auth/endpoints";
import { clearRegistration, pendingRegistration } from "@/api/auth/emailVerification";
import { useVerificationResend } from "@/hooks/useVerificationResend";
import { isDuplicateEmailError } from "@/api/auth/registration";
import axios from "axios";
import { AuthCoverImage } from "@/components/auth/AuthCoverImage";
import { AuthPageHeader } from "@/components/auth/AuthPageHeader";
import { useTranslation } from "@/contexts/LanguageContext";

const EmailVerification: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [code, setCode] = useState<string[]>(["", "", "", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [resendPassword, setResendPassword] = useState("");
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const { emailVerification: t, resetPassword, auth } = useTranslation();

  const userEmail = sessionStorage.getItem("tempEmail");
  const academyEmail = sessionStorage.getItem("tempAcademyEmail");
  const isAcademy = location.state?.isAcademy ?? (!userEmail && !!academyEmail);
  const role = isAcademy ? "academy" : "user";
  const email = location.state?.email || (isAcademy ? academyEmail : userEmail);
  const password =
    !isAcademy && email === userEmail ? sessionStorage.getItem("tempPassword") : null;
  const registration = email ? pendingRegistration(role, email) : null;
  const { seconds, isResending, canResend, handleResend, resendText } =
    useVerificationResend(
      role,
      registration && !registration.password
        ? { ...registration, password: resendPassword }
        : registration,
      isLoading,
      () => {
        setCode(["", "", "", "", "", ""]);
        requestAnimationFrame(() => inputRefs.current[0]?.focus());
      },
    );

  useEffect(() => {
    document.title = t.pageTitle;
  }, [t.pageTitle]);

  // ✅ Helper function for auto-login using AuthContext
  const loginAndNavigate = async () => {
    if (!email || !password) {
      toast.error(t.sessionExpired);
      navigate("/auth/login");
      return;
    }
    try {
      console.log("Attempting auto-login with:", {
        email,
        passwordLength: password.length,
      });

      // Use AuthContext login function instead of direct API call
      await login(email, password);

      toast.success(t.loggedIn);

      // Navigation is handled by AuthContext
    } catch (loginErr) {
      console.error("Auto-login failed:", loginErr);

      // More detailed error logging
      if (axios.isAxiosError(loginErr)) {
        console.error("Login error details:", {
          status: loginErr.response?.status,
          statusText: loginErr.response?.statusText,
          data: loginErr.response?.data,
          url: loginErr.config?.url,
          method: loginErr.config?.method,
        });
      }

      toast.error(t.loginFailed);
      navigate("/auth/login");
    }
  };

  const handleCodeChange = (index: number, value: string) => {
    // Only allow digits
    if (value && !/^\d$/.test(value)) return;

    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);

    // Auto-focus next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    // Handle backspace to go to previous input
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text").trim();
    
    // Only process if it's a 6-digit number
    if (/^\d{6}$/.test(pastedData)) {
      const newCode = pastedData.split("");
      setCode(newCode);
      
      // Focus the last input
      inputRefs.current[5]?.focus();
      
      toast.success(t.codePasted);
    } else {
      toast.error(t.invalidPaste);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || isResending) return;
    if (!email) {
      toast.error(t.emailMissing);
      navigate("/ka/start");
      return;
    }

    const codeString = code.join("");
    if (codeString.length !== 6) {
      toast.error(resetPassword.enterCode);
      return;
    }

    setIsLoading(true);
    try {
      // Choose the correct API endpoint based on whether it's academy verification
      const verifyEndpoint = isAcademy
        ? API_ENDPOINTS.AUTH.VERIFY_ACADEMY_EMAIL
        : API_ENDPOINTS.AUTH.VERIFY_CODE;

      // Step 1: Try to verify email
      await apiClient.post(verifyEndpoint, {
        email,
        code: codeString,
      });

      clearRegistration(role, email);
      if (isAcademy) {
        // For academy, just redirect to login page
        toast.success(t.success);
        navigate("/auth/login");
      } else {
        // For regular users, proceed to auto-login if password is available
        if (password) {
          await loginAndNavigate();
        } else {
          toast.success(t.success);
          navigate("/auth/login");
        }
      }
    } catch (err: unknown) {
      const data = axios.isAxiosError(err) ? err.response?.data : undefined;
      // Another signup may have completed while the verification code was pending.
      if (isDuplicateEmailError(data)) {
        clearRegistration(role, email);
        toast.error(auth.emailExists);
        navigate("/auth/login", { replace: true });
        return;
      }
      const detail = data?.detail || data?.message || data?.error || data?.email?.[0];
      toast.error(typeof detail === "string" && detail ? detail : t.failed);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex flex-1">
        <div className="w-full lg:w-1/2 flex flex-col bg-background">
          <AuthPageHeader />
          <div className="flex flex-1 items-center justify-center px-8 pb-8">
            <div className="w-full max-w-md">
              <h1 className="text-3xl font-semibold text-foreground mb-2">
                {t.title}
              </h1>
              <p className="text-muted-foreground mb-8">
                {isAcademy ? t.academyInstructions : t.instructions}
                {email && <span className="break-all"> ({email})</span>}
              </p>

              <form onSubmit={handleVerify} className="space-y-6">
                <div className="w-full sm:w-[23.5rem]">
                  <div className="flex gap-2 sm:gap-2">
                    {code.map((digit, index) => (
                      <Input
                        key={index}
                        ref={(el) => (inputRefs.current[index] = el)}
                        type="text"
                        inputMode="numeric"
                        className="flex-1 sm:flex-none h-12 sm:h-14 w-0 sm:w-14 text-center text-xl sm:text-2xl font-semibold"
                        value={digit}
                        onChange={(e) => handleCodeChange(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onPaste={index === 0 ? handlePaste : undefined}
                        maxLength={1}
                        required
                        disabled={isLoading || isResending}
                        autoFocus={index === 0}
                      />
                    ))}
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full sm:w-[23.5rem] h-12 sm:h-14 bg-[#00BFFF] text-white hover:bg-[#00BFFF]/90"
                  disabled={isLoading || isResending}
                >
                  {isLoading ? resetPassword.verifying : t.verify}
                </Button>
              </form>

              {registration && (
                <div className="mt-6 space-y-3 text-center text-sm text-muted-foreground sm:w-[23.5rem]">
                  {!registration.password && seconds === 0 && (
                    <label className="block text-left">
                      {t.reenterPassword}
                      <Input
                        type="password"
                        autoComplete="new-password"
                        value={resendPassword}
                        onChange={(event) => setResendPassword(event.target.value)}
                        disabled={isLoading || isResending}
                      />
                    </label>
                  )}
                  {canResend ? (
                    <a
                      href="#resend-code"
                      className="font-medium text-primary underline underline-offset-4"
                      onClick={handleResend}
                    >
                      {resendText}
                    </a>
                  ) : (
                    <span role={seconds > 0 ? "timer" : undefined} className="tabular-nums">
                      {resendText}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="hidden lg:flex lg:w-1/2 items-center justify-center p-5">
          <AuthCoverImage src="/lovable-uploads/future.png" />
        </div>
      </div>
    </div>
  );
};

export default EmailVerification;
