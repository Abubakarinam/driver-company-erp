import { drawCar, paintHex } from "@/lib/draw/car";
import { LAYERS, PALETTE, type Phase } from "@/lib/draw/riyadh";

export interface SceneCar {
  id: string;
  body: string;
  color: string | null;
}

/** Where each car stands on the road: from the left in percent, and in which lane. */
const SPOTS: { x: number; back?: boolean }[] = [{ x: 64 }, { x: 40 }, { x: 84 }, { x: 53, back: true }, { x: 15 }, { x: 75, back: true }, { x: 27, back: true }];

/**
 * The company's own cars on a road through Riyadh, at the present time of day.
 * "arrive": they roll in and stop within a few seconds. "drive": they keep driving.
 */
export function Scene({ phase, cars, mode, className = "", children }: { phase: Phase; cars: SceneCar[]; mode: "arrive" | "drive"; className?: string; children?: React.ReactNode }) {
  const p = PALETTE[phase];
  return (
    <div
      className={`scene scene-${mode} ${className}`}
      data-phase={phase}
      style={{ background: p.sky, "--road": p.road, "--dash": p.dash, "--kerb-a": p.kerb[0], "--kerb-b": p.kerb[1], "--scrim": p.scrim } as React.CSSProperties}
    >
      <div aria-hidden className="scene-view">
        <i className="scene-sun" />
        {LAYERS.map((l) => (
          <div key={l} className={`scene-strip scene-${l}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {[0, 1, 2, 3].map((i) => <img key={i} src={`/scene/${phase}-${l}.svg`} alt="" draggable={false} />)}
          </div>
        ))}
        <div className="scene-road"><i className="scene-kerb" /><i className="scene-dash" /></div>
        {cars.slice(0, SPOTS.length).map((c, i) => {
          const d = drawCar(c.body, paintHex(c.color), `road-${i}`, { spin: true });
          const s = SPOTS[i];
          return (
            <div key={c.id} className="scene-car" data-i={i} style={{ left: `${s.x}%`, zIndex: s.back ? 3 : 4, "--k": s.back ? 0.8 : 1, "--lane": s.back ? "0.4" : "0.1", "--i": i } as React.CSSProperties}>
              {p.lit ? <i className="scene-beam" /> : null}
              <svg viewBox={`-3 -3 ${d.width + 6} ${d.height + 6}`} style={{ "--w": d.width } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: d.svg }} />
            </div>
          );
        })}
      </div>
      {children}
    </div>
  );
}
