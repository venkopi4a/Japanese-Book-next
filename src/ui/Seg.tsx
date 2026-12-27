/** Two or three choices in one bar; the light part slides to the one that is chosen. */
export function Seg<T extends string>({ label, options, value, onChange, style = '' }: { label: string; options: [value: T, text: string, name?: string][]; value: T; onChange: (v: T) => void; style?: string }) {
  const i = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div class="seg-toggle" role="group" aria-label={label} style={`--i:${i};--n:${options.length};${style}`}>
      {options.map(([v, text, name]) => <button key={v} type="button" name={name} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}
