const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    // Test that the first bid is accepted when currentBid is 0
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("1", "ether"));
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow higher bid and refund previous bidder", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with higher amount
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
    assert.equal(refund.toString(), web3.utils.toWei("1", "ether"));
  });

  it("should reject bid with lower amount", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("2", "ether") });
    
    // Try to bid lower amount
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Bid with lower amount should have been rejected");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});