export type PetSize = "small" | "medium" | "large";

export interface PetSummaryState {
  visible: boolean;
  spriteId: string | null;
  activeName?: string | null;
  count: number;
  chaseMouse: boolean;
  sleeping: boolean;
  muted?: boolean;
  voiceEnabled?: boolean;
  size: PetSize;
  blocked?: boolean;
  reason?: string;
  pets?: Array<{
    instanceId: string;
    spriteId: string;
    state: string;
    chaseMouse: boolean;
    size: PetSize;
  }>;
}

declare global {
  interface Window {
    spriteLab?: {
      showPet(id: string): Promise<PetSummaryState>;
      addPet(id: string): Promise<PetSummaryState>;
      replacePet(id: string): Promise<PetSummaryState>;
      setMuted(muted: boolean): Promise<PetSummaryState>;
      setVoiceEnabled(enabled: boolean): Promise<PetSummaryState>;
      sayPet(text?: string): Promise<PetSummaryState>;
      hidePet(): Promise<PetSummaryState>;
      clearAllPets(): Promise<PetSummaryState>;
      setChaseMouse(enabled: boolean): Promise<PetSummaryState>;
      toggleSleep(): Promise<PetSummaryState>;
      setPetSize(size: PetSize): Promise<PetSummaryState>;
      triggerReact(): Promise<PetSummaryState>;
      getPetState(): Promise<PetSummaryState>;
      downloadSprite(id: string): Promise<{ saved: boolean }>;
      onPetStateChanged?(cb: (state: PetSummaryState) => void): () => void;
    };
  }
}
