/**
 * Primary interactive control — light glossy face; the frame and lettering tell the role: red primary, dark secondary, bright red danger, grey ghost.
 */
export interface ButtonProps {
  /** Visual treatment. */
  variant?: "primary" | "secondary" | "danger" | "ghost";
  disabled?: boolean;
  /** When set, renders a fixed AP-cost chip on the right edge. */
  apCost?: number | null;
  apType?: "build" | "nav" | "research" | "economy" | "strategy";
  children?: React.ReactNode;
  onClick?: () => void;
}
