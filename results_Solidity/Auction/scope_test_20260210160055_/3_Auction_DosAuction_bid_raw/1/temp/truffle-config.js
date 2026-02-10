module.exports = {
  plugins: ['solidity-coverage'],
  solcoverjs: '.solcover.cjs',
  networks: {
    development: {
      host: '127.0.0.1',
      port: 8545,
      network_id: '5777',
      gas: 6721975,
      gasPrice: 20000000000
    },
    coverage: {
      host: '127.0.0.1',
      port: 8545,
      network_id: '5777'
    }
  },
  compilers: {
    solc: {
      version: '0.4.26',
      settings: { 
        optimizer: { enabled: true, runs: 200 },
        evmVersion: 'byzantium'
      }
    }
  }
};
