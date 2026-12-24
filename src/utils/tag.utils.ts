import { IDBTag } from '../models/tag.model';

export const getTagColorHelper = (tag: Pick<IDBTag, 'color' | 'group'>) => {
    let color = tag.color || tag.group?.color || '#70C0E8';

    const textColor = color;
    color += '1C'; // Add alpha for background
    return { color: color, textColor: textColor };
};
