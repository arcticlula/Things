/**
 * The grid of a cabinet or an organizer while it is being laid out.
 *
 * Every operation here takes a grid with no gaps and gives back a grid with no gaps, so
 * whatever is on screen can always be saved.
 */
export interface ILayoutCell {
    // Empty while the division goes by its automatic, numbered name
    name: string;
    x_pos: number;
    y_pos: number;
    x_units: number;
    y_units: number;
}

export interface ILayoutRect {
    x_pos: number;
    y_pos: number;
    x_units: number;
    y_units: number;
}

export const MAX_GRID_UNITS = 30;
// A transaction is capped at 500 writes, and each division is one of them
export const MAX_DIVISIONS = 450;

const byPosition = (a: ILayoutRect, b: ILayoutRect) => a.y_pos - b.y_pos || a.x_pos - b.x_pos;

const overlaps = (a: ILayoutRect, b: ILayoutRect) =>
    a.x_pos < b.x_pos + b.x_units && b.x_pos < a.x_pos + a.x_units &&
    a.y_pos < b.y_pos + b.y_units && b.y_pos < a.y_pos + a.y_units;

const singleCells = ({ x_pos, y_pos, x_units, y_units }: ILayoutRect): ILayoutCell[] =>
    Array.from({ length: x_units * y_units }, (_, i) => ({
        name: '',
        x_pos: x_pos + (i % x_units),
        y_pos: y_pos + Math.floor(i / x_units),
        x_units: 1,
        y_units: 1
    }));

/** Cuts the cells to a new grid size and fills whatever is left empty with single cells. */
export const fitLayout = (cells: ILayoutCell[], columns: number, rows: number): ILayoutCell[] => {
    const kept = cells
        .filter(cell => cell.x_pos < columns && cell.y_pos < rows)
        .map(cell => ({
            ...cell,
            x_units: Math.min(cell.x_units, columns - cell.x_pos),
            y_units: Math.min(cell.y_units, rows - cell.y_pos)
        }));

    const added = singleCells({ x_pos: 0, y_pos: 0, x_units: columns, y_units: rows })
        .filter(cell => !kept.some(other => overlaps(cell, other)));

    return [...kept, ...added].sort(byPosition);
};

/** Grows a selection until it no longer cuts through any cell. */
export const wholeCellsRect = (cells: ILayoutCell[], rect: ILayoutRect): ILayoutRect => {
    let left = rect.x_pos;
    let top = rect.y_pos;
    let right = rect.x_pos + rect.x_units;
    let bottom = rect.y_pos + rect.y_units;
    let grown = true;

    while (grown) {
        grown = false;
        for (const cell of cells) {
            if (!overlaps(cell, { x_pos: left, y_pos: top, x_units: right - left, y_units: bottom - top })) continue;

            const next = [
                Math.min(left, cell.x_pos),
                Math.min(top, cell.y_pos),
                Math.max(right, cell.x_pos + cell.x_units),
                Math.max(bottom, cell.y_pos + cell.y_units)
            ];
            if (next[0] !== left || next[1] !== top || next[2] !== right || next[3] !== bottom) {
                [left, top, right, bottom] = next;
                grown = true;
            }
        }
    }

    return { x_pos: left, y_pos: top, x_units: right - left, y_units: bottom - top };
};

/** Joins every cell the selection touches into one, which keeps the first name given. */
export const mergeCells = (cells: ILayoutCell[], selection: ILayoutRect): ILayoutCell[] => {
    const rect = wholeCellsRect(cells, selection);
    const name = cells.filter(cell => overlaps(cell, rect)).sort(byPosition).find(cell => cell.name)?.name || '';

    return [...cells.filter(cell => !overlaps(cell, rect)), { ...rect, name }].sort(byPosition);
};

/** Breaks a cell back into single ones. The first keeps the name. */
export const splitCell = (cells: ILayoutCell[], index: number): ILayoutCell[] => {
    const target = cells[index];
    const pieces = singleCells(target);
    pieces[0].name = target.name;

    return [...cells.filter(cell => cell !== target), ...pieces].sort(byPosition);
};

/** Expects cells in reading order, which every function above returns them in. */
export const cellLabel = (cell: ILayoutCell, index: number, prefix: string): string =>
    cell.name.trim() || `${prefix.trim()} ${index + 1}`.trim();

/** "Box 4" becomes "Box 5", and a name with no number at the end becomes "Box 2". */
export const nextName = (name: string): string => {
    const match = name.trim().match(/^(.*?)(\d+)$/);
    if (!match) return `${name.trim()} 2`;
    return match[1] + String(Number(match[2]) + 1).padStart(match[2].length, '0');
};
