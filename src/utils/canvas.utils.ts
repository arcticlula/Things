// Canvas utility functions

type StorageLike = {
    type?: string;
    x_units: number;
    y_units: number;
    ratio?: number;
    parent?: StorageLike | null;
};

/**
 * Calculate optimal canvas dimensions based on storage aspect ratio.
 * 
 * @param storage - The storage object
 * @param maxWidth - Maximum canvas width
 * @param maxHeight - Maximum canvas height
 * @returns Object with width and height properties
 */
export function calculateCanvasDimensions(
    storage: StorageLike | null,
    maxWidth: number,
    maxHeight: number
): { width: number; height: number } {
    if (!storage) {
        return { width: maxWidth, height: maxHeight };
    }

    // For drawers and slots, use the parent container dimensions
    let stg = storage;
    if (storage.type === 'drawer' || storage.type === 'slot') {
        if (storage.parent && typeof storage.parent === 'object') {
            stg = storage.parent;
        } else {
            // Fallback to storage itself if no parent or parent is just an ID string
            return { width: maxWidth, height: maxHeight };
        }
    }

    const storageWidth = stg.x_units;
    const storageHeight = stg.y_units;

    // Apply ratio for organizers and cabinets
    const ratio = (stg.type === 'organizer' || stg.type === 'cabinet') ? (stg.ratio || 1.0) : 1.0;

    // Calculate aspect ratio with ratio applied to width
    const aspectRatio = (storageWidth * ratio) / storageHeight;

    // Determine which dimension is limiting
    if (aspectRatio >= maxWidth / maxHeight) {
        // Width is limiting
        return {
            width: maxWidth,
            height: Math.floor(maxWidth / aspectRatio)
        };
    } else {
        // Height is limiting
        return {
            width: Math.floor(maxHeight * aspectRatio),
            height: maxHeight
        };
    }
}


/**
 * Give a canvas as many pixels as the screen has for its size, or a Retina display shows
 * it blurred. Drawing still counts in CSS pixels. Clears the canvas when the size changes.
 */
export function sizeCanvas(canvas: HTMLCanvasElement, width: number, height: number): void {
    const density = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
    }
    canvas.getContext('2d')?.setTransform(density, 0, 0, density, 0, 0);
}

/**
 * Break a single word that is wider than maxWidth into chunks that fit.
 */
function breakWord(ctx: CanvasRenderingContext2D, word: string, maxWidth: number): string[] {
    const chunks: string[] = [];
    let current = '';

    for (const char of word) {
        if (current && ctx.measureText(current + char).width > maxWidth) {
            chunks.push(current);
            current = char;
        } else {
            current += char;
        }
    }

    if (current) chunks.push(current);
    return chunks.length ? chunks : [word];
}

/**
 * Wrap a text into lines that fit within maxWidth using the current ctx font.
 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let current = '';

    for (const word of text.split(/\s+/).filter(Boolean)) {
        const candidate = current ? `${current} ${word}` : word;

        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
            continue;
        }

        if (current) {
            lines.push(current);
            current = '';
        }

        if (ctx.measureText(word).width <= maxWidth) {
            current = word;
        } else {
            const chunks = breakWord(ctx, word, maxWidth);
            lines.push(...chunks.slice(0, -1));
            current = chunks[chunks.length - 1];
        }
    }

    if (current) lines.push(current);
    return lines.length ? lines : [text];
}

/**
 * Cut a line down so it fits within maxWidth, appending an ellipsis.
 */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (ctx.measureText(text).width <= maxWidth) return text;

    let cut = text;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
        cut = cut.slice(0, -1);
    }
    return `${cut}…`;
}

const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 15;
const MAX_NAME_LINES = 3;
const LINE_SPACING = 1.2;
const STICKER_PADDING_X = 5;
const STICKER_PADDING_Y = 2;

/**
 * Draw a centered white sticker with the storage name and its thing count.
 *
 * The layout adapts to the cell's shape: normally the count sits on its own
 * line under the (wrapped) name, but in a cell that is much wider than it is
 * tall there is no room to stack, so the count goes inline on a single line
 * rather than shrinking the text to nothing or dropping the count.
 * The sticker is always kept inside the cell.
 */
