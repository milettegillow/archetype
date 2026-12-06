/**
 * House animals as simple, original single-colour silhouettes. Each fills with
 * currentColor and is drawn on a 64 × 64 grid.
 */

type IconProps = { className?: string };

function Svg({
  className,
  children,
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="currentColor"
      aria-hidden
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

/** A lion's head from the front: a scalloped mane around an eared face. */
export function LionIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        fillRule="evenodd"
        d="M39.0 8.5 A8.5 8.5 0 0 1 50.9 16.1 A8.5 8.5 0 0 1 56.7 28.9 A8.5 8.5 0 0 1 54.7 42.9 A8.5 8.5 0 0 1 45.5 53.5 A8.5 8.5 0 0 1 32.0 57.5 A8.5 8.5 0 0 1 18.5 53.5 A8.5 8.5 0 0 1 9.3 42.9 A8.5 8.5 0 0 1 7.3 28.9 A8.5 8.5 0 0 1 13.1 16.1 A8.5 8.5 0 0 1 25.0 8.5 A8.5 8.5 0 0 1 39.0 8.5 Z M20.4 22.6 C18.7 17.4 21.6 13.4 25.6 15.1 C28.5 13.7 35.5 13.7 38.4 15.1 C42.4 13.4 45.3 17.4 43.6 22.6 C46.5 27.3 47.1 33.1 44.8 38.9 C43.0 44.7 37.8 49.9 32.0 49.9 C26.2 49.9 21.0 44.7 19.2 38.9 C16.9 33.1 17.5 27.3 20.4 22.6 Z M22 24 C20.5 19.5 23 16 26.5 17.5 C29 16.3 35 16.3 37.5 17.5 C41 16 43.5 19.5 42 24 C44.5 28 45 33 43 38 C41.5 43 37 47.5 32 47.5 C27 47.5 22.5 43 21 38 C19 33 19.5 28 22 24 Z M25.6 29.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0 Z M34.6 29.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0 Z M29.3 35.5 L34.7 35.5 L32 39 Z M28 41.5 Q32 45 36 41.5 Q32 43.3 28 41.5 Z"
      />
    </Svg>
  );
}

/** A badger's head from the front, with the pale stripes cut away. */
export function BadgerIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        fillRule="evenodd"
        d="M32 60 C27 60 24 57 21 52 C15 44 9 34 9 25 C9 17 13 11 19 9 C17 6 18 3 21 3 C24 3 26 5 26 7 C30 6.3 34 6.3 38 7 C38 5 40 3 43 3 C46 3 47 6 45 9 C51 11 55 17 55 25 C55 34 49 44 43 52 C40 57 37 60 32 60 Z M28 7.5 C30 7 34 7 36 7.5 C36 22 34.5 36 33.2 46 L30.8 46 C29.5 36 28 22 28 7.5 Z M10 26 C13 24 17 26 20 31 C23 36 25 42 27 50 C21 47 15 41 12 35 C10.6 32 10 29 10 26 Z M54 26 C51 24 47 26 44 31 C41 36 39 42 37 50 C43 47 49 41 52 35 C53.4 32 54 29 54 26 Z M20.5 26.5 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z M39.5 26.5 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z"
      />
    </Svg>
  );
}

/** A raven in profile, facing left. */
export function RavenIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        fillRule="evenodd"
        d="M4 24 L15 18.5 C17 13.5 22 11 27 12.5 C31.5 14 34 18 35.5 22.5 C44 24.5 52 29 61 38 L58.5 41 C54.5 39.5 50.5 38.8 47 38.8 C47.5 43.5 45 47.5 41 49.5 L41.5 57 L39 57 L38.2 50 L35 50.3 L35.5 57 L33 57 L32.2 50 C25.5 48 21.5 41.5 21.5 33.5 C21.5 29.5 20.5 27 17 26 Z M20 18.2 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0 Z"
      />
    </Svg>
  );
}

/** A snake in an S-curve, head raised, tongue out. */
export function SnakeIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M52 55 C34 56 14 53 14 44 C14 33 50 35 50 23 C50 16 42 13 32 14.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={7}
        strokeLinecap="round"
      />
      <ellipse cx="25" cy="15" rx="8.5" ry="6" />
      <path
        d="M17 15 L10 15 M10 15 L6.5 12 M10 15 L6.5 18"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}
