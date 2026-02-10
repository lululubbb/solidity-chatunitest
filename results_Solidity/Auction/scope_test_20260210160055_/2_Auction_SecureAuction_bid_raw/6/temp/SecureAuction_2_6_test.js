const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2, bidder3] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bid and set currentBid and currentFrontrunner", async () => {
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
    // First bidder makes a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder makes a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const refund = await auctionInstance.refunds(bidder1);

    // Check that the new bid was recorded correctly
    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that the previous frontrunner received a refund
    assert.equal(refund.toString(), firstBidAmount);
  });

  it("should fail if the bid is not higher than the current bid", async () => {
    // First bidder makes a bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Second bidder tries to bid the same amount (should fail)
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("Bid should have failed");
    } catch (error) {
      // Expected to fail due to require statement
      assert.include(error.message, "revert");
    }
  });

  it("should allow a higher bid after a refund has been processed", async () => {
    // First bidder makes a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder makes a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Third bidder makes an even higher bid
    const thirdBidAmount = web3.utils.toWei("3", "ether");
    await auctionInstance.bid({ from: bidder3, value: thirdBidAmount });

    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    // Check that the new bid was recorded correctly
    assert.equal(currentBid.toString(), thirdBidAmount);
    assert.equal(currentFrontrunner, bidder3);
  });
});