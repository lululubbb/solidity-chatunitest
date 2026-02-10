const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2, bidder3] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bid and set currentBid and currentFrontrunner", async () => {
    // First bid should succeed and set the initial bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should refund previous frontrunner when a higher bid is made", async () => {
    // First bidder makes an initial bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder makes a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check that the first bidder's refund is correctly recorded
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), firstBidAmount);
  });

  it("should reject bids that are not higher than current bid", async () => {
    // First bidder makes an initial bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Second bidder tries to make a lower bid (should fail)
    const lowerBidAmount = web3.utils.toWei("0.5", "ether");
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBidAmount });
      assert.fail("Lower bid should have been rejected");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });

  it("should allow a new bid after previous bid is refunded", async () => {
    // First bidder makes an initial bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder makes a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Third bidder makes an even higher bid
    const thirdBidAmount = web3.utils.toWei("3", "ether");
    await auctionInstance.bid({ from: bidder3, value: thirdBidAmount });

    // Check that the current frontrunner is now bidder3
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(currentFrontrunner, bidder3);
  });
});