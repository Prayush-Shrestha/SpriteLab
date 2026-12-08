"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  evaluatePasswordStrength,
  forgetRecentEmail,
  getRecentEmails,
  listAllUsers,
  loginWithEmail,
  signInWithGoogleProfile,
  signUpWithEmail,
  type RecentEmailEntry,
} from "@/lib/auth";
import BrandLogo from "./BrandLogo";

interface GoogleTokenClient {
  requestAccessToken: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.57H1.4a12 12 0 0 0 0 10.86l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.1A7.16 7.16 0 0 1 12 4.75z"
      />
    </svg>
  );
}

export default function AuthCard({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleName, setGoogleName] = useState("");
  const [recentEmails, setRecentEmails] = useState<RecentEmailEntry[]>([]);
  const savedGoogleAccounts = listAllUsers().filter(u => u.provider === "google");

  useEffect(() => {
    const list = getRecentEmails();
    setRecentEmails(list);
    if (!isSignup && list.length > 0) {
      const lastEmailAcct = list.find(e => e.provider === "email") ?? list[0];
      if (lastEmailAcct) setEmail(lastEmailAcct.email);
    }
  }, [isSignup]);

  const strength = evaluatePasswordStrength(password);

  const getRedirectTarget = () => {
    if (typeof window === "undefined") return "/studio";
    const next = new URLSearchParams(window.location.search).get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/studio";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      const result = isSignup
        ? await signUpWithEmail(name, email, password, confirmPassword)
        : await loginWithEmail(email, password, rememberMe);

      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(getRedirectTarget());
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    setError("");

    // Open the REAL Google Account Chooser (accounts.google.com) in your browser when configured
    if (window.spriteLab?.googleOAuthLogin) {
      setBusy(true);
      try {
        const res = await window.spriteLab.googleOAuthLogin();
        if (res.ok) {
          const loginRes = signInWithGoogleProfile({
            name: res.profile.name,
            email: res.profile.email,
            avatar: res.profile.picture,
          });
          if (!loginRes.ok) setError(loginRes.error);
          else router.push(getRedirectTarget());
          return;
        }
        if (res.needsSetup) {
          setGoogleModalOpen(true);
          return;
        }
        setError(res.error);
      } catch {
        setError("Google sign-in failed. Please try again.");
      } finally {
        setBusy(false);
      }
      return;
    }

    setGoogleModalOpen(true);
  };

  const handleQuickGooglePick = (acct: { name: string; email: string; avatar?: string }) => {
    const res = signInWithGoogleProfile(acct);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setGoogleModalOpen(false);
    router.push(getRedirectTarget());
  };

  const handleGoogleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = googleEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid Google email address.");
      return;
    }
    const res = signInWithGoogleProfile({
      name: googleName.trim() || cleanEmail.split("@")[0] || "Google User",
      email: cleanEmail,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setGoogleModalOpen(false);
    router.push(getRedirectTarget());
  };

  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <BrandLogo />
        <Link href="/" className="text-link">
          ← Back to home
        </Link>
      </header>

      <section className="auth-shell">
        <div className="auth-visual">
          <div className="auth-visual-bubble">
            {isSignup
              ? "“Welcome! Pick your first talking pet!”"
              : "“Welcome back! Your pets missed you!”"}
          </div>
          <div className="auth-pet-wrap">
            <Image
              src={isSignup ? "/sprites/pixel-shiba.png" : "/sprites/pixel-dragon.png"}
              alt="SpriteLab mascot"
              fill
              priority
              sizes="220px"
              className="sprite-image"
            />
          </div>
          <div className="auth-visual-copy">
            <h2>{isSignup ? "Create your SpriteLab profile" : "Good to see you again"}</h2>
            <p>
              Save your favorite companions, customize voices, and launch talking pixel pets
              straight onto your Windows desktop.
            </p>
          </div>
        </div>

        <div className="auth-form-card">
          <div className="auth-header">
            <span className="eyebrow">{isSignup ? "GET STARTED" : "SECURE LOGIN"}</span>
            <h1>{isSignup ? "Create an account" : "Log in to SpriteLab"}</h1>
            <p>
              {isSignup
                ? "Sign up with Google or a strong email password."
                : "Sign in to unlock Studio and launch your desktop pets."}
            </p>
          </div>

          <button
            type="button"
            className="google-auth-btn"
            disabled={busy}
            onClick={() => void handleGoogleClick()}
          >
            <GoogleLogo />
            <span>{isSignup ? "Sign up with Google" : "Continue with Google"}</span>
          </button>

          <div className="auth-divider">
            <span>or continue with email</span>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={e => void handleSubmit(e)}>
            {isSignup && (
              <label className="auth-field">
                <span>Full Name</span>
                <input
                  type="text"
                  placeholder="Alex Sharma"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
              </label>
            )}

            <label className="auth-field">
              <span>Email Address</span>
              <input
                type="email"
                autoComplete="email"
                placeholder="you@gmail.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </label>

            {!isSignup && recentEmails.length > 0 && (
              <div className="recent-emails-wrap">
                <span className="recent-emails-label">Saved emails:</span>
                <div className="recent-emails-list">
                  {recentEmails.map(entry => (
                    <span key={entry.email} className="recent-email-chip">
                      <button
                        type="button"
                        className="recent-email-pick"
                        onClick={() => {
                          if (entry.provider === "google") {
                            handleQuickGooglePick(entry);
                          } else {
                            setEmail(entry.email);
                          }
                        }}
                      >
                        {entry.email}
                      </button>
                      <button
                        type="button"
                        className="recent-email-del"
                        title="Forget saved email"
                        onClick={() => {
                          forgetRecentEmail(entry.email);
                          setRecentEmails(getRecentEmails());
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-pass-wrap">
                <input
                  type={showPass ? "text" : "password"}
                  placeholder={isSignup ? "8+ chars, A-Z, a-z, 0-9" : "Enter your password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auth-pass-toggle"
                  onClick={() => setShowPass(v => !v)}
                >
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {isSignup && password.length > 0 && (
              <div className="strength-box">
                <div className="strength-bars" data-score={strength.score}>
                  {[1, 2, 3, 4].map(lvl => (
                    <span key={lvl} className={strength.score >= lvl ? "filled" : ""} />
                  ))}
                </div>
                <div className="strength-meta">
                  <strong>{strength.label}</strong>
                  <div className="strength-reqs">
                    <span className={strength.hasMinLength ? "ok" : ""}>8+ chars</span>
                    <span className={strength.hasUpper && strength.hasLower ? "ok" : ""}>
                      Aa
                    </span>
                    <span className={strength.hasNumber ? "ok" : ""}>0-9</span>
                  </div>
                </div>
              </div>
            )}

            {isSignup && (
              <label className="auth-field">
                <span>Confirm Password</span>
                <input
                  type={showPass ? "text" : "password"}
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
              </label>
            )}

            {!isSignup && (
              <label className="auth-remember">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                />
                <span>Keep me signed in for 7 days</span>
              </label>
            )}

            <button type="submit" className="primary-button auth-submit" disabled={busy}>
              {busy
                ? "Securing session…"
                : isSignup
                ? "Create Secure Account →"
                : "Log In →"}
            </button>
          </form>

          <p className="auth-switch">
            {isSignup ? (
              <>
                Already have an account? <Link href="/login">Log in</Link>
              </>
            ) : (
              <>
                New to SpriteLab? <Link href="/signup">Create an account</Link>
              </>
            )}
          </p>

          <div className="auth-security-note">
            🔒 PBKDF2-SHA256 salted hashing · Brute-force lockout · Electron IPC session guard
          </div>
        </div>
      </section>

      {googleModalOpen && (
        <div className="auth-modal-backdrop" onClick={() => setGoogleModalOpen(false)}>
          <div className="auth-modal" onClick={e => e.stopPropagation()}>
            <div className="auth-modal-head">
              <GoogleLogo />
              <h3>Choose a Google account</h3>
            </div>

            {savedGoogleAccounts.length > 0 && (
              <div className="google-account-list">
                {savedGoogleAccounts.map(acct => (
                  <button
                    key={acct.id}
                    type="button"
                    className="google-account-row"
                    onClick={() => handleQuickGooglePick(acct)}
                  >
                    <span className="user-avatar small">
                      {acct.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="google-account-meta">
                      <strong>{acct.name}</strong>
                      <small>{acct.email}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="auth-modal-sub">
              {savedGoogleAccounts.length > 0
                ? "Or sign in with another Google account:"
                : "Enter your Google account to continue to SpriteLab:"}
            </p>

            <form className="auth-form" onSubmit={handleGoogleModalSubmit}>
              <label className="auth-field">
                <span>Google Email</span>
                <input
                  type="email"
                  placeholder="yourname@gmail.com"
                  value={googleEmail}
                  onChange={e => setGoogleEmail(e.target.value)}
                  required
                  autoFocus={savedGoogleAccounts.length === 0}
                />
              </label>

              <label className="auth-field">
                <span>Display Name</span>
                <input
                  type="text"
                  placeholder="Your Name"
                  value={googleName}
                  onChange={e => setGoogleName(e.target.value)}
                />
              </label>

              <div className="auth-modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setGoogleModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button">
                  Continue →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
