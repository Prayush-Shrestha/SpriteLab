"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type TrackId = "lofi" | "meadow" | "starlight";

const TRACKS: Array<{ id: TrackId; label: string; bpm: number }> = [
  { id: "lofi", label: "Cozy Lo-Fi", bpm: 78 },
  { id: "meadow", label: "Pixel Meadow", bpm: 104 },
  { id: "starlight", label: "Starlight Chill", bpm: 64 },
];

// Musical chord progressions (Hz)
const LOFI_CHORDS = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
];
const LOFI_MELODY = [523.25, 0, 659.25, 587.33, 440.0, 0, 523.25, 493.88, 440.0, 0, 392.0, 440.0, 523.25, 0, 587.33, 0];

const MEADOW_ARP = [
  523.25, 659.25, 783.99, 659.25,
  587.33, 698.46, 880.0, 698.46,
  493.88, 587.33, 783.99, 587.33,
  523.25, 659.25, 783.99, 1046.5,
];
const MEADOW_BASS = [261.63, 293.66, 246.94, 261.63];

const STARLIGHT_CHORDS = [
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
  [196.0, 246.94, 293.66, 392.0], // G6
];

const MUTE_KEY = "spritelab-bgm-muted";
const TRACK_KEY = "spritelab-bgm-track";

