import { writeFile } from 'node:fs/promises';

// Compute a channel-exact diff, retaining both crops and the changed pixels
// even when a layout regression changes the size of the status bar.
export async function compareFooter(page, before, after, testInfo) {
  if (before.equals(after)) return { count: 0 };
  const result = await page.evaluate(
    async (sources) => {
      const images = await Promise.all(
        sources.map(async (src) => {
          const image = new Image();
          image.src = 'data:image/png;base64,' + src;
          await image.decode();
          return image;
        })
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(...images.map((image) => image.width));
      canvas.height = Math.max(...images.map((image) => image.height));
      const ctx = canvas.getContext('2d');
      const pixels = images.map((image) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      });
      const diff = ctx.createImageData(canvas.width, canvas.height);
      let count = 0;
      // Row-major (x,y,absolute RGBA channel differences) from the repeated
      // 880x48 macOS crop. Match all channels, coordinates and dimensions.
      const observed = [
        [640, 13, 0, 1, 0, 0],
        [639, 14, 1, 1, 0, 0],
        [640, 14, 0, 1, 0, 0]
      ];
      let knownMinimumRounding = images.every(
        (image) => image.width === 880 && image.height === 48
      );
      for (let i = 0; i < diff.data.length; i += 4) {
        if (pixels[0].subarray(i, i + 4).some((v, c) => v !== pixels[1][i + c])) {
          diff.data.set([255, 0, 255, 255], i);
          const signature = [
            (i / 4) % canvas.width,
            Math.floor(i / 4 / canvas.width),
            ...[0, 1, 2, 3].map((c) => Math.abs(pixels[0][i + c] - pixels[1][i + c]))
          ];
          knownMinimumRounding &&= signature.every((v, c) => v === observed[count]?.[c]);
          count++;
        }
      }
      ctx.putImageData(diff, 0, 0);
      return {
        count,
        knownMinimumRounding: knownMinimumRounding && count === observed.length,
        png: canvas.toDataURL().split(',')[1]
      };
    },
    [before, after].map((buffer) => buffer.toString('base64'))
  );
  if (!result.count) return { count: 0 };
  for (const [name, body] of [
    ['before', before],
    ['after', after],
    ['diff', Buffer.from(result.png, 'base64')]
  ]) {
    const path = testInfo.outputPath('footer-' + name + '.png');
    await writeFile(path, body);
    await testInfo.attach('footer-' + name, { path, contentType: 'image/png' });
  }
  return { count: result.count, knownMinimumRounding: result.knownMinimumRounding };
}
