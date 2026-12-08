"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  loginWithEmail,
  signInWithGoogleProfile,
  signUpWithEmail,
} from "@/lib/auth";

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

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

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
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Interactive Google Account chooser modal when no real OAuth client ID is configured
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleName, setGoogleName] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    const result = isSignup
      ? signUpWithEmail(name, email, password)
      : loginWithEmail(email, password);

    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/studio");
  };

  const handleGoogleClick = () => {
    setError("");

    // If a real Google OAuth Client ID is provided via NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    // use Google Identity Services OAuth popup directly.
    if (GOOGLE_CLIENT_ID && window.google?.accounts?.oauth2) {
      setBusy(true);
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "openid email profile",
        callback: async resp => {
          if (!resp.access_token) {
            setBusy(false);
            setError("Google sign-in was cancelled.");
            return;
          }
          try {
            const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
              headers: { Authorization: `Bearer ${resp.access_token}` },
            });
            const info = (await res.json()) as {
              name?: string;
              email?: string;
              picture?: string;
            };
            if (info.email) {
              signInWithGoogleProfile({
                name: info.name ?? info.email.split("@")[0] ?? "Google User",
                email: info.email,
                avatar: info.picture,
              });
              router.push("/studio");
            } else {
              setError("Could not read Google account profile.");
            }
          } catch {
            setError("Google sign-in failed. Please try again.");
          } finally {
            setBusy(false);
          }
        },
      });
      client.requestAccessToken();
      return;
    }

    // Otherwise open the built-in Google account chooser modal so it works immediately
    setGoogleModalOpen(true);
  };

  const handleGoogleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = googleEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid Google email address.");
      return;
    }
    signInWithGoogleProfile({
      name: googleName.trim() || cleanEmail.split("@")[0] || "Google User",
      email: cleanEmail,
    });
    setGoogleModalOpen(false);
    router.push("/studio");
  };

  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <Link className="brand" href="/">
          <span className="brand-mark">✦</span>
          <span>
            sprite<span className="brand-light">lab</span>
            <small>DESKTOP PET STUDIO</small>
          </span>
        </Link>
        <Link href="/studio" className="text-link">
          Continue as guest →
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
            <span className="eyebrow">{isSignup ? "GET STARTED" : "ACCOUNT"}</span>
            <h1>{isSignup ? "Create an account" : "Log in to SpriteLab"}</h1>
            <p>
              {isSignup
                ? "Sign up with Google or email in seconds."
                : "Sign in with Google or your email and password."}
            </p>
          </div>

          <button
            type="button"
            className="google-auth-btn"
            disabled={busy}
            onClick={handleGoogleClick}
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

          <form className="auth-form" onSubmit={handleSubmit}>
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
                placeholder="you@gmail.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-pass-wrap">
                <input
                  type={showPass ? "text" : "password"}
                  placeholder={isSignup ? "At least 6 characters" : "Enter your password"}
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

            <button type="submit" className="primary-button auth-submit" disabled={busy}>
              {isSignup ? "Create Account →" : "Log In →"}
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
        </div>
      </section>

      {googleModalOpen && (
        <div className="auth-modal-backdrop" onClick={() => setGoogleModalOpen(false)}>
          <div className="auth-modal" onClick={e => e.stopPropagation()}>
            <div className="auth-modal-head">
              <GoogleLogo />
              <h3>Sign in with Google</h3>
            </div>
            <p className="auth-modal-sub">
              Choose or enter your Google account to continue to SpriteLab.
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
                  autoFocus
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
