const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2, bidder3] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bidder to place a bid", async () => {
    // The first bid should succeed since currentBid is 0 by default
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that currentFrontrunner is set to bidder1
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, bidder1, "Bidder1 should be the current frontrunner");

    // Check that currentBid is set to the bid amount
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toString(), bidAmount, "Current bid should match the bid amount");
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Second bidder places a higher bid
    const secondBid = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBid });

    // Check that bidder2 is now the frontrunner
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, bidder2, "Bidder2 should be the new frontrunner");

    // Check that bidder1's bid is stored for refund
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), firstBid, "Bidder1 should have a refund equal to their previous bid");
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // First bidder places a bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Second bidder tries to place a lower or equal bid
    try {
      await auctionInstance.bid({ from: bidder2, value: bidAmount });
      assert.fail("The bid should have been rejected");
    } catch (error) {
      // Expected to fail due to require statement
      assert.ok(error.message.includes("revert"), "Should revert when bid is not higher");
    }
  });
});