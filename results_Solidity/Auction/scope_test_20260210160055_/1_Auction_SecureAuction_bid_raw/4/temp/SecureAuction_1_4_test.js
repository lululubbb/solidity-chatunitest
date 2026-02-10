const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow second bid with higher amount", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Second bid with higher amount
    await auctionInstance.bid({ from: bidder2, value: secondBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should refund previous bidder when outbid", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Check refund is initially 0
    const initialRefund = await auctionInstance.refunds(bidder1);
    assert.equal(initialRefund.toString(), "0");
    
    // Second bid with higher amount
    await auctionInstance.bid({ from: bidder2, value: secondBid });
    
    // Check that refund was added for previous bidder
    const refundAmount = await auctionInstance.refunds(bidder1);
    assert.equal(refundAmount.toString(), firstBid);
  });

  it("should fail when bid is not higher than current bid", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    // Try to bid same amount - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("Bid should have failed");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});