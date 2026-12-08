"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { categoryFor, collectionNames, type Sprite } from "@/data/sprites";
import StudioActions from "./StudioActions";
import DesktopPetControls from "./DesktopPetControls";

const BLINK_MAP: Record<string, string> = {
  "/sprites/green-controller.png": "/sprites/green-controller-blink.png",
  "/sprites/blue-dog.png": "/sprites/blue-dog-blink.png",
  "/sprites/blue-coffee-cup.png": "/sprites/blue-coffee-cup-blink.png",
  "/sprites/red-hoodie-panda.png": "/sprites/red-hoodie-panda-blink.png",
  "/sprites/yellow-astronaut.png": "/sprites/yellow-astronaut-blink.png",
  "/sprites/orange-rocket.png": "/sprites/orange-rocket-blink.png",
  "/sprites/blue-sports-car.png": "/sprites/blue-sports-car-blink.png",
  "/sprites/blue-terminal-robot.png": "/sprites/blue-terminal-robot-blink.png",
};

export default function LivePreview({
  sprite,
  onRandomize,
  onReset,
  onDeleteCustomPet,
  visible,
  onVisibility,
}: {
  sprite: Sprite | null;
  onRandomize: () => void;
  onReset: () => void;
  onDeleteCustomPet?: (id: string) => Promise<void>;
  visible: boolean;
  onVisibility: (visible: boolean) => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isJumping, setIsJumping] = useState(false);
  const available = Boolean(sprite && failedSrc !== sprite.src);
  const blinkSrc = sprite ? BLINK_MAP[sprite.src] : undefined;

  useEffect(() => {
    setIsBlinking(false);
    if (!blinkSrc) return;

    // Preload the blink frame so swapping is instant with zero flicker
    const pre = new window.Image();
    pre.src = blinkSrc;

    const isRobot = sprite?.id === "robot";
    let timerId = 0;
    let holdId = 0;

    const schedule = () => {
      const wait = isRobot ? 620 : 2100 + Math.random() * 2400;
      timerId = window.setTimeout(() => {
        setIsBlinking(true);
        holdId = window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, isRobot ? 380 : 170);
      }, wait);
    };

    schedule();
    return () => {
      window.clearTimeout(timerId);
      window.clearTimeout(holdId);
    };
  }, [blinkSrc, sprite?.id]);

  const activeSrc = sprite ? (isBlinking && blinkSrc ? blinkSrc : sprite.src) : "";

  return (
    <aside className="preview-panel" aria-labelledby="preview-heading">
      <div className="preview-topline">
        <div>
          <span className="eyebrow">YOUR SELECTION</span>
          <h2 id="preview-heading">Preview</h2>
        </div>
        {sprite && <span className="live-badge">{sprite.movement}</span>}
      </div>
      <div className="preview-art">
        <div className="preview-grid" aria-hidden="true" />
        <span className="preview-spark spark-one">✦</span>
        <span className="preview-spark spark-two">✧</span>
        {sprite && (
          <div
            key={sprite.id}
            className="preview-speech-bubble"
            style={{ borderColor: `${sprite.accent}99` }}
          >
            &ldquo;{sprite.quote}&rdquo;
          </div>
        )}
        {sprite && available ? (
          <div
            className={`preview-image ${isJumping ? "is-jumping" : ""}`}
            data-movement={sprite.movement.toLowerCase()}
            title="Click to jump & wink!"
            onClick={() => {
              setIsJumping(true);
              window.setTimeout(() => setIsJumping(false), 520);
              if (blinkSrc) {
                setIsBlinking(true);
                window.setTimeout(() => setIsBlinking(false), 280);
              }
            }}
            style={{ cursor: "pointer" }}
          >
            <Image
              src={activeSrc}
              alt={sprite.alt}
              fill
              sizes="(max-width: 900px) 80vw, 350px"
              className="sprite-image"
              priority
              onError={() => setFailedSrc(sprite.src)}
            />
          </div>
        ) : (
          <p className="image-empty">
            {sprite ? "Sprite unavailable" : "Choose a character to preview"}
          </p>
        )}
        <span className="preview-shadow" />
      </div>
      <div className="preview-details">
        <span className="preview-collection">
          {sprite
            ? `${collectionNames[sprite.collection]} · ${categoryFor(sprite)} · ${sprite.movement}`
            : "NO CHARACTER SELECTED"}
        </span>
        <h3>{sprite?.name ?? "Your character awaits"}</h3>
        <p>
          Talking desktop pet <span>·</span> Real blinking frames
        </p>
      </div>
      <DesktopPetControls
        sprite={available ? sprite : null}
        visible={visible}
        onVisibility={onVisibility}
      />
      <StudioActions
        sprite={sprite}
        available={available}
        onRandomize={onRandomize}
        onReset={onReset}
        onDeleteCustomPet={onDeleteCustomPet}
      />
      <div className="preview-tip">
        <span>✧</span>
        <p>
          Good things come in pixels.
          <br />
          <small>Close Studio to keep your pet alive in the System Tray.</small>
        </p>
      </div>
    </aside>
  );
}
