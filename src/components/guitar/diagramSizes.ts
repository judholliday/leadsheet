export const DIAGRAM_SIZES = {
  small: { width: 80, height: 100 },
  medium: { width: 120, height: 150 },
  large: { width: 160, height: 200 },
};

export type DiagramSize = keyof typeof DIAGRAM_SIZES;
