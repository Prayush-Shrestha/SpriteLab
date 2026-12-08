"use client";
import SpriteCard from "./SpriteCard";
import type { Sprite } from "@/data/sprites";

export default function SpriteGallery({ sprites, selectedId, onSelect }: { sprites: Sprite[]; selectedId: string | null; onSelect: (sprite: Sprite) => void }) {
  if (!sprites.length) return <div className="gallery-empty">No characters in this collection yet.</div>;
  return <div className="sprite-grid" aria-label="Choose a character">{sprites.map(sprite => <SpriteCard key={sprite.id} sprite={sprite} selected={sprite.id === selectedId} onSelect={() => onSelect(sprite)} />)}</div>;
}
