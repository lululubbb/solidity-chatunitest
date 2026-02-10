const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auction = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    // Test that the first bid succeeds when currentBid is 0
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Check that currentFrontrunner is set correctly
    const frontrunner = await auction.currentFrontrunner();
    assert.equal(frontrunner, bidder1);
    
    // Check that currentBid is set correctly
    const bidAmount = await auction.currentBid();
    assert.equal(bidAmount.toString(), web3.utils.toWei("1", "ether"));
  });

  it("should allow higher bid and refund previous bidder", async () => {
    // First bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with higher amount
    await auction.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    // Check that currentFrontrunner is updated
    const frontrunner = await auction.currentFrontrunner();
    assert.equal(frontrunner, bidder2);
    
    // Check that previous bidder's refund is recorded
    const refund = await auction.refunds(bidder1);
    assert.equal(refund.toString(), web3.utils.toWei("1", "ether"));
  });

  it("should reject bid with lower amount", async () => {
    // First bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei("2", "ether") });
    
    // Try to bid lower amount - should fail
    try {
      await auction.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Bid with lower amount should have been rejected");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});