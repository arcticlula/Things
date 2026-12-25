// Draws a box in flat colors: its front, and slightly from above and the right

import { IDrawBox } from '../models/storage.model';
import { changeLightness } from './color.utils';

type Point = [number, number];

interface IShape {
    // Top left corner of the front, and its size
    x: number;
    y: number;
    width: number;
    height: number;
    // How far the back is up and to the right of the front
    depth: number;
}

export interface IBounds {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

const UNIT = 30;
const DEPTH_UNIT = 10;
const DEFAULT_COLORS = { plastic: '#A0D0FF', cardboard: '#755C43' };

// Room around the box for its lid and its outline
const MARGIN_X = 6;
const MARGIN_Y = 10;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const darken = (color: string, share: number) => changeLightness(color, lightness => lightness * (1 - share));
const lighten = (color: string, points: number) => changeLightness(color, lightness => lightness + points);

// A shade of the box itself. A box that is nearly black gets a lighter one, or it would
// be lost on the dark page
const outlineOf = (color: string) =>
    changeLightness(color, lightness => (lightness < 25 ? lightness + 30 : lightness * 0.45));

const frontOf = ({ x, y, width, height }: IShape): Point[] => [
    [x, y], [x + width, y], [x + width, y + height], [x, y + height]
];

const sideOf = ({ x, y, width, height, depth }: IShape): Point[] => [
    [x + width, y], [x + width + depth, y - depth], [x + width + depth, y + height - depth], [x + width, y + height]
];

const topOf = ({ x, y, width, depth }: IShape): Point[] => [
    [x, y], [x + depth, y - depth], [x + width + depth, y - depth], [x + width, y]
];

const trace = (ctx: CanvasRenderingContext2D, points: Point[]) => {
    ctx.beginPath();
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
};

// A face with the outline that is set on the context
const drawFace = (ctx: CanvasRenderingContext2D, points: Point[], color: string) => {
    trace(ctx, points);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
};

// What shows through the open top: the inside of the back and of the left wall, and of a
// box that is deeper than it is high also the bottom
const drawInside = (ctx: CanvasRenderingContext2D, shape: IShape, color: string) => {
    const { x, y, width, height, depth } = shape;
    const visible = Math.min(depth, height);
    const back = y - depth + visible;

    drawFace(ctx, topOf(shape), darken(color, 0.22));
    drawFace(ctx, [[x + depth, y - depth], [x + width + depth, y - depth], [x + width + depth, back], [x + depth, back]], darken(color, 0.3));
    drawFace(ctx, [[x, y], [x + depth, y - depth], [x + depth, back], [x + visible, y]], darken(color, 0.4));
};

// The edges at the back, which show faintly through plastic
const drawFarEdges = (ctx: CanvasRenderingContext2D, { x, y, width, height, depth }: IShape) => {
    // In a box deeper than its front is wide or high, they are out of sight
    if (depth >= Math.min(width, height)) return;

    const [farX, farY] = [x + depth, y + height - depth];
    ctx.save();
    ctx.globalAlpha = 0.35;
    trace(ctx, [[x, y + height], [farX, farY], [farX, y]]);
    ctx.moveTo(farX, farY);
    ctx.lineTo(x + width, farY);
    ctx.stroke();
    ctx.restore();
};

// Sits over the top edge of the box and sticks out a little on both sides
const lidOf = ({ x, y, width, height, depth }: IShape): IShape => {
    const overhang = clamp(width * 0.015, 1.5, 4);
    const lidHeight = clamp(height * 0.12, 5, 18);
    return { x: x - overhang, y: y - lidHeight * 0.3, width: width + overhang * 2, height: lidHeight, depth };
};

/**
 * Draw a box in the middle of a canvas and return where it ended up.
 *
 * @param fill - Draw it as large as it fits, instead of at its own size when that fits
 */
export function drawBox(ctx: CanvasRenderingContext2D, box: IDrawBox, canvasWidth: number, canvasHeight: number, fill = false): IBounds {
    const scale = Math.min(
        fill ? Infinity : 1,
        (canvasWidth - MARGIN_X * 2) / (box.x_units * UNIT + box.depth * DEPTH_UNIT),
        (canvasHeight - MARGIN_Y * 2) / (box.y_units * UNIT + box.depth * DEPTH_UNIT)
    );
    const width = box.x_units * UNIT * scale;
    const height = box.y_units * UNIT * scale;
    const depth = box.depth * DEPTH_UNIT * scale;

    const shape: IShape = {
        x: (canvasWidth - width - depth) / 2,
        y: (canvasHeight - height - depth) / 2 + depth,
        width,
        height,
        depth
    };
    const lid = box.lid ? lidOf(shape) : null;
    const isCardboard = box.material === 'cardboard';
    const color = box.color || DEFAULT_COLORS[isCardboard ? 'cardboard' : 'plastic'];

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = outlineOf(color);

    if (!lid) {
        // Without a lid a plastic box is open, but a cardboard one is folded shut
        if (isCardboard) drawFace(ctx, topOf(shape), lighten(color, 7));
        else drawInside(ctx, shape, color);
    }
    drawFace(ctx, sideOf(shape), darken(color, 0.15));
    drawFace(ctx, frontOf(shape), color);
    if (!isCardboard) drawFarEdges(ctx, shape);

    if (lid) {
        drawFace(ctx, topOf(lid), lighten(color, 7));
        drawFace(ctx, sideOf(lid), darken(color, 0.1));
        drawFace(ctx, frontOf(lid), lighten(color, 3));
    }
    ctx.restore();

    const outer = lid || shape;
    return {
        left: outer.x,
        top: outer.y - depth,
        right: outer.x + outer.width + depth,
        bottom: shape.y + height
    };
}
