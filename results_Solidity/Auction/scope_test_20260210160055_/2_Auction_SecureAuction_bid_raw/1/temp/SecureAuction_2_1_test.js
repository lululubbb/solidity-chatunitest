const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await SecureAuction.new();
  });

  it("should allow first bid and set currentBid and currentFrontrunner", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid should succeed and set the bidder as frontrunner
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow second bid with higher amount and refund previous bidder", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: firstBid });
    
    // Second bid should refund previous bidder (bidder1) and update frontrunner
    await auctionInstance.bid({ from: bidder2, value: secondBid });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
    assert.equal(refund.toString(), firstBid);
  });

  it("should fail if bid amount is not greater than current bid", async () => {
    const bidAmount = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: bidAmount });
    
    // Second bid with same amount should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("Should have thrown an error");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});