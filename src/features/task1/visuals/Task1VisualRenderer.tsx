'use client';

import type { Task1VisualData } from '@/types/contracts';
import { ProcessDiagram } from '../process/ProcessDiagram';
import { BeforeAfterMapSvg } from './BeforeAfterMapSvg';
import { MonochromeChart } from './MonochromeChart';
import { MonochromeTable } from './MonochromeTable';
import { ProcessDiagramSvg } from './ProcessDiagramSvg';

export interface Task1VisualRendererProps {
  visual: Task1VisualData;
}

export function Task1VisualRenderer({ visual }: Task1VisualRendererProps) {
  switch (visual.kind) {
    case 'line':
    case 'bar':
    case 'pie':
    case 'mixed':
      return <MonochromeChart visual={visual} />;
    case 'table':
      return <MonochromeTable visual={visual} />;
    case 'process':
      if (visual.spec) {
        return (
          <ProcessDiagram spec={visual.spec} title={visual.title} subtitle={visual.subtitle} />
        );
      }
      return <ProcessDiagramSvg visual={visual} />;
    case 'map':
      return <BeforeAfterMapSvg visual={visual} />;
  }
}