export function drawCellLabel(
    ctx: CanvasRenderingContext2D,
    options: {
        x: number;
        y: number;
        width: number;
        height: number;
        name: string;
        count?: number;
        maxFontSize?: number;
    }
): void {
    const { x, y, width, height, name, count = 0 } = options;

    if (!name) return;

    // Margins scale with the cell, otherwise a fixed inset eats most of a small one
    const marginX = Math.min(7, width * 0.08);
    const marginY = Math.min(7, height * 0.12);
    const availableWidth = Math.max(width - marginX * 2, 12);
    const availableHeight = Math.max(height - marginY * 2, 10);
    const textWidth = Math.max(availableWidth - STICKER_PADDING_X * 2, 8);

    const countLabel = count > 0 ? `(${count})` : null;

    // Always start from the largest size and let the fit test below shrink it.
    // Deriving the start size from the cell height instead would punish a short
    // cell twice and leave a wide one tiny with all its width unused.
    const startSize = options.maxFontSize ?? MAX_FONT_SIZE;

    const fits = (lines: string[], size: number) =>
        lines.length * size * LINE_SPACING + STICKER_PADDING_Y * 2 <= availableHeight;

    let fontSize = MIN_FONT_SIZE;
    let lines: string[] | null = null;

    for (let size = Math.max(startSize, MIN_FONT_SIZE); size >= MIN_FONT_SIZE; size--) {
        ctx.font = `${size}px Arial`;
        fontSize = size;

        // Preferred: name wrapped over up to MAX_NAME_LINES, count on its own line
        const stacked = wrapText(ctx, name, textWidth);
        if (stacked.length <= MAX_NAME_LINES) {
            const candidate = countLabel ? [...stacked, countLabel] : stacked;
            if (fits(candidate, size)) {
                lines = candidate;
                break;
            }
        }

        // Wide and short: use the horizontal room instead of shrinking to fit a stack
        if (countLabel) {
            const inline = wrapText(ctx, `${name} ${countLabel}`, textWidth);
            if (inline.length === 1 && fits(inline, size)) {
                lines = inline;
                break;
            }
        }
    }

    // Nothing fit even at the minimum size: keep what the height allows and ellipsize,
    // preferring to keep the count visible over showing more of the name
    if (!lines) {
        ctx.font = `${MIN_FONT_SIZE}px Arial`;
        fontSize = MIN_FONT_SIZE;

        const lineHeight = fontSize * LINE_SPACING;
        const roomForLines = Math.max(
            1,
            Math.floor((availableHeight - STICKER_PADDING_Y * 2) / lineHeight)
        );

        if (roomForLines === 1) {
            lines = [countLabel ? `${name} ${countLabel}` : name];
        } else {
            const nameLines = wrapText(ctx, name, textWidth);
            const kept = nameLines.slice(0, countLabel ? roomForLines - 1 : roomForLines);

            if (kept.length < nameLines.length) {
                kept[kept.length - 1] = ellipsize(ctx, kept[kept.length - 1], textWidth);
            }

            lines = countLabel ? [...kept, countLabel] : kept;
        }
    }

    ctx.font = `${fontSize}px Arial`;
    lines = lines.map(line => ellipsize(ctx, line, textWidth));

    const lineHeight = fontSize * LINE_SPACING;
    const widest = Math.max(...lines.map(line => ctx.measureText(line).width));
    const stickerWidth = Math.min(widest + STICKER_PADDING_X * 2, availableWidth);
    const stickerHeight = Math.min(
        lines.length * lineHeight + STICKER_PADDING_Y * 2,
        availableHeight
    );

    const centerX = x + width / 2;
    const stickerX = centerX - stickerWidth / 2;
    const stickerY = y + (height - stickerHeight) / 2;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(stickerX, stickerY, stickerWidth, stickerHeight);

    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    lines.forEach((line, index) => {
        ctx.fillText(line, centerX, stickerY + STICKER_PADDING_Y + lineHeight * (index + 0.5));
    });
}
