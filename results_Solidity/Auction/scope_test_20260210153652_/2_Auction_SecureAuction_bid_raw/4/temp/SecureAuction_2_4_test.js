const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bid and set currentBid and currentFrontrunner", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid and refund the previous frontrunner", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    const higherBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid should refund previous bidder
    await auctionInstance.bid({ from: bidder2, value: higherBid });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);
    
    assert.equal(currentBid.toString(), higherBid);
    assert.equal(currentFrontrunner, bidder2);
    assert.equal(refund.toString(), initialBid);
  });

  it("should fail if bid is not higher than current bid", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    // Try to bid lower amount - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("Bid should have failed");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});