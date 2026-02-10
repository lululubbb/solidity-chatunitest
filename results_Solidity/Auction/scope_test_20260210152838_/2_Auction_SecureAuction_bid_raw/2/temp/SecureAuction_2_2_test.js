const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid and set current bid and frontrunner", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    // Check that bid amount and frontrunner are set correctly
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow second bid with higher amount and refund previous bidder", async () => {
    const bid1Amount = web3.utils.toWei("1", "ether");
    const bid2Amount = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bid1Amount });
    
    // Second bid with higher amount
    await auctionInstance.bid({ from: bidder2, value: bid2Amount });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);
    
    // Check that new bid is set correctly
    assert.equal(currentBid.toString(), bid2Amount);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that previous bidder's refund is recorded
    assert.equal(refund.toString(), bid1Amount);
  });

  it("should fail if bid amount is not higher than current bid", async () => {
    const bid1Amount = web3.utils.toWei("1", "ether");
    const bid2Amount = web3.utils.toWei("0.5", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bid1Amount });
    
    // Second bid with lower amount should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: bid2Amount });
      assert.fail("Bid should have failed");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});