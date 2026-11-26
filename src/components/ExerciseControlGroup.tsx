import type { ReactNode } from 'react';

export default function ExerciseControlGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-fg-strong">{label}</legend>
      {children}
    </fieldset>
  );
}
