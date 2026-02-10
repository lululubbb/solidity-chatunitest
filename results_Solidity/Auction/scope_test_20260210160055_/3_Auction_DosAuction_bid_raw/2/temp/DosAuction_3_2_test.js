const DosAuction = artifacts.require('DosAuction');

contract('DosAuction', (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auction = await DosAuction.new();
  });

  it('should allow first bid with sufficient value', async () => {
    // First bid should succeed with any value > 0
    await auction.bid({ from: bidder1, value: web3.utils.toWei('0.1', 'ether') });
    
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei('0.1', 'ether'));
    assert.equal(currentFrontrunner, bidder1);
  });

  it('should fail if bid value is not greater than current bid', async () => {
    // First bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei('0.1', 'ether') });
    
    // Second bid with insufficient value should fail
    try {
      await auction.bid({ from: bidder2, value: web3.utils.toWei('0.05', 'ether') });
      assert.fail('Transaction should have failed');
    } catch (error) {
      assert.include(error.message, 'revert');
    }
  });

  it('should refund previous frontrunner on successful bid', async () => {
    // First bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei('0.1', 'ether') });
    
    // Second bid should trigger refund to bidder1
    const initialBalance = await web3.eth.getBalance(bidder1);
    await auction.bid({ from: bidder2, value: web3.utils.toWei('0.2', 'ether') });
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // bidder1 should have received refund of 0.1 ether
    const expectedBalance = web3.utils.toBN(initialBalance).add(web3.utils.toBN(web3.utils.toWei('0.1', 'ether')));
    assert.equal(finalBalance.toString(), expectedBalance.toString());
  });

  it('should fail to refund if previous frontrunner cannot receive funds', async () => {
    // First bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei('0.1', 'ether') });
    
    // bidder2 tries to bid with a value that will cause refund to fail
    // This test assumes bidder1's fallback function reverts
    try {
      await auction.bid({ from: bidder2, value: web3.utils.toWei('0.2', 'ether') });
      assert.fail('Transaction should have failed due to refund failure');
    } catch (error) {
      assert.include(error.message, 'revert');
    }
  });
});