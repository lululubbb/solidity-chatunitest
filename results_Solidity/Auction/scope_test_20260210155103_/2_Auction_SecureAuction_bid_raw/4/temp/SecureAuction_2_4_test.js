const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("1", "ether"));
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow second bid with higher amount", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with higher amount
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    // Check that refund is recorded for first bidder
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), web3.utils.toWei("1", "ether"));
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail with lower bid amount", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to bid lower amount - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("0.5", "ether") });
      assert.fail("Bid should have failed due to lower amount");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});