"use client";
import Image from "next/image";
import { useState } from "react";
import { categoryFor, type Sprite } from "@/data/sprites";

export default function SpriteCard({
  sprite,
  selected,
  onSelect,
}: {
  sprite: Sprite;
  selected: boolean;
  onSelect: () => void;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      className={`sprite-card ${selected ? "selected" : ""}`}
      style={{ ["--card-accent" as string]: sprite.accent }}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="card-image-wrap">
        <span className="card-aurora" style={{ backgroundColor: sprite.accent }} />
        {failed ? (
          <span className="image-empty">Sprite unavailable</span>
        ) : (
          <Image
            src={sprite.src}
            alt={sprite.alt}
            fill
            sizes="(max-width: 700px) 45vw, (max-width: 1200px) 25vw, 220px"
            className="sprite-image"
            onError={() => setFailed(true)}
          />
        )}
        <span className="card-movement">{sprite.movement}</span>
        {sprite.isNew && <span className="card-new-badge">NEW</span>}
        {selected && (
          <span className="card-check" aria-hidden="true">
            ✓
          </span>
        )}
      </span>

      <span className="card-copy">
        <span className="card-title-row">
          <span className="card-name">{sprite.name}</span>
          <span className="card-category">{categoryFor(sprite)}</span>
        </span>
        <span className="card-quote">&ldquo;{sprite.quote}&rdquo;</span>
      </span>
    </button>
  );
}
