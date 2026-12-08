"use client";
import { useEffect, useState } from "react";
import type { Sprite } from "@/data/sprites";
import type { PetSize, PetSummaryState } from "@/types/desktop";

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
      <div className="desktop-launch-row">
        <button
          type="button"
          className="primary-button desktop-button"
          disabled={!sprite || busy}
          onClick={() =>
            sprite &&
            void run(
              () => window.spriteLab!.showPet(sprite.id),
              `${sprite.name} is alive & talking on your desktop!`
            )
          }
        >
          ✦ Launch on Desktop
        </button>

        <button
          type="button"
          className="desktop-secondary"
          disabled={!sprite || busy}
          title="Add pet to your desktop (only 1 pet allowed at a time)"
          onClick={() =>
            sprite &&
            void run(
              () => window.spriteLab!.addPet(sprite.id),
              `${sprite.name} added to your desktop!`
            )
          }
        >
          + Add
        </button>
      </div>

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
              onClick={() =>
                void run(
                  () => window.spriteLab!.replacePet(sprite.id),
                  `Swapped desktop pet to ${sprite.name}!`
                )
              }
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
              💬 Say
            </button>
          </form>

          <div className="pet-action-grid">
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
              👀 {petInfo.chaseMouse ? "Chasing" : "Chase"}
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

      {visible && (
        <button
          type="button"
          className="desktop-hide"
          disabled={!visible || busy}
          onClick={() => void run(() => window.spriteLab!.hidePet(), "Desktop pet hidden.")}
        >
          Hide Desktop Pet
        </button>
      )}

      <p role="status">{message}</p>
    </div>
  );
}
