import { lazy, Suspense } from 'react';
import type { FretboardDiagramProps } from './FretboardDiagramSvg';
import { DIAGRAM_SIZES } from './diagramSizes';

// The drawing library is large and diagrams sit below the music, so it loads
// after the page shows.
const FretboardDiagramSvg = lazy(() => import('./FretboardDiagramSvg'));

/** One chord shape; an empty box of the same size until the drawing code arrives. */
export function FretboardDiagram(props: FretboardDiagramProps) {
  const { width, height } = DIAGRAM_SIZES[props.size ?? 'medium'];
  return (
    <Suspense fallback={<div style={{ width, height }} aria-hidden="true" />}>
      <FretboardDiagramSvg {...props} />
    </Suspense>
  );
}
