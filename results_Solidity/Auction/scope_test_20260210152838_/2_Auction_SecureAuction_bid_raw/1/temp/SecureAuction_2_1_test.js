const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [admin, bidder1, bidder2, bidder3] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bidder to place a bid", async () => {
    // The first bid should succeed since there's no current bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check that the new frontrunner is bidder2 and the bid amount is updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);

    // Check that the previous frontrunner (bidder1) has a refund
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), firstBidAmount);
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // First bidder places a bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Second bidder tries to place a lower or equal bid (should fail)
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("Expected revert not received");
    } catch (error) {
      assert(error.reason === "revert" || error.message.includes("revert"));
    }
  });
});