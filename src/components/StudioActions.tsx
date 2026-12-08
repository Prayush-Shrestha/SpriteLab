"use client";
import { useState } from "react";
import type { Sprite } from "@/data/sprites";

export default function StudioActions({
  sprite,
  available,
  onRandomize,
}: {
  sprite: Sprite | null;
  available: boolean;
  onRandomize: () => void;
  onReset?: () => void;
}) {
  const [message, setMessage] = useState("");
  const download = async () => {
    if (!sprite || !window.spriteLab) return;
    try {
      const result = await window.spriteLab.downloadSprite(sprite.id);
      setMessage(result.saved ? "Saved to D:\\DesktopPets\\SpriteLab\\downloads" : "Save cancelled.");
    } catch {
      setMessage("Could not save the PNG.");
    }
  };

  return (
    <div className="studio-actions">
      <div className="action-row">
        <button
          type="button"
          disabled={!sprite || !available}
          onClick={() => void download()}
        >
          ↓ Download PNG
        </button>
        <button type="button" onClick={onRandomize}>
          ⤨ Surprise Me
        </button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
