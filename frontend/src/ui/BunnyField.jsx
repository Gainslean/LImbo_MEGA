import React, { useMemo } from "react";

// sprite: ?? PNG (ASCII-safe)
const BUNNY_SRC =
  "https://raw.githubusercontent.com/twitter/twemoji/master/assets/72x72/1f430.png";

function rand(min, max) { return Math.random() * (max - min) + min; }

export default function BunnyField({ count = 26 }) {
  const items = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const size = Math.round(rand(22, 64));       // px
      const left = Math.round(rand(-5, 105));      // vw%
      const duration = rand(8, 18);                // s
      const delay = rand(0, 8);                    // s
      const hop = rand(1.0, 2.4);                  // s
      const opacity = rand(0.10, 0.35);
      const invert = Math.random() > 0.5 ? 1 : 0;
      const driftX = rand(-20, 20);                // разнообразные траектории
      const arc = Math.random() > 0.5 ? "arcA" : "arcB";

      return { id: i, size, left, duration, delay, hop, opacity, invert, driftX, arc };
    });
  }, [count]);

  return (
    <div className="bunnies" aria-hidden="true">
      {items.map((b) => (
        <div
          key={b.id}
          className={`bunny ${b.invert ? "invert" : ""} ${b.arc}`}
          style={{
            left: `${b.left}vw`,
            animationDuration: `${b.duration}s`,
            animationDelay: `${b.delay}s`,
            opacity: b.opacity,
            "--driftx": `${b.driftX}vw`,
          }}
        >
          <img
            src={BUNNY_SRC}
            width={b.size}
            height={b.size}
            alt=""
            style={{ animationDuration: `${b.hop}s` }}
          />
        </div>
      ))}
    </div>
  );
}
