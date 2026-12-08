"use client";
import { collectionNames, type Collection } from "@/data/sprites";

const ITEMS: Array<{ id: Collection; icon: string }> = [
  { id: "all", icon: "◈" },
  { id: "new", icon: "✨" },
  { id: "blue", icon: "✦" },
  { id: "color", icon: "✳" },
];

export default function CollectionTabs({
  current,
  onChange,
  counts,
}: {
  current: Collection;
  onChange: (collection: Collection) => void;
  counts: Record<Collection, number>;
}) {
  return (
    <nav aria-label="Sprite collections" className="collection-tabs">
      {ITEMS.map(({ id, icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={current === id}
          className={`collection-tab ${current === id ? "active" : ""}`}
          onClick={() => onChange(id)}
        >
          <span className={`tab-icon ${id}`} aria-hidden="true">
            {icon}
          </span>
          <span className="tab-label">
            {collectionNames[id]}
            <small>{counts[id]} pets</small>
          </span>
          <span className="tab-arrow" aria-hidden="true">
            ›
          </span>
        </button>
      ))}
    </nav>
  );
}
