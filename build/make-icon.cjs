// Draws build/icon.ico from the logo. Run: node_modules\electron\dist\electron.exe build\make-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const D = 'M96 364V232C96 180 128 150 168 150C210 150 238 182 238 232V364M238 232C238 182 268 150 310 150C352 150 380 182 380 232V304C380 346 402 366 436 356';

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<meta charset=utf-8>');
  const images = await win.webContents.executeJavaScript(`(async () => Promise.all(${JSON.stringify(SIZES)}.map(async (s) => {
    const small = s <= 32; // thicker and larger, so the letter stays readable in the taskbar
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 512 512"><rect width="512" height="512" rx="' + (small ? 88 : 112) + '" fill="#1f6662"/><path fill="none" stroke="#fff" stroke-width="' + (small ? 66 : 56) + '" stroke-linecap="round" stroke-linejoin="round" transform="' + (small ? 'translate(256 256) scale(1.1) translate(-266 -257)' : '') + '" d="${D}"/></svg>';
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, s, s);
    return { png: c.toDataURL().split(',')[1], rgba: Array.from(g.getImageData(0, 0, s, s).data) };
  })))()`);
  const files = images.map(({ png, rgba }, i) => {
    const s = SIZES[i];
    if (s === 256) return Buffer.from(png, 'base64');
    const mask = Math.ceil(s / 32) * 4 * s; // all zero: the alpha channel is used
    const b = Buffer.alloc(40 + s * s * 4 + mask);
    b.writeUInt32LE(40, 0); b.writeInt32LE(s, 4); b.writeInt32LE(s * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(s * s * 4, 20);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const from = (y * s + x) * 4;
      const to = 40 + ((s - 1 - y) * s + x) * 4;
      b[to] = rgba[from + 2]; b[to + 1] = rgba[from + 1]; b[to + 2] = rgba[from]; b[to + 3] = rgba[from + 3];
    }
    return b;
  });
  const head = Buffer.alloc(6 + 16 * files.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(files.length, 4);
  let offset = head.length;
  files.forEach((f, i) => {
    const p = 6 + 16 * i;
    head[p] = head[p + 1] = SIZES[i] % 256;
    head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6); head.writeUInt32LE(f.length, p + 8); head.writeUInt32LE(offset, p + 12);
    offset += f.length;
  });
  fs.writeFileSync(path.join(__dirname, 'icon.ico'), Buffer.concat([head, ...files]));
  app.quit();
});
