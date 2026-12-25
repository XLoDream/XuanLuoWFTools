const path = require('path');

// WFCD 目录数据已随应用打包进 app.asar，运行时不再联网更新或写入
function builtinJsonDir() {
  return path.join(path.dirname(require.resolve('@wfcd/items')), 'data', 'json');
}

function catalogStatus() {
  return {
    active: 'builtin',
    targetDir: builtinJsonDir(),
    sha: '',
    checkedAt: 0,
    updatedAt: 0,
    files: 0,
    checking: false,
    checkedThisRun: false,
    disabled: true,
  };
}

async function checkCatalogUpdate() {
  return { ok: false, disabled: true, updated: false, status: catalogStatus() };
}

function onUpdated() {
  return () => {};
}

module.exports = {
  getCatalogDir: builtinJsonDir,
  builtinJsonDir,
  catalogStatus,
  checkCatalogUpdate,
  onUpdated,
};
