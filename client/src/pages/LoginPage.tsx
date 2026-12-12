/**
 * VoxDex sign-in / sign-up entry point.
 * - Signin: email + password, with an "email code instead" fallback link.
 * - Signup: email + password (required, ≥6 chars). Verification happens at /login/verify.
 * - Google OAuth uses the existing snapshot/return mechanism in `authReturn.ts`.
 * - Sign in with Apple is the iOS shell only (App Store 4.8). Web and Android
 *   keep the Google button and do not render Apple.
 * The `emailAuthInProgressRef` blocks the OAuth-return effect from racing any
 * email-flow submit while we navigate to the verify page.
 */
import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { Capacitor } from "@capacitor/core";
import { getSupabase } from "@/lib/supabase";
import { isNativeApp, NATIVE_OAUTH_SETTLED_EVENT, openNativeOAuth } from "@/lib/nativeOAuth";
import { nativeOAuthLaunchForPlatform } from "@/lib/nativeOAuthLaunch";
import { useAuth } from "@/contexts/AuthContext";
import {
  redirectAfterLogin,
  stashAuthReturnSnapshot,
  hasPendingAuthReturnSnapshot,
  clearStaleAuthReturnSnapshotOnDirectVisit,
  markAuthNavIntent,
} from "@/lib/authReturn";
import { setPending } from "@/lib/pendingAuth";
import { mapAuthError } from "@/lib/authErrors";
import {
  AppleSignIn,
  createAppleRawNonce,
  isAppleSignInAvailable,
  isAppleSignInCancel,
  sha256Hex,
} from "@/lib/appleSignIn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Mail, Chrome } from "lucide-react";
import { VoxDexLogo } from "@/components/VoxDexLogo";
import type { AuthReason } from "@/lib/authReturn";
import { SignupReasonModal } from "@/components/auth/SignupReasonModal";
import { logFunnelEvent } from "@/lib/funnelTelemetry";
import { parseAuthReason, signupFormCopy } from "@/lib/signupReasonCopy";

/**
 * Cooldown (seconds) applied after any email-code send attempt. Prevents a user
 * who doesn't receive the code immediately from re-clicking and burning through
 * Supabase's project-wide email send rate limit. Matches VerifyPage's cadence.
 */
const OTP_COOLDOWN_S = 30;

