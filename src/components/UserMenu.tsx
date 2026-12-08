"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getCurrentUser, logoutUser, type SpriteLabUser } from "@/lib/auth";

export default function UserMenu({ variant = "nav" }: { variant?: "nav" | "sidebar" }) {
  const [user, setUser] = useState<SpriteLabUser | null>(null);

  useEffect(() => {
    const sync = () => setUser(getCurrentUser());
    sync();
    window.addEventListener("spritelab-auth-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("spritelab-auth-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const handleLogout = () => {
    void window.spriteLab?.clearAllPets().catch(() => {});
    logoutUser();
  };

  if (variant === "sidebar") {
    if (!user) {
      return (
        <div className="sidebar-auth">
          <Link href="/login" className="sidebar-auth-btn">
            Log in
          </Link>
          <Link href="/signup" className="sidebar-auth-btn primary">
            Sign up
          </Link>
        </div>
      );
    }

    return (
      <div className="sidebar-user">
        <div className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</div>
        <div className="user-meta">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </div>
        <button
          type="button"
          className="user-logout-btn"
          title="Log out"
          onClick={handleLogout}
        >
          Out
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="nav-auth-links">
        <Link href="/login" className="nav-text-btn">
          Log in
        </Link>
        <Link href="/signup" className="secondary-button nav-cta">
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="nav-user-chip">
      <span className="user-avatar small">{user.name.slice(0, 1).toUpperCase()}</span>
      <span className="nav-user-name">{user.name}</span>
      <button type="button" className="nav-logout" onClick={handleLogout}>
        Log out
      </button>
    </div>
  );
}
