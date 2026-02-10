const ganache = require("ganache-cli");

module.exports = {
  provider: ganache.provider({
    mnemonic: "test test test test test test test test test test test junk",
    network_id: 5777,
    gasLimit: 0x1fffffffffffff
  }),
  mocha: {
    timeout: 0
  }
};
