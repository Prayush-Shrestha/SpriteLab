"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  categoryFor,
  collectionNames,
  sprites,
  type Category,
  type Collection,
  type Sprite,
} from "@/data/sprites";
import CollectionTabs from "./CollectionTabs";
import CategoryFilter from "./CategoryFilter";
import SpriteGallery from "./SpriteGallery";
import LivePreview from "./LivePreview";
import UserMenu from "./UserMenu";

export default function Studio({ initialCollection }: { initialCollection: Collection }) {
  const [collection, setCollection] = useState<Collection>(initialCollection);
  const [selected, setSelected] = useState<Sprite | null>(() => sprites[0] ?? null);
  const [category, setCategory] = useState<Category>("All");
  const [search, setSearch] = useState("");
  const [petVisible, setPetVisible] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sprites.filter(s => {
      if (collection !== "all" && s.collection !== collection) return false;
      if (category !== "All" && categoryFor(s) !== category) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.quote.toLowerCase().includes(q) &&
        !s.movement.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [collection, category, search]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const petParam = params.get("pet");
      const colParam = params.get("collection") as Collection | null;

      if (petParam) {
        const found = sprites.find(s => s.id === petParam);
        if (found) {
          setSelected(found);
          setCollection("all");
        }
      } else if (colParam && ["all", "blue", "color", "new"].includes(colParam)) {
        setCollection(colParam);
        const first = colParam === "all" ? sprites[0] : sprites.find(s => s.collection === colParam);
        if (first) setSelected(first);
      } else {
        const id = localStorage.getItem("spritelab-last-sprite");
        const restored = sprites.find(s => s.id === id);
        if (restored) setSelected(restored);
      }
    } catch {
      /* Storage is optional. */
    }
    window.spriteLab?.getPetState().then(state => setPetVisible(state.visible)).catch(() => {});
  }, []);

  const select = (sprite: Sprite) => {
    setSelected(sprite);
    try {
      localStorage.setItem("spritelab-last-sprite", sprite.id);
    } catch {
      /* Storage is optional. */
    }
  };

  const counts: Record<Collection, number> = {
    all: sprites.length,
    new: sprites.filter(s => s.collection === "new").length,
    blue: sprites.filter(s => s.collection === "blue").length,
    color: sprites.filter(s => s.collection === "color").length,
  };

  const chooseCollection = (next: Collection) => {
    setCollection(next);
    setCategory("All");
    const sprite = next === "all" ? sprites[0] : sprites.find(s => s.collection === next);
    if (sprite) select(sprite);
  };

  const randomize = () => {
    const sprite = sprites[Math.floor(Math.random() * sprites.length)];
    if (sprite) {
      setCollection("all");
      setCategory("All");
      setSearch("");
      select(sprite);
    }
  };

  const reset = () => {
    setCollection("all");
    setCategory("All");
    setSearch("");
    const sprite = sprites.find(s => s.id === "dragon") ?? sprites[0];
    if (sprite) select(sprite);
  };

  return (
    <div className="studio-shell">
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark">✦</span>
          <span>
            sprite<span className="brand-light">lab</span>
            <small>PET STUDIO</small>
          </span>
        </Link>

        <div className="sidebar-heading">
          COLLECTIONS <span>04</span>
        </div>
        <CollectionTabs current={collection} onChange={chooseCollection} counts={counts} />
        <CategoryFilter value={category} onChange={setCategory} />

        <div className="sidebar-bottom">
          <div className="sidebar-star">🗣</div>
          <strong>
            Talking pets.
            <br />
            Real personality.
          </strong>
          <p>Click, double-click, drag, or type anything for your pet to say aloud!</p>
          <span>{sprites.length} COMPANIONS READY</span>
        </div>

        <UserMenu variant="sidebar" />

        <Link className="back-home" href="/">
          ← Back to home
        </Link>
      </aside>

      <main className="studio-main">
        <header className="studio-header">
          <div>
            <span className="breadcrumb">
              SPRITELAB <span>/</span> PET STUDIO
            </span>
            <h1>
              Choose your companion<span className="heading-star">✦</span>
            </h1>
            <p>All {sprites.length} pets walk, fly, blink, and speak right on your desktop.</p>
          </div>

          <div className="studio-header-right">
            <input
              type="search"
              className="studio-search"
              placeholder="Search pets..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <span className="header-counter">
              {filtered.length} Pets
            </span>
          </div>
        </header>

        <div className="gallery-title">
          <div>
            <span className="eyebrow">NOW EXPLORING</span>
            <h2>
              {collectionNames[collection]} <span>{String(filtered.length).padStart(2, "0")}</span>
            </h2>
          </div>
          <span className="gallery-hint">
            PICK A PET TO PREVIEW <span>✦</span>
          </span>
        </div>

        <SpriteGallery sprites={filtered} selectedId={selected?.id ?? null} onSelect={select} />

        <div className="gallery-footer">
          <span>✧ Every pet talks, reacts, and roams your screen.</span>
          <span>SPRITELAB v2.0</span>
        </div>
      </main>

      <LivePreview
        sprite={selected}
        onRandomize={randomize}
        onReset={reset}
        visible={petVisible}
        onVisibility={setPetVisible}
      />
    </div>
  );
}
