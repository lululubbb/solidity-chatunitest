const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let dosAuction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    dosAuction = await DosAuction.new();
  });

  it("should allow the first bid with a valid amount", async () => {
    // First bid should succeed
    const initialBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: initialBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid from a different account", async () => {
    // First bid
    await dosAuction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with higher amount
    const higherBid = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: higherBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), higherBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if bid amount is not greater than current bid", async () => {
    // First bid
    await dosAuction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to bid with same amount - should fail
    try {
      await dosAuction.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Bid should have failed");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should refund previous frontrunner when a new bid is placed", async () => {
    // First bid
    await dosAuction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Get initial balance of bidder1
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Second bid with higher amount
    const higherBid = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: higherBid });
    
    // Get final balance of bidder1 (should be higher due to refund)
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // Check that bidder1 received the refund (1 ether)
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    assert.isTrue(balanceDiff.gt(web3.utils.toBN(web3.utils.toWei("0.99", "ether"))));
  });
});