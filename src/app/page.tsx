import Image from "next/image";
import Link from "next/link";
import { sprites } from "@/data/sprites";
import UserMenu from "@/components/UserMenu";

const newPets = sprites.filter(s => s.isNew);

export default function Home() {
  return (
    <main className="home-page">
      <div className="ambient-orb orb-1" aria-hidden="true" />
      <div className="ambient-orb orb-2" aria-hidden="true" />

      <header className="home-nav">
        <Link className="brand" href="/">
          <span className="brand-mark">✦</span>
          <span>
            sprite<span className="brand-light">lab</span>
            <small>DESKTOP PET STUDIO</small>
          </span>
        </Link>

        <div className="home-nav-right">
          <Link href="/studio?collection=new" className="text-link">
            New Arrivals
          </Link>
          <UserMenu variant="nav" />
          <Link href="/studio" className="primary-button nav-cta">
            Open Studio <span>↗</span>
          </Link>
        </div>
      </header>

      <section className="home-hero">
        <div className="home-copy">
          <span className="eyebrow">DESKTOP COMPANIONS · {sprites.length} CHARACTERS</span>
          <h1>
            Your desktop,
            <br />
            <em>now alive with pets.</em>
          </h1>
          <p>
            Choose from {sprites.length} original pixel-art companions that walk, fly, hop,
            blink their eyes, chase your cursor, and actually talk out loud on your Windows screen.
          </p>

          <div className="hero-actions">
            <Link className="primary-button hero-button" href="/studio">
              ✦ Launch Pet Studio <span>↗</span>
            </Link>
            <Link className="secondary-button" href="/studio?collection=new">
              ✨ Explore 4 New Pets
            </Link>
          </div>

          <div className="feature-pills">
            <span>🗣 Real Voice &amp; Speech</span>
            <span>👀 Pixel-Art Blinking</span>
            <span>🐾 Drag, Drop &amp; Chase</span>
            <span>🖥 System Tray Mode</span>
          </div>
        </div>

        <div className="hero-stage">
          <div className="hero-speech-bubble">
            &ldquo;Rawr! Tiny dragon, big fire!&rdquo;
          </div>
          <div className="hero-ring ring-one" />
          <div className="hero-ring ring-two" />

          <div className="hero-figure hero-main">
            <Image
              src="/sprites/pixel-dragon.png"
              alt="Cute emerald baby dragon desktop pet"
              fill
              priority
              sizes="(max-width: 800px) 60vw, 340px"
              className="sprite-image"
            />
          </div>

          <div className="hero-float float-left">
            <Image
              src="/sprites/pixel-fox.png"
              alt="Cyber Fox"
              fill
              sizes="120px"
              className="sprite-image"
            />
          </div>

          <div className="hero-float float-right">
            <Image
              src="/sprites/pixel-ghost.png"
              alt="Ghost Buddy"
              fill
              sizes="120px"
              className="sprite-image"
            />
          </div>

          <span className="hero-caption">
            CLICK, TALK &amp; PLAY ON YOUR DESKTOP <b>✦</b>
          </span>
        </div>
      </section>

      <section className="spotlight-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">FRESH DROP ✨</span>
            <h2>Meet the 4 New Talking Companions</h2>
          </div>
          <Link href="/studio?collection=new" className="text-link">
            Try them in Studio ↗
          </Link>
        </div>

        <div className="spotlight-grid">
          {newPets.map(pet => (
            <Link
              key={pet.id}
              href={`/studio?pet=${pet.id}`}
              className="spotlight-card"
              style={{ ["--card-accent" as string]: pet.accent }}
            >
              <span className="spotlight-badge">NEW · {pet.movement}</span>
              <div className="spotlight-img">
                <Image
                  src={pet.src}
                  alt={pet.alt}
                  fill
                  sizes="180px"
                  className="sprite-image"
                />
              </div>
              <h3>{pet.name}</h3>
              <p>&ldquo;{pet.quote}&rdquo;</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="collection-previews">
        <Link href="/studio?collection=blue" className="collection-preview blue-preview">
          <div>
            <span className="collection-index">COLLECTION 01</span>
            <h3>
              Into the Blue <span>↗</span>
            </h3>
            <p>Cool neon tones, warm personalities, turbo cruisers &amp; terminal bots.</p>
            <span className="collection-count">05 CHARACTERS</span>
          </div>
          <div className="collection-figure">
            <Image
              src="/sprites/headphone-cat.png"
              fill
              alt="Cat wearing cyan headphones"
              sizes="220px"
              className="sprite-image"
            />
          </div>
        </Link>

        <Link href="/studio?collection=color" className="collection-preview color-preview">
          <div>
            <span className="collection-index">COLLECTION 02</span>
            <h3>
              Color Arcade <span>↗</span>
            </h3>
            <p>Vibrant gamers, space explorers, cozy pandas &amp; rocket pals.</p>
            <span className="collection-count">05 CHARACTERS</span>
          </div>
          <div className="collection-figure">
            <Image
              src="/sprites/green-controller.png"
              fill
              alt="Green pixel game controller"
              sizes="220px"
              className="sprite-image"
            />
          </div>
        </Link>
      </section>

      <footer className="home-footer">
        <span>✦ SPRITELAB STUDIO</span>
        <span>{sprites.length} ANIMATED TALKING DESKTOP PETS</span>
      </footer>
    </main>
  );
}
