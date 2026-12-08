export type PetSize = "small" | "medium" | "large";

export interface CustomPetInfo {
  id: string;
  name: string;
  filename: string;
  movement: "walk" | "hop" | "cruise" | "fly" | "float";
  accent: string;
  quote: string;
  dataUrl: string;
}

export interface AppPreferencesState {
  autoStart: boolean;
  size: PetSize;
  muted: boolean;
  voiceEnabled: boolean;
  lastPetId: string | null;
}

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
  ballActive?: boolean;
  level?: number;
  xp?: number;
  xpMax?: number;
  happiness?: number;
  snackIcon?: string;
  snackName?: string;
  focusActive?: boolean;
  focusRemainingSec?: number;
  focusLabel?: string;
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
      setAuthSession?(token: string): Promise<{ authenticated: boolean }>;
      clearAuthSession?(): Promise<{ authenticated: boolean }>;
      googleOAuthLogin?(): Promise<
        | { ok: true; profile: { sub: string; email: string; name: string; picture?: string } }
        | { ok: false; needsSetup?: boolean; error: string }
      >;
      hidePet(): Promise<PetSummaryState>;
      clearAllPets(): Promise<PetSummaryState>;
      setChaseMouse(enabled: boolean): Promise<PetSummaryState>;
      toggleSleep(): Promise<PetSummaryState>;
      setPetSize(size: PetSize): Promise<PetSummaryState>;
      triggerReact(): Promise<PetSummaryState>;
      feedPet?(): Promise<PetSummaryState>;
      startFocusTimer?(minutes: number, label?: string): Promise<PetSummaryState>;
      stopFocusTimer?(): Promise<PetSummaryState>;
      throwBall?(): Promise<PetSummaryState>;
      listCustomPets?(): Promise<CustomPetInfo[]>;
      uploadCustomPet?(meta: {
        name: string;
        movement: "walk" | "hop" | "cruise" | "fly" | "float";
        accent: string;
        quote: string;
      }): Promise<{ canceled: boolean; created?: CustomPetInfo; pets: CustomPetInfo[] }>;
      deleteCustomPet?(id: string): Promise<CustomPetInfo[]>;
      getPreferences?(): Promise<AppPreferencesState>;
      setAutoStart?(enabled: boolean): Promise<AppPreferencesState>;
      getPetState(): Promise<PetSummaryState>;
      downloadSprite(id: string): Promise<{ saved: boolean }>;
      onPetStateChanged?(cb: (state: PetSummaryState) => void): () => void;
    };
  }
}
