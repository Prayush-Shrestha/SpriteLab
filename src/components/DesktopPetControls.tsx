"use client";
import { useEffect, useState } from "react";
import type { Sprite } from "@/data/sprites";
import type { PetSize, PetSummaryState } from "@/types/desktop";
import { logAuditEvent } from "@/lib/analytics";
import { getCurrentUser } from "@/lib/auth";

export default function DesktopPetControls({
  sprite,
  visible,
  onVisibility,
}: {
  sprite: Sprite | null;
  visible: boolean;
  onVisibility: (visible: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const [sayText, setSayText] = useState("");
  const [nowSecTick, setNowSecTick] = useState(0);
  const [petInfo, setPetInfo] = useState<PetSummaryState>({
    visible,
    spriteId: null,
    activeName: null,
    count: 0,
    chaseMouse: false,
    sleeping: false,
    muted: false,
    voiceEnabled: true,
    size: "medium",
  });

  useEffect(() => {
    const api = window.spriteLab;
    if (!api) return;
    api
      .getPetState()
      .then(state => {
        setPetInfo(state);
        onVisibility(state.visible);
      })
      .catch(() => {});

    const unsub = api.onPetStateChanged?.(state => {
      setPetInfo(state);
      onVisibility(state.visible);
      if (state.count === 0) setWarning("");
    });
    return () => unsub?.();
  }, [onVisibility]);

  // Auto-clear transient status message after 4 seconds
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(t);
  }, [message]);

  // Smooth 1s countdown refresh while Focus timer is active
  useEffect(() => {
    if (!petInfo.focusActive) return;
    const id = window.setInterval(() => {
      setNowSecTick(t => t + 1);
      window.spriteLab?.getPetState().then(setPetInfo).catch(() => {});
    }, 1000);
    return () => window.clearInterval(id);
  }, [petInfo.focusActive]);
  void nowSecTick;

  const run = async (fn: () => Promise<PetSummaryState>, successMsg: string) => {
    if (!window.spriteLab) return;
    setBusy(true);
    setMessage("");
    setWarning("");
    try {
      const state = await fn();
      setPetInfo(state);
      onVisibility(state.visible);
      if (state.blocked) {
        setWarning(
          state.reason ??
            "Another pet is already on your desktop, so you cannot add another one."
        );
      } else {
        setMessage(successMsg);
      }
    } catch {
      setWarning("Could not update desktop pet.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.spriteLab) return;
    const text = sayText.trim();
    setSayText("");
    const u = getCurrentUser();
    if (u) {
      logAuditEvent({
        type: "pet_spoke",
        email: u.email,
        name: u.name,
        status: "success",
        detail: text ? `Made pet say "${text}"` : "Triggered random pet voice line",
        petId: petInfo.spriteId ?? undefined,
      });
    }
    void run(
      () => window.spriteLab!.sayPet(text || undefined),
      text ? `Pet said: "${text}"` : "Pet spoke a new line!"
    );
  };

  const active = petInfo.count > 0;
  const isMuted = Boolean(petInfo.muted);
  const voiceOn = petInfo.voiceEnabled !== false;

  return (
    <div className="desktop-controls">
      <button
        type="button"
        className="primary-button desktop-button"
        disabled={!sprite || busy}
        onClick={() => {
          if (!sprite) return;
          const u = getCurrentUser();
          void run(async () => {
            const st = await window.spriteLab!.showPet(sprite.id);
            if (!st.blocked && u) {
              logAuditEvent({
                type: "pet_launched",
                email: u.email,
                name: u.name,
                status: "success",
                detail: `Launched ${sprite.name} on desktop`,
                petId: sprite.id,
              });
            }
            return st;
          }, `${sprite.name} is alive & talking on your desktop!`);
        }}
      >
        ✦ Launch on Desktop
      </button>

      {warning && (
        <div className="pet-warning-banner" role="alert">
          <div className="pet-warning-text">
            <span>⚠️</span>
            <span>{warning}</span>
          </div>
          {sprite && petInfo.count > 0 && petInfo.spriteId !== sprite.id && (
            <button
              type="button"
              className="pet-replace-btn"
              disabled={busy}
              onClick={() => {
                const u = getCurrentUser();
                void run(async () => {
                  const st = await window.spriteLab!.replacePet(sprite.id);
                  if (u) {
                    logAuditEvent({
                      type: "pet_replaced",
                      email: u.email,
                      name: u.name,
                      status: "success",
                      detail: `Swapped desktop pet to ${sprite.name}`,
                      petId: sprite.id,
                    });
                  }
                  return st;
                }, `Swapped desktop pet to ${sprite.name}!`);
              }}
            >
              ↻ Replace with {sprite.name}
            </button>
          )}
        </div>
      )}

      {active && (
        <div className="pet-live-panel">
          <div className="pet-live-header">
            <span className="pet-live-title">
              {petInfo.activeName ? `${petInfo.activeName}` : "Pet"} —{" "}
              {petInfo.pets?.[0]?.state ?? "active"}
            </span>
            <button
              type="button"
              className={`pet-mute-btn ${voiceOn ? "is-on" : ""}`}
              disabled={busy}
              title={voiceOn ? "Voice talking is ON" : "Voice talking is OFF"}
              onClick={() =>
                void run(
                  () => window.spriteLab!.setVoiceEnabled(!voiceOn),
                  !voiceOn ? "Voice talking enabled!" : "Voice talking turned off."
                )
              }
            >
              🗣
            </button>
            <button
              type="button"
              className="pet-mute-btn"
              disabled={busy}
              title={isMuted ? "Unmute sounds" : "Mute sounds"}
              onClick={() =>
                void run(
                  () => window.spriteLab!.setMuted(!isMuted),
                  !isMuted ? "Sounds muted." : "Sounds enabled!"
                )
              }
            >
              {isMuted ? "🔇" : "🔊"}
            </button>
            <button
              type="button"
              className="pet-clear-btn"
              disabled={busy}
              title="Remove pet from desktop"
              onClick={() =>
                void run(
                  () => window.spriteLab!.clearAllPets(),
                  "Removed desktop pet."
                )
              }
            >
              ✕
            </button>
          </div>

          <div className="pet-xp-row">
            <span className="pet-level-pill">Lv. {petInfo.level ?? 1}</span>
            <div className="pet-xp-track" title={`XP ${petInfo.xp ?? 0} / ${petInfo.xpMax ?? 100}`}>
              <span
                style={{
                  width: `${Math.min(100, ((petInfo.xp ?? 0) / Math.max(1, petInfo.xpMax ?? 100)) * 100)}%`,
                }}
              />
            </div>
            <span className="pet-xp-text">
              {petInfo.xp ?? 0}/{petInfo.xpMax ?? 100} XP
            </span>
            <span className="pet-happy-pill" title="Pet Happiness">
              ♥ {petInfo.happiness ?? 85}%
            </span>
          </div>

          <form className="pet-say-form" onSubmit={handleSaySubmit}>
            <input
              type="text"
              className="pet-say-input"
              placeholder="Make pet say anything..."
              maxLength={100}
              value={sayText}
              onChange={e => setSayText(e.target.value)}
            />
            <button type="submit" className="pet-say-btn" disabled={busy}>
              Say
            </button>
          </form>

          <div className="pet-action-grid pet-action-4">
            <button
              type="button"
              className="pet-mini-btn"
              disabled={busy}
              title={`Feed ${petInfo.snackName ?? "Snack"} (+25 XP)`}
              onClick={() => {
                if (!window.spriteLab?.feedPet) {
                  setWarning("Please restart npm run dev so Electron loads the Feed feature.");
                  return;
                }
                void run(
                  () => window.spriteLab!.feedPet!(),
                  `Fed ${petInfo.snackName ?? "snack"}! (+25 XP)`
                );
              }}
            >
              {petInfo.snackIcon ?? "🍪"} Feed
            </button>

            <button
              type="button"
              className="pet-mini-btn"
              disabled={busy}
              onClick={() =>
                void run(() => window.spriteLab!.triggerReact(), "Triggered pet reaction!")
              }
            >
              ✨ Play
            </button>

            <button
              type="button"
              className={`pet-mini-btn ${petInfo.chaseMouse ? "is-on" : ""}`}
              disabled={busy}
              onClick={() =>
                void run(
                  () => window.spriteLab!.setChaseMouse(!petInfo.chaseMouse),
                  !petInfo.chaseMouse ? "Chasing your mouse cursor!" : "Roaming freely again."
                )
              }
            >
              👀 {petInfo.chaseMouse ? "On" : "Chase"}
            </button>

            <button
              type="button"
              className={`pet-mini-btn ${petInfo.sleeping ? "is-on" : ""}`}
              disabled={busy}
              onClick={() =>
                void run(
                  () => window.spriteLab!.toggleSleep(),
                  !petInfo.sleeping ? "Pet is taking a nap (Zzz)." : "Woke up!"
                )
              }
            >
              {petInfo.sleeping ? "☀️ Wake" : "💤 Nap"}
            </button>
          </div>

          <button
            type="button"
            className={`pet-ball-btn ${petInfo.ballActive ? "is-on" : ""}`}
            disabled={busy}
            onClick={() => {
              if (!window.spriteLab?.throwBall) {
                setWarning("Please restart npm run dev to use Throw Ball.");
                return;
              }
              void run(
                () => window.spriteLab!.throwBall!(),
                "Threw a bouncy ball onto your desktop! 🎾"
              );
            }}
          >
            🎾 {petInfo.ballActive ? "Throw Another Ball" : "Throw Ball on Desktop (+15 XP)"}
          </button>

          <div className="pet-focus-bar">
            {petInfo.focusActive ? (
              <>
                <span className="pet-focus-clock">
                  ⏱ {petInfo.focusLabel || "Focus"}{" "}
                  <strong>
                    {String(Math.floor((petInfo.focusRemainingSec ?? 0) / 60)).padStart(2, "0")}:
                    {String((petInfo.focusRemainingSec ?? 0) % 60).padStart(2, "0")}
                  </strong>
                </span>
                <button
                  type="button"
                  className="pet-clear-btn"
                  disabled={busy}
                  onClick={() =>
                    window.spriteLab?.stopFocusTimer &&
                    void run(() => window.spriteLab!.stopFocusTimer!(), "Focus timer stopped.")
                  }
                >
                  Stop
                </button>
              </>
            ) : (
              <>
                <span className="pet-focus-label">⏱ Study Buddy</span>
                <div className="pet-focus-btns">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      window.spriteLab?.startFocusTimer &&
                      void run(
                        () => window.spriteLab!.startFocusTimer!(25, "Focus"),
                        "25m Focus timer started! Pet will stay quiet until break time."
                      )
                    }
                  >
                    25m Focus
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      window.spriteLab?.startFocusTimer &&
                      void run(
                        () => window.spriteLab!.startFocusTimer!(5, "Break"),
                        "5m Break timer started!"
                      )
                    }
                  >
                    5m Break
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="pet-size-row">
            <span>Size</span>
            <div className="pet-size-pills">
              {(["small", "medium", "large"] as PetSize[]).map(sz => (
                <button
                  key={sz}
                  type="button"
                  className={`pet-size-pill ${petInfo.size === sz ? "is-on" : ""}`}
                  disabled={busy}
                  onClick={() =>
                    void run(() => window.spriteLab!.setPetSize(sz), `Resized to ${sz}.`)
                  }
                >
                  {sz[0].toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="pet-clear-btn"
              disabled={busy}
              onClick={() =>
                void run(
                  () => window.spriteLab!.clearAllPets(),
                  "Removed desktop pet. You can now pick another!"
                )
              }
            >
              Remove
            </button>
          </div>
        </div>
      )}

      <p role="status">{message}</p>
    </div>
  );
}
