const fs = require("fs");

const resolveUploadDir = (candidateDirs, label = "upload") => {
  for (const dir of candidateDirs.filter(Boolean)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch (err) {
      console.warn(`Unable to use ${label} dir: ${dir}`, err.message);
    }
  }
  throw new Error(`No valid ${label} directory is available`);
};

module.exports = resolveUploadDir;
