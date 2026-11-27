import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ImprovPreferences {
  startingKey: string;
  volume: number;
  setStartingKey: (key: string) => void;
  setVolume: (volume: number) => void;
}

export const useImprovPreferences = create<ImprovPreferences>()(persist(
  set => ({
    startingKey: 'A',
    volume: 1,
    setStartingKey: startingKey => set({ startingKey }),
    setVolume: volume => set({ volume }),
  }),
  { name: 'improv-preferences' },
));
