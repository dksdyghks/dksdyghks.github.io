// the published stylesheet with 글 크기's multiplier taken out again (make_rooms.py's text_size): the source, to the letter
export const plainCss = (css) => css.replace(/max\([\d.]+px, calc\(([\d.]+px) \* var\(--fs, 1\)\)\)|calc\(([\d.]+px) \* var\(--fs, 1\)\)/g, (m, a, b) => a || b);
