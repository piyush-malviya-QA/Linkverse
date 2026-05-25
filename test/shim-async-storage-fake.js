
const storageData = {};
module.exports = {
  getItem: async (key) => storageData[key] ?? null,
  setItem: async (key, value) => { storageData[key] = value; },
  removeItem: async (key) => { delete storageData[key]; },
  getAllKeys: async () => Object.keys(storageData),
  multiGet: async (keys) => keys.map(k => [k, storageData[k] ?? null]),
  multiSet: async (pairs) => pairs.forEach(([k, v]) => { storageData[k] = v; }),
  clear: async () => { Object.keys(storageData).forEach(k => delete storageData[k]); },
};
