import React, { useRef } from 'react';

interface KnobProps {
  id: string;
  label: string;
  value: number;
  suffix?: string;
  onChange: (value: number) => void;
}

const SWEEP = 270;

/** Amp knob. Drag up or down to turn it. Underneath is a normal slider, so arrow keys and screen readers work too. */
export const Knob: React.FC<KnobProps> = ({ id, label, value, suffix = '', onChange }) => {
  const drag = useRef<{ y: number; x: number; start: number } | null>(null);
  const angle = -SWEEP / 2 + (value / 100) * SWEEP;

  return (
    <div className="knob">
      <div
        className="knob-dial"
        style={{ '--angle': `${angle}deg`, '--fill': `${(value / 100) * SWEEP}deg` } as React.CSSProperties}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.querySelector('input')?.focus({ focusVisible: false } as FocusOptions);
          drag.current = { x: e.clientX, y: e.clientY, start: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const moved = drag.current.y - e.clientY + (e.clientX - drag.current.x);
          const next = Math.round(Math.max(0, Math.min(100, drag.current.start + moved * 0.6)));
          if (next !== value) onChange(next);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <span className="knob-cap" aria-hidden="true" />
        <input id={id} type="range" min={0} max={100} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      </div>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>
        {value}
        {suffix}
      </output>
    </div>
  );
};
