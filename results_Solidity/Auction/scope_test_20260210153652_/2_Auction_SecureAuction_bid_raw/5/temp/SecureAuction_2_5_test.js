const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow higher bid and refund previous bidder", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    const higherBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid should refund previous bidder and accept new bid
    await auctionInstance.bid({ from: bidder2, value: higherBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), higherBid);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that refund was recorded for previous bidder
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), initialBid);
  });

  it("should reject bid with lower amount", async () => {
    const initialBid = web3.utils.toWei("2", "ether");
    const lowerBid = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid with lower amount should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBid });
      assert.fail("Bid with lower amount should have been rejected");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});