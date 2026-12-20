// Drop the WebGPU shader compiler (26MB): this app does not use WebGPU.
const fs = require('fs');
const path = require('path');

exports.default = async ({ appOutDir }) => {
  for (const name of ['dxcompiler.dll', 'dxil.dll']) fs.rmSync(path.join(appOutDir, name), { force: true });
};
