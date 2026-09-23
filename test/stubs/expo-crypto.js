const nodeCrypto = require('crypto');
module.exports = {
  getRandomValues: (arr) => nodeCrypto.webcrypto.getRandomValues(arr),
  randomUUID: () => nodeCrypto.randomUUID(),
  digestStringAsync: async (_alg, data) =>
    nodeCrypto.createHash('sha256').update(data).digest('hex'),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
};
