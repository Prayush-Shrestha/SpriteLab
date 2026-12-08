"use client";
import { useState } from "react";
import type { Sprite } from "@/data/sprites";

export default function StudioActions({ sprite, available, onRandomize, onReset }: { sprite: Sprite | null; available: boolean; onRandomize: () => void; onReset: () => void }) {
  const [message, setMessage] = useState("");
  const download = async () => { if (!sprite || !window.spriteLab) return; try { const result = await window.spriteLab.downloadSprite(sprite.id); setMessage(result.saved ? "PNG saved." : "Save cancelled."); } catch { setMessage("Could not save the PNG."); } };
  return <div className="studio-actions"><button type="button" className="primary-button download-button" disabled={!sprite || !available} onClick={() => void download()}><span aria-hidden="true">↓</span> Download PNG <span aria-hidden="true">↗</span></button><div className="secondary-actions"><button type="button" onClick={onRandomize}>⤨ <span>Randomize</span></button><button type="button" onClick={onReset}>↺ <span>Reset</span></button></div><p role="status">{message}</p></div>;
}
