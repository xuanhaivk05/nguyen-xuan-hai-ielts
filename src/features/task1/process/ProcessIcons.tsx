import type { ReactElement } from 'react';
import { PROCESS_ICON_NAMES, type ProcessIconName } from '@/types/contracts';

export interface ProcessIconProps {
  name: ProcessIconName;
  cx: number;
  cy: number;
}

/**
 * Renders one of the 48 IELTS Academic process booklet icons inside a 48x48 box
 * centered at (cx, cy). Uses a strict uniform strokeWidth={2}, round caps/joins,
 * black (#0A0A0A) line work, and subtle monochrome (#F6F6F6 / #EDEDED) fills.
 */
export function ProcessIcon({ name, cx, cy }: ProcessIconProps): ReactElement {
  return (
    <g
      data-icon={name}
      transform={`translate(${cx - 24}, ${cy - 24})`}
      stroke="#0A0A0A"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      {renderGlyph(name)}
    </g>
  );
}

export const SUPPORTED_PROCESS_ICONS: readonly ProcessIconName[] = PROCESS_ICON_NAMES;

function renderGlyph(name: ProcessIconName): ReactElement {
  switch (name) {
    case 'furnace':
      return (
        <>
          <path d="M10 40V18a14 14 0 0 1 28 0v22H10Z" fill="#F6F6F6" />
          <path d="M17 40V28a7 7 0 0 1 14 0v12" fill="#EDEDED" />
          <path d="M24 36c-3-2-3-6 0-9 3 3 3 7 0 9Z" fill="#FFFFFF" />
          <line x1="7" y1="40" x2="41" y2="40" />
        </>
      );
    case 'kiln':
      return (
        <>
          <rect x="6" y="17" width="36" height="14" rx="4" fill="#F6F6F6" />
          <line x1="14" y1="17" x2="14" y2="31" />
          <line x1="34" y1="17" x2="34" y2="31" />
          <circle cx="15" cy="35" r="3" fill="#EDEDED" />
          <circle cx="33" cy="35" r="3" fill="#EDEDED" />
          <path d="M21 12c0-2 2-3 2-5M27 12c0-2 2-3 2-5" />
        </>
      );
    case 'conveyor':
      return (
        <>
          <rect x="6" y="25" width="36" height="10" rx="5" fill="#F6F6F6" />
          <circle cx="12" cy="30" r="2.5" fill="#0A0A0A" />
          <circle cx="24" cy="30" r="2.5" fill="#0A0A0A" />
          <circle cx="36" cy="30" r="2.5" fill="#0A0A0A" />
          <rect x="13" y="15" width="8" height="8" rx="1.5" fill="#EDEDED" />
          <rect x="26" y="15" width="8" height="8" rx="1.5" fill="#EDEDED" />
        </>
      );
    case 'tank':
      return (
        <>
          <ellipse cx="24" cy="11" rx="13" ry="4" fill="#EDEDED" />
          <path d="M11 11v22c0 2.2 5.8 4 13 4s13-1.8 13-4V11" fill="#F6F6F6" />
          <ellipse cx="24" cy="11" rx="13" ry="4" fill="#EDEDED" />
          <path d="M11 23c0 2.2 5.8 4 13 4s13-1.8 13-4" />
          <line x1="15" y1="36" x2="13" y2="42" />
          <line x1="33" y1="36" x2="35" y2="42" />
        </>
      );
    case 'pipe':
      return (
        <>
          <path d="M6 17h18a8 8 0 0 1 8 8v15h-8V25H6v-8Z" fill="#F6F6F6" />
          <line x1="8" y1="14" x2="8" y2="28" />
          <line x1="21" y1="40" x2="35" y2="40" />
          <path d="M35 20h7M39 17l3 3-3 3" />
        </>
      );
    case 'pump':
      return (
        <>
          <circle cx="24" cy="25" r="11" fill="#F6F6F6" />
          <circle cx="24" cy="25" r="4" fill="#EDEDED" />
          <path d="M6 25h7M33 18h9M24 14v5M24 31v5M18 25h3M27 25h3" />
          <line x1="14" y1="39" x2="34" y2="39" />
        </>
      );
    case 'filter':
      return (
        <>
          <polygon points="8,10 40,10 28,25 28,39 20,36 20,25" fill="#F6F6F6" />
          <line x1="13" y1="16" x2="35" y2="16" />
          <line x1="17" y1="21" x2="31" y2="21" />
        </>
      );
    case 'silo':
      return (
        <>
          <path d="M14 16a10 8 0 0 1 20 0v22H14V16Z" fill="#F6F6F6" />
          <line x1="14" y1="16" x2="34" y2="16" />
          <line x1="14" y1="24" x2="34" y2="24" />
          <line x1="14" y1="31" x2="34" y2="31" />
          <line x1="10" y1="38" x2="38" y2="38" />
        </>
      );
    case 'press':
      return (
        <>
          <line x1="10" y1="9" x2="38" y2="9" />
          <line x1="12" y1="9" x2="12" y2="39" />
          <line x1="36" y1="9" x2="36" y2="39" />
          <line x1="24" y1="9" x2="24" y2="21" />
          <rect x="16" y="21" width="16" height="5" fill="#EDEDED" />
          <rect x="15" y="31" width="18" height="6" fill="#F6F6F6" />
          <line x1="10" y1="39" x2="38" y2="39" />
        </>
      );
    case 'crusher':
      return (
        <>
          <polygon points="8,9 40,9 33,24 15,24" fill="#F6F6F6" />
          <circle cx="18" cy="32" r="5.5" fill="#EDEDED" />
          <circle cx="30" cy="32" r="5.5" fill="#EDEDED" />
          <circle cx="21" cy="16" r="2" fill="#0A0A0A" />
          <circle cx="27" cy="18" r="2" fill="#0A0A0A" />
        </>
      );
    case 'mixer':
      return (
        <>
          <path d="M11 12h26v18a10 10 0 0 1-10 10h-6a10 10 0 0 1-10-10V12Z" fill="#F6F6F6" />
          <line x1="24" y1="7" x2="24" y2="31" />
          <path d="M16 24h16M18 30h12" />
        </>
      );
    case 'truck':
      return (
        <>
          <rect x="6" y="15" width="21" height="16" rx="2" fill="#F6F6F6" />
          <path d="M27 20h9l5 6v5H27V20Z" fill="#EDEDED" />
          <circle cx="14" cy="34" r="4" fill="#FFFFFF" />
          <circle cx="34" cy="34" r="4" fill="#FFFFFF" />
        </>
      );
    case 'factory':
      return (
        <>
          <polygon points="7,39 7,21 17,27 17,21 27,27 27,13 41,13 41,39" fill="#F6F6F6" />
          <rect x="31" y="19" width="5" height="6" fill="#FFFFFF" />
          <rect x="13" y="31" width="6" height="8" fill="#EDEDED" />
          <path d="M33 9c0-2 2-2 2-4" />
        </>
      );
    case 'dam':
      return (
        <>
          <polygon points="18,11 26,11 33,39 14,39" fill="#EDEDED" />
          <path d="M6 17c3 0 4 2 7 2s3-2 6-2" />
          <path d="M6 24c3 0 4 2 7 2s3-2 6-2" />
          <path d="M28 24c5 2 8 7 13 13" />
          <line x1="6" y1="39" x2="42" y2="39" />
        </>
      );
    case 'turbine':
      return (
        <>
          <circle cx="24" cy="24" r="14" fill="#F6F6F6" />
          <circle cx="24" cy="24" r="3.5" fill="#0A0A0A" />
          <path d="M24 10c4 4 4 8 0 10M38 24c-4 4-8 4-10 0M24 38c-4-4-4-8 0-10M10 24c4-4 8-4 10 0" />
        </>
      );
    case 'pylon':
      return (
        <>
          <polygon points="24,8 34,39 14,39" fill="#F6F6F6" />
          <line x1="12" y1="16" x2="36" y2="16" />
          <line x1="10" y1="24" x2="38" y2="24" />
          <line x1="18" y1="24" x2="31" y2="39" />
          <line x1="30" y1="24" x2="17" y2="39" />
        </>
      );
    case 'panel':
      return (
        <>
          <polygon points="11,13 39,13 35,31 7,31" fill="#F6F6F6" />
          <line x1="9" y1="22" x2="37" y2="22" />
          <line x1="20" y1="13" x2="17" y2="31" />
          <line x1="29" y1="13" x2="26" y2="31" />
          <line x1="22" y1="31" x2="22" y2="39" />
          <line x1="15" y1="39" x2="29" y2="39" />
        </>
      );
    case 'sun':
      return (
        <>
          <circle cx="24" cy="24" r="8" fill="#F6F6F6" />
          <path d="M24 8v4M24 36v4M8 24h4M36 24h4M12.7 12.7l2.8 2.8M32.5 32.5l2.8 2.8M35.3 12.7l-2.8 2.8M15.5 32.5l-2.8 2.8" />
        </>
      );
    case 'cloud':
      return (
        <path
          d="M14 34h21a7 7 0 0 0 .8-13.9A9.5 9.5 0 0 0 17 17.5 7.5 7.5 0 0 0 14 34Z"
          fill="#F6F6F6"
        />
      );
    case 'rain':
      return (
        <>
          <path
            d="M13 26h22a6 6 0 0 0 .6-12A8.5 8.5 0 0 0 17 12a6.5 6.5 0 0 0-4 14Z"
            fill="#F6F6F6"
          />
          <path d="M16 31l-2 7M24 31l-2 7M32 31l-2 7" />
        </>
      );
    case 'river':
      return (
        <>
          <path d="M14 8c8 6 8 11 0 16s-8 10 2 16" />
          <path d="M26 8c8 6 8 11 0 16s-8 10 2 16" />
          <path d="M20 15c3 2 3 5 0 7M20 29c3 2 3 5 0 7" />
        </>
      );
    case 'sea':
      return (
        <>
          <path d="M7 20c4-3 8-3 12 0s8 3 12 0 7-3 10 0" />
          <path d="M7 28c4-3 8-3 12 0s8 3 12 0 7-3 10 0" />
          <path d="M7 36c4-3 8-3 12 0s8 3 12 0 7-3 10 0" />
        </>
      );
    case 'tree':
      return (
        <>
          <circle cx="24" cy="19" r="10" fill="#F6F6F6" />
          <line x1="24" y1="29" x2="24" y2="40" />
          <line x1="24" y1="24" x2="19" y2="20" />
          <line x1="24" y1="22" x2="29" y2="18" />
          <line x1="17" y1="40" x2="31" y2="40" />
        </>
      );
    case 'seed':
      return (
        <>
          <path d="M24 10c8 5 11 14 7 22-4 7-10 7-14 0-4-8-1-17 7-22Z" fill="#F6F6F6" />
          <path d="M24 14v20" />
        </>
      );
    case 'egg':
      return (
        <>
          <path d="M24 9c7 0 12 10 12 18a12 12 0 0 1-24 0c0-8 5-18 12-18Z" fill="#F6F6F6" />
          <circle cx="20" cy="26" r="1.5" fill="#0A0A0A" />
          <circle cx="27" cy="22" r="1.2" fill="#0A0A0A" />
        </>
      );
    case 'larva':
      return (
        <>
          <circle cx="12" cy="26" r="5" fill="#EDEDED" />
          <circle cx="20" cy="24" r="5" fill="#F6F6F6" />
          <circle cx="28" cy="26" r="5" fill="#EDEDED" />
          <circle cx="36" cy="25" r="4.5" fill="#F6F6F6" />
          <path d="M9 21l-2-4M13 21l1-4" />
        </>
      );
    case 'chrysalis':
      return (
        <>
          <line x1="10" y1="10" x2="38" y2="10" />
          <line x1="24" y1="10" x2="24" y2="15" />
          <path d="M24 15c6 3 8 10 5 18-2 5-4 7-5 7s-3-2-5-7c-3-8-1-15 5-18Z" fill="#F6F6F6" />
          <path d="M19 23h10M19 29h10" />
        </>
      );
    case 'butterfly':
      return (
        <>
          <path d="M24 22c-6-9-15-9-15-2 0 5 6 7 15 4Z" fill="#F6F6F6" />
          <path d="M24 22c6-9 15-9 15-2 0 5-6 7-15 4Z" fill="#F6F6F6" />
          <path d="M24 25c-7 2-12 8-8 12 3 3 7 0 8-7Z" fill="#EDEDED" />
          <path d="M24 25c7 2 12 8 8 12-3 3-7 0-8-7Z" fill="#EDEDED" />
          <line x1="24" y1="15" x2="24" y2="36" />
          <path d="M24 16l-3-5M24 16l3-5" />
        </>
      );
    case 'fry':
      return (
        <>
          <path d="M12 24c5-5 14-5 20 0l7-4-2 4 2 4-7-4c-6 5-15 5-20 0Z" fill="#F6F6F6" />
          <circle cx="17" cy="23.5" r="1.2" fill="#0A0A0A" />
        </>
      );
    case 'fish':
      return (
        <>
          <path d="M8 24c7-9 20-9 26 0l7-6v12l-7-6c-6 9-19 9-26 0Z" fill="#F6F6F6" />
          <path d="M20 17l4-4 2 4" />
          <circle cx="15" cy="23" r="1.5" fill="#0A0A0A" />
        </>
      );
    case 'bottle':
      return (
        <>
          <path d="M20 8h8v5l4 6v19a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V19l4-6V8Z" fill="#F6F6F6" />
          <line x1="19" y1="8" x2="29" y2="8" />
          <rect x="18" y="24" width="12" height="8" fill="#EDEDED" />
        </>
      );
    case 'cullet':
      return (
        <>
          <polygon points="10,33 17,22 23,31 15,37" fill="#F6F6F6" />
          <polygon points="22,20 31,13 36,23 26,26" fill="#EDEDED" />
          <polygon points="26,35 33,27 39,35 31,39" fill="#F6F6F6" />
        </>
      );
    case 'box':
      return (
        <>
          <polygon points="24,9 39,17 39,33 24,41 9,33 9,17" fill="#F6F6F6" />
          <polyline points="9,17 24,25 39,17" />
          <line x1="24" y1="25" x2="24" y2="41" />
        </>
      );
    case 'roller':
      return (
        <>
          <circle cx="18" cy="18" r="6" fill="#EDEDED" />
          <circle cx="18" cy="31" r="6" fill="#EDEDED" />
          <circle cx="32" cy="24.5" r="6" fill="#F6F6F6" />
          <line x1="7" y1="24.5" x2="26" y2="24.5" />
        </>
      );
    case 'heater':
      return (
        <>
          <rect x="9" y="11" width="30" height="26" rx="4" fill="#F6F6F6" />
          <path d="M16 31c0-4 3-5 3-9s-3-5-3-9" />
          <path d="M24 31c0-4 3-5 3-9s-3-5-3-9" />
          <path d="M32 31c0-4 3-5 3-9s-3-5-3-9" />
        </>
      );
    case 'cooler':
      return (
        <>
          <rect x="9" y="11" width="30" height="26" rx="4" fill="#F6F6F6" />
          <line x1="24" y1="15" x2="24" y2="33" />
          <line x1="15" y1="24" x2="33" y2="24" />
          <line x1="17.5" y1="17.5" x2="30.5" y2="30.5" />
          <line x1="30.5" y1="17.5" x2="17.5" y2="30.5" />
        </>
      );
    case 'centrifuge':
      return (
        <>
          <circle cx="24" cy="24" r="14" fill="#F6F6F6" />
          <circle cx="24" cy="24" r="5" fill="#EDEDED" />
          <path d="M24 14a10 10 0 0 1 10 10M31 19l3 5-5-1" />
          <path d="M24 34a10 10 0 0 1-10-10M17 29l-3-5 5 1" />
        </>
      );
    case 'fermenter':
      return (
        <>
          <path d="M13 14a11 5 0 0 1 22 0v15l-11 11-11-11V14Z" fill="#F6F6F6" />
          <circle cx="21" cy="23" r="1.5" fill="#0A0A0A" />
          <circle cx="27" cy="20" r="1.5" fill="#0A0A0A" />
          <circle cx="24" cy="27" r="1.5" fill="#0A0A0A" />
          <line x1="15" y1="29" x2="13" y2="40" />
          <line x1="33" y1="29" x2="35" y2="40" />
        </>
      );
    case 'grinder':
      return (
        <>
          <polygon points="13,10 35,10 29,22 19,22" fill="#F6F6F6" />
          <rect x="14" y="22" width="20" height="15" rx="3" fill="#EDEDED" />
          <circle cx="24" cy="29.5" r="4" fill="#FFFFFF" />
          <line x1="28" y1="29.5" x2="39" y2="29.5" />
        </>
      );
    case 'roaster':
      return (
        <>
          <circle cx="24" cy="22" r="11" fill="#F6F6F6" />
          <path d="M18 20c3-3 9-3 12 0M18 25c3 3 9 3 12 0" />
          <path d="M17 38c0-2 2-3 2-5M24 38c0-2 2-3 2-5M31 38c0-2 2-3 2-5" />
        </>
      );
    case 'mould':
      return (
        <>
          <polygon points="8,18 40,18 36,32 12,32" fill="#F6F6F6" />
          <rect x="13" y="21" width="6" height="7" fill="#EDEDED" />
          <rect x="21" y="21" width="6" height="7" fill="#EDEDED" />
          <rect x="29" y="21" width="6" height="7" fill="#EDEDED" />
        </>
      );
    case 'warehouse':
      return (
        <>
          <polygon points="7,21 24,10 41,21 41,39 7,39" fill="#F6F6F6" />
          <rect x="16" y="25" width="16" height="14" fill="#EDEDED" />
          <line x1="16" y1="30" x2="32" y2="30" />
          <line x1="16" y1="35" x2="32" y2="35" />
        </>
      );
    case 'screen':
      return (
        <>
          <rect x="9" y="11" width="30" height="26" rx="2" fill="#F6F6F6" />
          <line x1="9" y1="19" x2="39" y2="19" />
          <line x1="9" y1="28" x2="39" y2="28" />
          <line x1="19" y1="11" x2="19" y2="37" />
          <line x1="29" y1="11" x2="29" y2="37" />
        </>
      );
    case 'digester':
      return (
        <>
          <path d="M11 24a13 11 0 0 1 26 0v14H11V24Z" fill="#F6F6F6" />
          <line x1="11" y1="24" x2="37" y2="24" />
          <path d="M24 13V8h8" />
          <path d="M16 32c3-2 5-2 8 0s5 2 8 0" />
        </>
      );
    case 'membrane':
      return (
        <>
          <rect x="8" y="13" width="32" height="22" rx="4" fill="#F6F6F6" />
          <line x1="21" y1="13" x2="21" y2="35" strokeDasharray="3 3" />
          <line x1="27" y1="13" x2="27" y2="35" strokeDasharray="3 3" />
          <path d="M11 24h7M15 21l3 3-3 3M30 24h7M34 21l3 3-3 3" />
        </>
      );
    case 'peat':
      return (
        <>
          <rect x="8" y="23" width="32" height="15" rx="2" fill="#EDEDED" />
          <line x1="8" y1="30" x2="40" y2="30" />
          <path d="M15 23v-8M15 18l-3-3M24 23V13M24 17l3-3M33 23v-9M33 18l-3-3" />
        </>
      );
    case 'coal_seam':
      return (
        <>
          <rect x="8" y="11" width="32" height="8" fill="#F6F6F6" />
          <rect x="8" y="19" width="32" height="10" fill="#EDEDED" />
          <line x1="11" y1="24" x2="37" y2="24" />
          <rect x="8" y="29" width="32" height="9" fill="#F6F6F6" />
        </>
      );
    case 'boiler':
      return (
        <>
          <rect x="13" y="12" width="22" height="26" rx="5" fill="#F6F6F6" />
          <circle cx="24" cy="21" r="4.5" fill="#FFFFFF" />
          <line x1="24" y1="21" x2="26.5" y2="18.5" />
          <path d="M20 12V8h8M21 33c0-2 2-3 2-5M27 33c0-2 2-3 2-5" />
        </>
      );
  }
}
