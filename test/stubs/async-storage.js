const data = {};
module.exports = {
  getItem: async (k) => (k in data ? data[k] : null),
  setItem: async (k, v) => { data[k] = v; },
  removeItem: async (k) => { delete data[k]; },
  getAllKeys: async () => Object.keys(data),
  multiGet: async (ks) => ks.map((k) => [k, k in data ? data[k] : null]),
  multiSet: async (ps) => { ps.forEach(([k, v]) => { data[k] = v; }); },
  multiRemove: async (ks) => { ks.forEach((k) => { delete data[k]; }); },
  clear: async () => { Object.keys(data).forEach((k) => delete data[k]); },
};
