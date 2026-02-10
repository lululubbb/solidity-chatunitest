module.exports = {
  plugins: ['solidity-coverage'],
  solcoverjs: '.solcover.cjs',
  networks: {
    development: {
      host: '127.0.0.1',
      port: 8545,
      network_id: '*',
    },
    coverage: {
      host: '127.0.0.1',
      port: 8545,
      network_id: '*',
      gas: 0x1fffffffffffff
    },
  },
  compilers: {
    solc: {
      version: '0.8.17',
      settings: { optimizer: { enabled: true, runs: 200 } }
    }
  }
};
