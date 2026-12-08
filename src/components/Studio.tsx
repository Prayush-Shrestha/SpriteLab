"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  categoryFor,
  collectionNames,
  sprites,
  type Category,
  type Collection,
  type MovementStyle,
  type Sprite,
} from "@/data/sprites";
import type { CustomPetInfo } from "@/types/desktop";
import { getCurrentUser } from "@/lib/auth";
import CollectionTabs from "./CollectionTabs";
import CategoryFilter from "./CategoryFilter";
import SpriteGallery from "./SpriteGallery";
import LivePreview from "./LivePreview";
import UserMenu from "./UserMenu";
import BrandLogo from "./BrandLogo";

const MOVEMENT_LABEL: Record<CustomPetInfo["movement"], MovementStyle> = {
  walk: "Walker",
  hop: "Hopper",
  cruise: "Cruiser",
  fly: "Flyer",
  float: "Floater",
};

function customToSprite(c: CustomPetInfo): Sprite {
  return {
    id: c.id,
    name: c.name,
    collection: "new",
    src: c.dataUrl,
    alt: `${c.name} custom desktop pet`,
    accent: c.accent,
    movement: MOVEMENT_LABEL[c.movement] ?? "Walker",
    quote: c.quote,
    isNew: true,
  };
}

export default function Studio({ initialCollection }: { initialCollection: Collection }) {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthed, setIsAuthed] = useState(false);
  const [collection, setCollection] = useState<Collection>(initialCollection);
  const [customPets, setCustomPets] = useState<Sprite[]>([]);
  const [selected, setSelected] = useState<Sprite | null>(() => sprites[0] ?? null);
  const [category, setCategory] = useState<Category>("All");
  const [search, setSearch] = useState("");
  const [petVisible, setPetVisible] = useState(false);
  const [autoStart, setAutoStart] = useState(false);

  // Upload custom pet modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customMove, setCustomMove] = useState<CustomPetInfo["movement"]>("walk");
  const [customQuote, setCustomQuote] = useState("");
  const [uploadError, setUploadError] = useState("");

  const allSprites = useMemo(() => [...customPets, ...sprites], [customPets]);

  // Require login to access Studio
  useEffect(() => {
    const checkAuth = () => {
      const user = getCurrentUser();
      if (!user) {
        setIsAuthed(false);
        setAuthChecked(true);
        const nextUrl = `${window.location.pathname}${window.location.search}`;
        router.replace(`/login?next=${encodeURIComponent(nextUrl)}`);
      } else {
        setIsAuthed(true);
        setAuthChecked(true);
      }
    };
    checkAuth();
    window.addEventListener("spritelab-auth-change", checkAuth);
    window.addEventListener("storage", checkAuth);
    return () => {
      window.removeEventListener("spritelab-auth-change", checkAuth);
      window.removeEventListener("storage", checkAuth);
    };
  }, [router]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allSprites.filter(s => {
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
  }, [allSprites, collection, category, search]);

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
    window.spriteLab
      ?.listCustomPets?.()
      .then(list => setCustomPets(list.map(customToSprite)))
      .catch(() => {});
    window.spriteLab
      ?.getPreferences?.()
      .then(p => setAutoStart(Boolean(p.autoStart)))
      .catch(() => {});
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
    all: allSprites.length,
    new: allSprites.filter(s => s.collection === "new").length,
    blue: allSprites.filter(s => s.collection === "blue").length,
    color: allSprites.filter(s => s.collection === "color").length,
  };

  const handleUploadCustomPet = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError("");
    if (!window.spriteLab?.uploadCustomPet) {
      setUploadError("Run SpriteLab Desktop App to upload custom PNG pets.");
      return;
    }
    try {
      const res = await window.spriteLab.uploadCustomPet({
        name: customName.trim() || "My Pet",
        movement: customMove,
        accent: "#ff5a36",
        quote: customQuote.trim() || "Hello from your desktop!",
      });
      if (res.canceled) return;
      const mapped = res.pets.map(customToSprite);
      setCustomPets(mapped);
      if (res.created) {
        const added = mapped.find(p => p.id === res.created?.id);
        if (added) select(added);
      }
      setCustomName("");
      setCustomQuote("");
      setUploadOpen(false);
    } catch {
      setUploadError("Could not upload custom PNG pet.");
    }
  };

  const handleToggleAutoStart = async (checked: boolean) => {
    setAutoStart(checked);
    try {
      await window.spriteLab?.setAutoStart?.(checked);
    } catch {
      // ignore
    }
  };

  const handleDeleteCustomPet = async (id: string) => {
    if (!window.spriteLab?.deleteCustomPet) return;
    try {
      const remaining = await window.spriteLab.deleteCustomPet(id);
      const mapped = remaining.map(customToSprite);
      setCustomPets(mapped);
      if (selected?.id === id) {
        select(mapped[0] ?? sprites[0]);
      }
    } catch {
      // ignore
    }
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

  if (!authChecked || !isAuthed) {
    return (
      <div className="auth-gate-loading">
        <p>Checking your SpriteLab account…</p>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      <aside className="sidebar">
        <BrandLogo subtitle="PET STUDIO" />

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

        <div className="sidebar-tools">
          <button
            type="button"
            className="sidebar-upload-btn"
            onClick={() => {
              setUploadError("");
              setUploadOpen(true);
            }}
          >
            + Upload Custom Pet (PNG)
          </button>

          <label className="sidebar-autostart">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={e => void handleToggleAutoStart(e.target.checked)}
            />
            <span>Start with Windows</span>
          </label>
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
        onDeleteCustomPet={handleDeleteCustomPet}
        visible={petVisible}
        onVisibility={setPetVisible}
      />

      {uploadOpen && (
        <div className="auth-modal-backdrop" onClick={() => setUploadOpen(false)}>
          <div className="auth-modal" onClick={e => e.stopPropagation()}>
            <div className="auth-modal-head">
              <h3>Upload Your Own Pet</h3>
            </div>
            <p className="auth-modal-sub">
              Pick any transparent PNG from your computer — it will walk, talk, and level up on
              your desktop!
            </p>
            {uploadError && <div className="auth-error">{uploadError}</div>}
            <form className="auth-form" onSubmit={e => void handleUploadCustomPet(e)}>
              <label className="auth-field">
                <span>Pet Name</span>
                <input
                  type="text"
                  placeholder="e.g. Pixel Pikachu"
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  required
                  autoFocus
                />
              </label>

              <label className="auth-field">
                <span>Movement Style</span>
                <select
                  className="custom-select"
                  value={customMove}
                  onChange={e => setCustomMove(e.target.value as CustomPetInfo["movement"])}
                >
                  <option value="walk">Walker (walks on taskbar)</option>
                  <option value="hop">Hopper (bouncy hops)</option>
                  <option value="fly">Flyer (flies around screen)</option>
                  <option value="float">Floater (gentle floating)</option>
                  <option value="cruise">Cruiser (fast speed zoom)</option>
                </select>
              </label>

              <label className="auth-field">
                <span>Favorite Greeting Line</span>
                <input
                  type="text"
                  placeholder="Hello! Let's have a great day!"
                  value={customQuote}
                  onChange={e => setCustomQuote(e.target.value)}
                />
              </label>

              <div className="auth-modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setUploadOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button">
                  Choose PNG &amp; Add →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
