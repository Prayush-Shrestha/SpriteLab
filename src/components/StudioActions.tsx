"use client";
import { useState } from "react";
import type { Sprite } from "@/data/sprites";

export default function StudioActions({
  sprite,
  available,
  onRandomize,
  onDeleteCustomPet,
}: {
  sprite: Sprite | null;
  available: boolean;
  onRandomize: () => void;
  onReset?: () => void;
  onDeleteCustomPet?: (id: string) => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  const isCustom = Boolean(sprite?.id.startsWith("custom-"));

  const download = async () => {
    if (!sprite || !window.spriteLab || isCustom) return;
    try {
      const result = await window.spriteLab.downloadSprite(sprite.id);
      setMessage(result.saved ? "Saved to D:\\DesktopPets\\SpriteLab\\downloads" : "Save cancelled.");
    } catch {
      setMessage("Could not save the PNG.");
    }
  };

  const removeCustom = async () => {
    if (!sprite || !isCustom || !onDeleteCustomPet) return;
    await onDeleteCustomPet(sprite.id);
    setMessage("Removed custom pet.");
  };

  return (
    <div className="studio-actions">
      <div className="action-row">
        {isCustom ? (
          <button
            type="button"
            className="studio-delete-btn"
            disabled={!sprite}
            onClick={() => void removeCustom()}
          >
            🗑 Delete Pet
          </button>
        ) : (
          <button
            type="button"
            disabled={!sprite || !available}
            onClick={() => void download()}
          >
            ↓ Download PNG
          </button>
        )}
        <button type="button" onClick={onRandomize}>
          ⤨ Surprise Me
        </button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
