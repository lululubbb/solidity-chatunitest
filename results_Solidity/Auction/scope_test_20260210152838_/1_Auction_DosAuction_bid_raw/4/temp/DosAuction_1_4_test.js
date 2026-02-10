const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of DosAuction before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow the first bid with sufficient value", async () => {
    // First bid should succeed since currentBid is 0 by default
    const bidValue = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidValue });
    
    // Check that the currentBid and currentFrontrunner are updated correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidValue);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid and refund the previous bidder", async () => {
    // First bid
    const firstBidValue = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidValue });
    
    // Second bid with higher value
    const secondBidValue = web3.utils.toWei("2", "ether");
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // This should refund the previous bidder (bidder1) and update the state
    await auctionInstance.bid({ from: bidder2, value: secondBidValue });
    
    // Check that currentFrontrunner is updated to bidder2
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that currentBid is updated to the new bid value
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toString(), secondBidValue);
    
    // Check that bidder1's balance increased by the first bid value (refund)
    const finalBalance = await web3.eth.getBalance(bidder1);
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    assert.isTrue(balanceDiff.gte(web3.utils.toBN(firstBidValue)));
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bid
    const bidValue = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidValue });
    
    // Try to bid with a lower or equal value - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: bidValue });
      assert.fail("Bid should have failed due to insufficient value");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});