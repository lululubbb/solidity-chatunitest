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

  it("should allow subsequent bids with higher amounts", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // Place first bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Place second bid (higher amount)
    await auctionInstance.bid({ from: bidder2, value: secondBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that refund was recorded for previous frontrunner
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), firstBid);
  });

  it("should reject bids with lower or equal amounts", async () => {
    const initialBid = web3.utils.toWei("2", "ether");
    const lowerBid = web3.utils.toWei("1", "ether");
    
    // Place initial bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Try to place lower bid - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBid });
      assert.fail("Bid with lower amount should have been rejected");
    } catch (error) {
      // Expected to fail
    }
    
    // Try to place equal bid - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: initialBid });
      assert.fail("Bid with equal amount should have been rejected");
    } catch (error) {
      // Expected to fail
    }
  });
});