export default function BackgroundMusic() {
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const [volume, setVolume] = useState(0.45);
  const [expanded, setExpanded] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const stepRef = useRef(0);
  const trackIdxRef = useRef(0);
  const mutedRef = useRef(false);
  const volumeRef = useRef(0.45);

  trackIdxRef.current = trackIdx;
  mutedRef.current = muted;
  volumeRef.current = volume;

  useEffect(() => {
    try {
      const savedMute = localStorage.getItem(MUTE_KEY);
      if (savedMute === "true") setMuted(true);
      const savedTrack = localStorage.getItem(TRACK_KEY);
      const idx = TRACKS.findIndex(t => t.id === savedTrack);
      if (idx >= 0) setTrackIdx(idx);
    } catch {
      // ignore
    }
  }, []);

  const ensureAudio = useCallback(() => {
    if (typeof window === "undefined") return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctxRef.current) {
      const ctx = new AudioCtor();
      const master = ctx.createGain();
      master.gain.value = mutedRef.current ? 0 : volumeRef.current * 0.28;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterGainRef.current = master;
    }
    if (ctxRef.current.state === "suspended") {
      void ctxRef.current.resume();
    }
    return ctxRef.current;
  }, []);

  const playNote = useCallback(
    (
      ctx: AudioContext,
      dest: AudioNode,
      freq: number,
      type: OscillatorType,
      dur: number,
      peak: number,
      attack = 0.025
    ) => {
      if (!freq) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(type === "sine" ? 2400 : 1400, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    },
    []
  );

  const stopLoop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    const ctx = ensureAudio();
    const master = masterGainRef.current;
    if (!ctx || !master) return;

    const track = TRACKS[trackIdxRef.current] ?? TRACKS[0];
    const stepMs = Math.round((60_000 / track.bpm) / 2); // eighth-note pulse

    const tickStep = () => {
      if (mutedRef.current || !ctxRef.current || !masterGainRef.current) return;
      if (ctxRef.current.state !== "running") return;

      const c = ctxRef.current;
      const dest = masterGainRef.current;
      const s = stepRef.current++;
      const tId = TRACKS[trackIdxRef.current]?.id ?? "lofi";

      if (tId === "lofi") {
        // Warm Rhodes chord on every 4th step
        if (s % 4 === 0) {
          const chord = LOFI_CHORDS[Math.floor(s / 4) % LOFI_CHORDS.length];
          for (const f of chord) {
            playNote(c, dest, f, "triangle", 1.55, 0.14, 0.06);
          }
          // Warm sub bass
          playNote(c, dest, chord[0] / 2, "sine", 1.35, 0.24, 0.04);
        }
        // Soft melody plucks
        const mel = LOFI_MELODY[s % LOFI_MELODY.length];
        if (mel) playNote(c, dest, mel, "sine", 0.55, 0.13, 0.02);
      } else if (tId === "meadow") {
        // Bouncy music-box arpeggio
        const note = MEADOW_ARP[s % MEADOW_ARP.length];
        playNote(c, dest, note, "triangle", 0.36, 0.16, 0.012);
        if (s % 4 === 0) {
          const bass = MEADOW_BASS[Math.floor(s / 4) % MEADOW_BASS.length];
          playNote(c, dest, bass / 2, "sine", 0.9, 0.22, 0.02);
        }
      } else {
        // Starlight ambient pads
        if (s % 4 === 0) {
          const chord = STARLIGHT_CHORDS[Math.floor(s / 4) % STARLIGHT_CHORDS.length];
          for (const f of chord) {
            playNote(c, dest, f, "sine", 2.4, 0.12, 0.22);
          }
        }
        if (s % 2 === 1) {
          const chord = STARLIGHT_CHORDS[Math.floor(s / 4) % STARLIGHT_CHORDS.length];
          const twinkle = chord[s % chord.length] * 2;
          playNote(c, dest, twinkle, "sine", 0.8, 0.07, 0.05);
        }
      }
    };

    tickStep();
    timerRef.current = window.setInterval(tickStep, stepMs);
    setPlaying(true);
  }, [ensureAudio, playNote, stopLoop]);

  // Update master volume smoothly whenever mute or volume changes
  useEffect(() => {
    if (masterGainRef.current && ctxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        muted ? 0 : volume * 0.28,
        ctxRef.current.currentTime,
        0.05
      );
    }
  }, [muted, volume]);

  // Restart loop cadence when track changes while playing
  useEffect(() => {
    if (playing && !muted) {
      startLoop();
    }
  }, [trackIdx, playing, muted, startLoop]);

  // Auto-start gently on first user click anywhere if not muted
  useEffect(() => {
    const onFirstGesture = () => {
      if (!mutedRef.current && timerRef.current === null) {
        startLoop();
      }
      window.removeEventListener("pointerdown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture);
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture);
      stopLoop();
    };
  }, [startLoop, stopLoop]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    try {
      localStorage.setItem(MUTE_KEY, String(nextMuted));
    } catch {
      // ignore
    }
    if (!nextMuted) {
      startLoop();
    }
  };

  const cycleTrack = () => {
    const next = (trackIdx + 1) % TRACKS.length;
    setTrackIdx(next);
    try {
      localStorage.setItem(TRACK_KEY, TRACKS[next].id);
    } catch {
      // ignore
    }
    if (muted) {
      setMuted(false);
      try {
        localStorage.setItem(MUTE_KEY, "false");
      } catch {
        // ignore
      }
      startLoop();
    } else if (!playing) {
      startLoop();
    }
  };

  const currentTrack = TRACKS[trackIdx] ?? TRACKS[0];

  return (
    <div
      className={`bgm-widget ${muted ? "is-muted" : ""}`}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      aria-label="Background music controls"
    >
      <button
        type="button"
        className="bgm-mute-btn"
        onClick={toggleMute}
        title={muted ? "Unmute website music" : "Mute website music"}
      >
        {muted ? "🔇" : "🎵"}
      </button>

      <button
        type="button"
        className="bgm-track-btn"
        onClick={cycleTrack}
        title="Click to switch background track"
      >
        <span>{muted ? "Music Off" : currentTrack.label}</span>
      </button>

      {expanded && !muted && (
        <input
          type="range"
          min={0.05}
          max={1}
          step={0.05}
          value={volume}
          onChange={e => setVolume(Number(e.target.value))}
          className="bgm-volume"
          aria-label="Music volume"
        />
      )}
    </div>
  );
}
