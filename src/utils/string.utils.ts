export const calculateT9 = (name: string) => {
    const name_l = name.toLowerCase();
    let name_number = '';
    for (let i = 0; i < name_l.length; i++) {
        switch (name_l.charAt(i)) {
            case '1':
                name_number += '1';
                break;
            case '2':
            case 'a':
            case 'b':
            case 'c':
                name_number += '2';
                break;
            case '3':
            case 'd':
            case 'e':
            case 'f':
                name_number += '3';
                break;
            case '4':
            case 'g':
            case 'h':
            case 'i':
                name_number += '4';
                break;
            case '5':
            case 'j':
            case 'k':
            case 'l':
                name_number += '5';
                break;
            case '6':
            case 'm':
            case 'n':
            case 'o':
                name_number += '6';
                break;
            case '7':
            case 'p':
            case 'q':
            case 'r':
            case 's':
                name_number += '7';
                break;
            case '8':
            case 't':
            case 'u':
            case 'v':
                name_number += '8';
                break;
            case '9':
            case 'w':
            case 'x':
            case 'y':
            case 'z':
                name_number += '9';
                break;
            default:
                name_number += '0';
                break;
        }
    }
    return name_number;
}

// Every comparison in search goes through this: lowercase and accent-stripped, so
// "caixa" matches "Caixa" and "cáixa" alike
export const normalizeText = (value: string | null | undefined) =>
    (value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// A search is split into words so they can be matched independently and in any
// order: "screws box" finds "Box of screws" just as "box screws" does
export const tokenizeSearch = (value: string | null | undefined) =>
    normalizeText(value).split(/\s+/).filter(Boolean);

// How well the name itself answers the search, so whatever the user was most
// likely thinking of comes first. Everything here already matched somewhere.
export const scoreName = (name: string, tokens: string[]) => {
    const typed = tokens.join(' ');

    if (name === typed) return 5;
    if (name.startsWith(typed)) return 4;
    // Each word starts a word in the name: "gr sc" finds "Green Screws"
    if (tokens.every(token => new RegExp(`(^|\\W)${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(name))) return 3;
    if (tokens.every(token => name.includes(token))) return 2;
    if (tokens.some(token => name.includes(token))) return 1;

    return 0; // Matched only on some other field, such as the description
};
