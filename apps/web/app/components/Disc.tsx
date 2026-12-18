import { useId } from 'react';
import styles from './Disc.module.css';

const BITE_START = '379.7 248.1';
const BITE_CURVE = 'C358 256 344 270 350 286 C356 304 334 326 319.6 342.5';

const DISC_PATH = `M200 14 A186 186 0 0 1 ${BITE_START} ${BITE_CURVE} A186 186 0 1 1 200 14Z`;
const BITE_EDGE = `M${BITE_START} ${BITE_CURVE}`;

export default function Disc({ spin = false }: { spin?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const clip = `${uid}-face`;
  const fill = `${uid}-fill`;
  const grooves = [88, 100, 112, 124, 136, 148, 160, 172];

  return (
    <svg
      className={`${styles.disc} ${spin ? styles.spin : ''}`}
      viewBox="0 0 400 400"
      role="img"
      aria-label="Burned mix CD"
    >
      <defs>
        <clipPath id={clip}>
          <path d={DISC_PATH} />
        </clipPath>
        <radialGradient id={fill} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#3a241c" />
          <stop offset="42%" stopColor="#1a1410" />
          <stop offset="100%" stopColor="#0c0808" />
        </radialGradient>
      </defs>

      <path fill={`url(#${fill})`} d={DISC_PATH} />

      <g clipPath={`url(#${clip})`} stroke="#2a1c18" strokeWidth="1" fill="none">
        {grooves.map((r) => (
          <circle key={r} cx="200" cy="200" r={r} />
        ))}
      </g>

      <ellipse
        cx="148"
        cy="112"
        rx="96"
        ry="34"
        fill="#f3e4da"
        opacity="0.08"
        transform="rotate(-26 148 112)"
        clipPath={`url(#${clip})`}
      />

      <circle cx="200" cy="200" r="78" fill="#e8d2c4" />
      <circle cx="200" cy="200" r="74" fill="none" stroke="#14080c" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="14" fill="#14080c" />

      <text
        className={styles.sharpie}
        x="200"
        y="168"
        textAnchor="middle"
        dominantBaseline="central"
        transform="rotate(-8 200 168)"
      >
        SKIP
      </text>
      <text className={styles.mix} x="200" y="242" textAnchor="middle" dominantBaseline="central">
        MIX 04
      </text>

      <path
        d={BITE_EDGE}
        fill="none"
        stroke="#0c0808"
        strokeWidth="14"
        opacity="0.6"
        clipPath={`url(#${clip})`}
      />
    </svg>
  );
}