/** Apple mark for the HIG Sign in with Apple button. Color follows the label. */
function AppleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M12.152 6.896c-.948 0-2.036-1.137-3.357-1.137-1.72 0-3.313 1.066-4.196 2.71-1.79 3.106-.457 7.705 1.286 10.222.853 1.23 1.87 2.613 3.207 2.56 1.286-.05 1.777-.832 3.334-.832 1.557 0 1.997.832 3.364.805 1.384-.026 2.26-1.254 3.107-2.49.98-1.43 1.384-2.813 1.41-2.885-.03-.013-2.707-1.038-2.737-4.12-.026-2.58 2.107-3.82 2.203-3.885-1.2-1.763-3.064-1.96-3.73-2.002-1.7-.137-3.12.94-3.891.94zm2.803-2.55c.7-.85 1.174-2.03 1.044-3.21-1.01.04-2.23.673-2.954 1.52-.65.75-1.22 1.95-1.066 3.1 1.126.087 2.276-.57 2.976-1.41z" />
    </svg>
  );
}

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const { user, profile, loading: authLoading, profileLoading } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const initialReason = parseAuthReason(params.get("reason"));
  const [isLogin, setIsLogin] = useState(params.get("mode") !== "signup");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState<AuthReason | null>(initialReason);
  // Survives modal dismiss so the card heading stays specific after Join free.
  const [formReason, setFormReason] = useState<AuthReason | null>(initialReason);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [fieldError, setFieldError] = useState<{
    field: "email" | "password" | "form";
    message: string;
    code?: string;
  } | null>(null);
  /** Prevents OAuth redirect effect from consuming snapshot while any email-flow submit is in flight. */
  const emailAuthInProgressRef = useRef(false);
  /** Refocus target after SignupReasonModal dismissal. */
  const emailInputRef = useRef<HTMLInputElement>(null);

  // On direct /login visit (bookmark, refresh, external link) drop any stale snapshot so
  // a successful sign-in doesn't kick the user to an unrelated prior-session page.
  // navigateToLogin() and the Google OAuth handler both call markAuthNavIntent() before
  // redirecting, so intentional auth flows survive this cleanup.
  useEffect(() => {
    clearStaleAuthReturnSnapshotOnDirectVisit();
  }, []);

  // Funnel baseline: one signup_started per LoginPage mount, on first entry
  // into signup mode (toggling login/signup tabs doesn't re-log).
  const signupStartedLoggedRef = useRef(false);
  useEffect(() => {
    if (isLogin || signupStartedLoggedRef.current) return;
    signupStartedLoggedRef.current = true;
    logFunnelEvent("signup_started", "login", { reason });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLogin]);

  // Google OAuth returns here with a session. Un-onboarded users go straight
  // to welcome — never via / (avoids a flash of home before NewUserGate).
  useEffect(() => {
    if (authLoading || profileLoading || !user) return;
    if (window.location.pathname !== "/login") return;
    if (emailAuthInProgressRef.current) return;
    if (profile && !profile.onboardingCompletedAt) {
      setLocation("/login/welcome", { replace: true });
      return;
    }
    if (!hasPendingAuthReturnSnapshot()) return;
    redirectAfterLogin(setLocation);
  }, [user, profile, authLoading, profileLoading, setLocation]);

  // Keep mode in sync with the querystring (mainly for the Edit-email return from /login/verify).
  useEffect(() => {
    const handler = () => {
      const next = new URLSearchParams(window.location.search);
      setIsLogin(next.get("mode") !== "signup");
      const qsEmail = next.get("email");
      if (qsEmail) setEmail(qsEmail);
      const nextReason = parseAuthReason(next.get("reason"));
      setReason(nextReason);
      setFormReason(nextReason);
    };
    window.addEventListener("popstate", handler);
    return () => window.removeEventListener("popstate", handler);
  }, []);

  useEffect(() => {
    if (!isNativeApp()) return;
    const onSettled = () => setGoogleLoading(false);
    window.addEventListener(NATIVE_OAUTH_SETTLED_EVENT, onSettled);
    return () => window.removeEventListener(NATIVE_OAUTH_SETTLED_EVENT, onSettled);
  }, []);

  // Email-code cooldown ticker. Decremented each second; the send button/link
  // stay disabled until it reaches 0.
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const id = setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [otpCooldown]);

  const sendOtp = async (targetEmail: string): Promise<boolean> => {
    setOtpSending(true);
    // Start the cooldown up front so a failed send (e.g. rate limit) still locks
    // the button; a successful send navigates away to /login/verify anyway.
    setOtpCooldown(OTP_COOLDOWN_S);
    emailAuthInProgressRef.current = true;
    try {
      const supabase = await getSupabase();
      const { error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setPending(targetEmail, "otp");
      toast("Check your email", {
        description: `We sent a 6-digit code to ${targetEmail}.`,
      });
      setLocation("/login/verify");
      return true;
    } catch (err) {
      const mapped = mapAuthError(err);
      toast.error(mapped.message, { description: mapped.suggestion });
      return false;
    } finally {
      setOtpSending(false);
      emailAuthInProgressRef.current = false;
    }
  };

  const handleEmailCodeFallback = async () => {
    if (!email) {
      setFieldError({ field: "email", message: "Enter your email above first." });
      return;
    }
    setFieldError(null);
    await sendOtp(email);
  };

  const isObfuscatedExistingSignup = (
    signupData: { user?: { identities?: unknown } | null; session?: unknown | null } | null | undefined,
  ): boolean => {
    if (signupData?.session) return false;
    const identities = signupData?.user?.identities;
    return Array.isArray(identities) && identities.length === 0;
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setLoading(true);
    emailAuthInProgressRef.current = true;

    try {
      const supabase = await getSupabase();

      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          const mapped = mapAuthError(error);

          // email_not_confirmed → silently resend a signup OTP and continue to /login/verify.
          if (mapped.code === "email_not_confirmed") {
            try {
              await supabase.auth.resend({ type: "signup", email });
              setPending(email, "password_signup");
              toast("Verify your email to continue", {
                description: "We just sent you a fresh 6-digit code.",
              });
              setLocation("/login/verify");
              return;
            } catch (resendErr) {
              const m = mapAuthError(resendErr);
              toast.error(m.message, { description: m.suggestion });
              return;
            }
          }

          // invalid_credentials → inline error with email-code link suggestion.
          if (mapped.code === "invalid_credentials") {
            setFieldError({
              field: "password",
              message: mapped.message,
              code: mapped.code,
            });
            return;
          }

          throw error;
        }

        toast.success("Welcome back!", { description: "You've successfully signed in." });
        redirectAfterLogin(setLocation);
      } else {
        // Signup path — password required.
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) {
          const mapped = mapAuthError(error);
          if (mapped.code === "user_already_registered") {
            setFieldError({
              field: "form",
              message: mapped.message,
              code: mapped.code,
            });
            return;
          }
          throw error;
        }

        // Supabase anti-enumeration behavior: duplicate signups can return a
        // user object with empty identities and no error.
        if (isObfuscatedExistingSignup(data)) {
          setFieldError({
            field: "form",
            message: "This email is already registered. Sign in to continue.",
            code: "user_already_registered",
          });
          return;
        }

        // Supabase will return user + null session when email confirmation is on.
        // Either way, we route to the verify page; AuthContext will pick up the session
        // when the user submits the OTP.
        if (data?.user || data?.session) {
          setPending(email, "password_signup");
          toast("Account created", {
            description: `We sent a 6-digit code to ${email}.`,
          });
          setLocation("/login/verify");
          return;
        }

        // Defensive fallback: some anti-enumeration configurations can return
        // no explicit error and no new user/session on duplicate signup.
        setFieldError({
          field: "form",
          message: "This email is already registered. Sign in to continue.",
          code: "user_already_registered",
        });
        return;
      }
    } catch (error: unknown) {
      const mapped = mapAuthError(error);
      toast.error(mapped.message, { description: mapped.suggestion });
    } finally {
      emailAuthInProgressRef.current = false;
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    const platform = Capacitor.getPlatform();
    const launch = nativeOAuthLaunchForPlatform(platform, window.location.origin);
    const native = launch.kind !== "web-redirect";
    if (native) setGoogleLoading(true);
    try {
      // Snapshot was written when the user opened /login via navigateToLogin; only stash if missing
      // (e.g. bookmarked /login) so we do not overwrite a good stash with "/".
      if (!hasPendingAuthReturnSnapshot()) {
        stashAuthReturnSnapshot();
      }
      // Full-page OAuth redirect remounts LoginPage on return; mark the intent so the
      // direct-visit cleanup doesn't discard the fresh snapshot.
      markAuthNavIntent();
      const supabase = await getSupabase();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          // Allowlist com.voxdex.app://login in Supabase → Authentication → URL Configuration.
          // Web stays a same-tab redirect. Android opens the system browser.
          // iOS (platform === "ios") opens ASWebAuthenticationSession. Both native
          // platforms return through that same URL and finish PKCE in nativeOAuth.ts.
          // Google rejects OAuth inside the WebView (disallowed_useragent).
          redirectTo: launch.redirectTo,
          skipBrowserRedirect: launch.skipBrowserRedirect,
        },
      });

      if (error) throw error;
      if (native) {
        if (!data?.url) {
          throw new Error("Google did not return a sign-in URL.");
        }
        await openNativeOAuth(data.url, launch);
        return;
      }
    } catch (error: unknown) {
      if (native) setGoogleLoading(false);
      const mapped = mapAuthError(error);
      toast.error("Google sign-in failed", { description: mapped.message });
    }
  };

  const handleAppleAuth = async () => {
    if (!isAppleSignInAvailable()) return;
    setAppleLoading(true);
    try {
      // Same pre-steps as Google: keep a return snapshot, and mark the intent
      // so the direct-visit cleanup does not drop it when the sheet returns.
      if (!hasPendingAuthReturnSnapshot()) {
        stashAuthReturnSnapshot();
      }
      markAuthNavIntent();
      const rawNonce = createAppleRawNonce();
      const nonce = await sha256Hex(rawNonce);
      const result = await AppleSignIn.signIn({ nonce });
      if (!result.identityToken) {
        throw new Error("Apple did not return an identity token.");
      }
      const supabase = await getSupabase();
      const { error } = await supabase.auth.signInWithIdToken({
        provider: "apple",
        token: result.identityToken,
        nonce: rawNonce,
      });
      if (error) throw error;
      // The session lands in AuthContext. The effect above — the same one that
      // finishes native Google sign-in — sends new accounts to welcome and
      // everyone else through redirectAfterLogin.
    } catch (error: unknown) {
      if (isAppleSignInCancel(error)) return;
      const mapped = mapAuthError(error);
      toast.error("Apple sign-in failed", { description: mapped.message });
    } finally {
      setAppleLoading(false);
    }
  };

  const dismissReason = () => {
    // Strip ?reason= but preserve mode/email/etc. so the URL stays a
    // valid deep link to the LoginPage and a refresh doesn't re-show
    // the modal.
    const next = new URLSearchParams(window.location.search);
    next.delete("reason");
    const q = next.toString();
    const newUrl =
      window.location.pathname + (q ? `?${q}` : "") + window.location.hash;
    window.history.replaceState(null, "", newUrl);
    setReason(null);
    // Defer focus to next tick so the modal unmounts and Radix
    // releases its focus trap before we move focus to the email input.
    setTimeout(() => emailInputRef.current?.focus(), 0);
  };

  // Mode switches only — SignupReasonModal calls onDismiss after its close
  // animation so the Radix backdrop is torn down before we unmount it.
  const handleContinueToSignUp = () => {
    setIsLogin(false);
  };

  const handleSwitchToSignIn = () => {
    setIsLogin(true);
  };

  const submitDisabled = loading || otpSending || googleLoading || appleLoading;
  const showAppleSignIn = isAppleSignInAvailable();
  const formCopy = signupFormCopy(isLogin, formReason);

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-background pl-[max(1rem,var(--safe-area-inset-left,_0px))] pr-[max(1rem,var(--safe-area-inset-right,_0px))] pt-[max(1rem,var(--safe-area-inset-top,_0px))] pb-[max(1rem,var(--safe-area-inset-bottom,_0px))]"
      data-android-keyboard-scroll=""
    >
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <VoxDexLogo size={48} />
            <span className="font-serif font-bold text-3xl">VoxDex</span>
          </div>
          <p className="text-muted-foreground">The global trend index for people and events shaping the world.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle data-testid="login-heading" className="text-xl leading-snug sm:text-2xl">
              {formCopy.title}
            </CardTitle>
            <CardDescription data-testid="login-subtext">
              {formCopy.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {showAppleSignIn ? (
              <Button
                type="button"
                className="w-full gap-2 border-black bg-black text-white hover:bg-black hover:text-white dark:border-white dark:bg-white dark:text-black dark:hover:bg-white dark:hover:text-black"
                onClick={handleAppleAuth}
                disabled={submitDisabled}
                data-testid="button-apple-signin"
              >
                <AppleLogo className="h-5 w-5" />
                {appleLoading ? "Opening Apple…" : "Continue with Apple"}
              </Button>
            ) : null}
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={handleGoogleAuth}
              disabled={submitDisabled}
              data-testid="button-google-signin"
            >
              <Chrome className="h-5 w-5" />
              {googleLoading ? "Opening Google…" : "Continue with Google"}
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">Or continue with email</span>
              </div>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  ref={emailInputRef}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldError?.field === "email") setFieldError(null);
                  }}
                  required
                  data-testid="input-email"
                />
                {fieldError?.field === "email" ? (
                  <p role="alert" className="text-sm text-destructive">
                    {fieldError.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldError?.field === "password") setFieldError(null);
                  }}
                  required
                  minLength={8}
                  data-testid="input-password"
                />
                {fieldError?.field === "password" ? (
                  <p role="alert" className="text-sm text-destructive">
                    {fieldError.message}{" "}
                    {fieldError.code === "invalid_credentials" ? (
                      <button
                        type="button"
                        onClick={handleEmailCodeFallback}
                        disabled={otpSending || otpCooldown > 0}
                        className="underline underline-offset-2 hover:text-foreground disabled:no-underline disabled:opacity-60"
                        data-testid="link-inline-email-code"
                      >
                        {otpCooldown > 0
                          ? `Try email code in ${otpCooldown}s`
                          : "Use an email code instead."}
                      </button>
                    ) : null}
                  </p>
                ) : isLogin ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleEmailCodeFallback}
                      disabled={otpSending || otpCooldown > 0}
                      className="text-xs text-primary underline underline-offset-2 hover:opacity-80 disabled:no-underline disabled:opacity-60"
                      data-testid="button-use-email-code"
                    >
                      {otpSending
                        ? "Sending code…"
                        : otpCooldown > 0
                          ? `Resend code in ${otpCooldown}s`
                          : "Sign in with email code instead"}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">At least 8 characters.</p>
                )}
              </div>

              {fieldError?.field === "form" ? (
                <p role="alert" className="text-sm text-destructive">
                  {fieldError.message}{" "}
                  {fieldError.code === "user_already_registered" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsLogin(true);
                        setFieldError(null);
                      }}
                      className="underline underline-offset-2 hover:text-foreground"
                      data-testid="link-signin-instead"
                    >
                      Sign in instead.
                    </button>
                  ) : null}
                </p>
              ) : null}

              <Button
                type="submit"
                className="w-full gap-2"
                disabled={submitDisabled}
                data-testid="button-email-submit"
              >
                <Mail className="h-4 w-4" />
                {loading ? "Please wait..." : isLogin ? "Sign in" : "Sign up"}
              </Button>

              {!isLogin ? (
                <p className="mt-3 text-center text-xs text-muted-foreground leading-snug">
                  By continuing, you agree to our{" "}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-native-external=""
                    className="text-primary underline underline-offset-2 hover:text-foreground"
                  >
                    Terms of Service
                  </a>{" "}
                  and{" "}
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-native-external=""
                    className="text-primary underline underline-offset-2 hover:text-foreground"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              ) : null}
            </form>

            <div className="text-center text-sm">
              <button
                type="button"
                onClick={() => {
                  setIsLogin(!isLogin);
                  setFieldError(null);
                }}
                className="text-primary hover:underline"
                data-testid="button-toggle-mode"
              >
                {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
              </button>
            </div>

            <div className="text-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation("/")}
                data-testid="button-back-home"
              >
                Back to Vote
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      {reason !== null ? (
        <SignupReasonModal
          reason={reason}
          onDismiss={dismissReason}
          onContinueToSignUp={handleContinueToSignUp}
          onSwitchToSignIn={handleSwitchToSignIn}
        />
      ) : null}
    </div>
  );
}
