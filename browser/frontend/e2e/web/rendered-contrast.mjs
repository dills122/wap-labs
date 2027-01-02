import { contrastRatio } from '../../scripts/soundings/contrast.mjs';

// Takes a picture of an area and returns a reader of its pixels, counted from its top left corner.
async function readPixels(page, clip) {
  const png = await page.screenshot({ clip });
  const pixels = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, image.width, image.height).data];
  }, png.toString('base64'));
  return (x, y) => pixels.slice((y * clip.width + x) * 4, (y * clip.width + x) * 4 + 3);
}

// The contrast of a horizontal slider's thumb, and of its track on each side of the thumb, with the ground
// they are drawn on. The browser draws both, so only a picture shows them. The slider has to stand at its
// middle. A track that is only outlined counts by its outline, and the weakest part of each side counts.
export async function measureSlider(page, slider) {
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  const clip = {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height)
  };
  const at = await readPixels(page, clip);
  const rows = Array.from({ length: clip.height }, (_, y) => y);
  // The track is thinner than the thumb, so the slider's own corner shows the ground.
  const ground = at(0, 0);
  const column = (x, used = rows) => Math.max(...used.map((y) => contrastRatio(at(x, y), ground)));
  const side = (from, to) => {
    const ratios = [];
    for (let x = Math.round(clip.width * from); x < clip.width * to; x++) ratios.push(column(x));
    return Math.min(...ratios);
  };
  // Above the track there is only the thumb.
  const aboveTrack = rows.slice(Math.floor(clip.height / 2) - 6, Math.floor(clip.height / 2) - 4);
  return {
    thumb: column(Math.floor(clip.width / 2), aboveTrack),
    before: side(0.1, 0.4),
    after: side(0.6, 0.9)
  };
}

// Takes a picture of a control and reports, from its pixels, the contrast of its label and of each of
// its four edges.
export async function measureRendered(page, control) {
  await control.scrollIntoViewIfNeeded();
  // `frame` is the control, and `label` is its text: one box for each piece. A field's text is not in
  // the DOM, so its label is everything inside its padding. Nor is a mark that CSS draws: its label is
  // the whole control.
  const { frame, label, ground, corner } = await control.evaluate((el) => {
    const box = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
    const frame = box(el.getBoundingClientRect());
    const style = getComputedStyle(el);
    const boxes = [];
    if (el.matches('input, select')) {
      boxes.push({
        left: frame.left + parseFloat(style.paddingLeft),
        top: frame.top + 4,
        right: frame.right - 24,
        bottom: frame.bottom - 4
      });
    } else {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!walker.currentNode.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        boxes.push(...[...range.getClientRects()].map(box));
      }
      if (!boxes.length) boxes.push(frame);
    }
    const toolbar = getComputedStyle(document.querySelector('.browser-chrome'));
    const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
    return {
      frame,
      label: boxes,
      ground: toolbar.backgroundColor.match(/\d+/g).map(Number),
      corner: Math.max(...corners.map((name) => parseFloat(style[`border${name}Radius`])))
    };
  });

  const origin = { x: Math.floor(frame.left) - 2, y: Math.floor(frame.top) - 2 };
  const clip = {
    ...origin,
    width: Math.ceil(frame.right) + 2 - origin.x,
    height: Math.ceil(frame.bottom) + 2 - origin.y
  };
  const read = await readPixels(page, clip);
  const at = (x, y) => read(x - origin.x, y - origin.y);
  const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

  // The commonest colour behind the text is what the letters are read against. Taking it from the text
  // alone includes the plate that Chromium paints there, and leaves out the button around it.
  const text = label.flatMap(({ left, top, right, bottom }) =>
    range(Math.ceil(top), Math.floor(bottom)).flatMap((y) =>
      range(Math.ceil(left), Math.floor(right)).map((x) => at(x, y))
    )
  );
  const counts = new Map();
  for (const pixel of text) counts.set(pixel.join(), (counts.get(pixel.join()) ?? 0) + 1);
  const [plate] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [''];
  const behind = plate.split(',').map(Number);
  const labelContrast = Math.max(...text.map((pixel) => contrastRatio(pixel, behind)));

  // An edge is a line of pixels along one side, between its corners, and may sit one pixel in or out.
  // The group around a control can round it further, so the contrast that counts is the one that nine
  // tenths of the line reaches.
  const left = Math.round(frame.left);
  const right = Math.round(frame.right) - 1;
  const top = Math.round(frame.top);
  const bottom = Math.round(frame.bottom) - 1;
  const strength = (line) =>
    line.map((pixel) => contrastRatio(pixel, ground)).sort((a, b) => a - b)[
      Math.floor(line.length / 10)
    ];
  const strongest = (line) => Math.max(...[-1, 0, 1].map((shift) => strength(line(shift))));
  // A pill has no straight sides, so its ends are measured at their middle.
  const between = (from, to) => {
    const inset = Math.max(4, Math.min(Math.ceil(corner), Math.floor((to - from) / 2) - 2));
    return range(from + inset, to - inset + 1);
  };
  const columns = between(left, right);
  const rows = between(top, bottom);
  return {
    label: labelContrast,
    edges: {
      top: strongest((shift) => columns.map((x) => at(x, top + shift))),
      bottom: strongest((shift) => columns.map((x) => at(x, bottom + shift))),
      left: strongest((shift) => rows.map((y) => at(left + shift, y))),
      right: strongest((shift) => rows.map((y) => at(right + shift, y)))
    }
  };
}
