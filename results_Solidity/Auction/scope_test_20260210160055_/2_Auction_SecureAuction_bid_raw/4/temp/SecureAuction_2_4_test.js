const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2, bidder3] = accounts;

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
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Second bid should refund previous bidder and update state
    await auctionInstance.bid({ from: bidder2, value: secondBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
    assert.equal(refund.toString(), firstBid);
  });

  it("should reject bid with lower amount", async () => {
    const firstBid = web3.utils.toWei("2", "ether");
    const lowerBid = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Second bid with lower amount should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBid });
      assert.fail("Should have rejected lower bid");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should allow multiple bids and maintain refund state", async () => {
    const bid1 = web3.utils.toWei("1", "ether");
    const bid2 = web3.utils.toWei("2", "ether");
    const bid3 = web3.utils.toWei("3", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bid1 });
    
    // Second bid
    await auctionInstance.bid({ from: bidder2, value: bid2 });
    
    // Third bid
    await auctionInstance.bid({ from: bidder3, value: bid3 });
    
    // Check refund for second bidder (should have been refunded)
    const refund1 = await auctionInstance.refunds(bidder1);
    const refund2 = await auctionInstance.refunds(bidder2);
    
    assert.equal(refund1.toString(), bid1);
    assert.equal(refund2.toString(), bid2);
  });
});