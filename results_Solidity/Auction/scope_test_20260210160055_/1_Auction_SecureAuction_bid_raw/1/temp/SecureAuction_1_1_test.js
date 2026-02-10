const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bid and set the current bid and frontrunner", async () => {
    // First bid should succeed and set the current bid and frontrunner
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    // Check that the bid was recorded correctly
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid and refund the previous frontrunner", async () => {
    // First bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bid with higher amount
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);

    // Check that the new bid was recorded and previous bidder is refunded
    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
    assert.equal(refund.toString(), firstBidAmount);
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // First bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Try to bid lower amount
    const lowerBidAmount = web3.utils.toWei("0.5", "ether");
    
    // Should revert due to require statement
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBidAmount });
      assert.fail("Bid should have been rejected");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});