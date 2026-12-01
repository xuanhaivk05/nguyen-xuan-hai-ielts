'use client';

import type { TableVisualData } from '@/types/contracts';

export interface MonochromeTableProps {
  visual: TableVisualData;
}

function formatCellValue(cell: string | number): string {
  if (typeof cell === 'number') {
    return Number.isInteger(cell) ? cell.toLocaleString('en-US') : String(cell);
  }
  return cell;
}

export function MonochromeTable({ visual }: MonochromeTableProps) {
  return (
    <figure
      data-testid="task1-visual-table"
      aria-label={visual.title}
      className="rounded-2xl border border-[#EDEDED] bg-white p-5"
    >
      <div className="border-b border-[#EDEDED] pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight text-[#0A0A0A]">{visual.title}</h3>
          {visual.unit && (
            <span className="rounded-full border border-[#EDEDED] bg-[#F6F6F6] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6B6B]">
              {visual.unit}
            </span>
          )}
        </div>
        {visual.subtitle && <p className="mt-1 text-xs text-[#6B6B6B]">{visual.subtitle}</p>}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-[#0A0A0A]/15">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#0A0A0A] bg-[#F6F6F6] text-[#0A0A0A]">
              {visual.headers.map((header, colIdx) => (
                <th
                  key={header}
                  scope="col"
                  className={`px-3.5 py-2.5 font-bold tracking-tight ${
                    colIdx === 0 ? 'text-left' : 'text-right'
                  }`}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row, rowIdx) => (
              <tr
                key={`${String(row[0])}-${rowIdx}`}
                className={`border-b border-[#EDEDED] last:border-b-0 ${
                  rowIdx % 2 === 1 ? 'bg-[#F6F6F6]/45' : 'bg-white'
                }`}
              >
                {row.map((cell, colIdx) => {
                  const isRowHeader = colIdx === 0;
                  const isNumeric = typeof cell === 'number';
                  if (isRowHeader) {
                    return (
                      <th
                        key={`${rowIdx}-${colIdx}`}
                        scope="row"
                        className="px-3.5 py-2.5 text-left font-semibold text-[#0A0A0A]"
                      >
                        {formatCellValue(cell)}
                      </th>
                    );
                  }
                  return (
                    <td
                      key={`${rowIdx}-${colIdx}`}
                      className={`px-3.5 py-2.5 text-[#0A0A0A] ${
                        isNumeric ? 'text-right font-medium' : 'text-left'
                      }`}
                    >
                      {formatCellValue(cell)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visual.footnote && (
        <figcaption className="mt-3 border-t border-[#EDEDED] pt-2 text-[11px] text-[#6B6B6B]">
          {visual.footnote}
        </figcaption>
      )}
    </figure>
  );
}
