import { drawCar, paintHex } from "@/lib/draw/car";

/** A small drawing of the car in its own colour, so cars are recognised before the plate is read. */
export function CarPicture({ id, body, color, width, className = "" }: { id: string; body: string; color: string | null; width?: number; className?: string }) {
  const car = drawCar(body, paintHex(color), `car-${id}`);
  return (
    <svg
      viewBox={`-3 -3 ${car.width + 6} ${car.height + 6}`}
      width={width}
      aria-hidden
      className={`shrink-0 rtl:-scale-x-100 ${className}`}
      style={{ filter: "drop-shadow(0 0 0.6px rgb(0 0 0 / 0.55))" }}
      dangerouslySetInnerHTML={{ __html: car.svg }}
    />
  );
}
