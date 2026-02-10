const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of DosAuction before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow the first bid with a valid amount", async () => {
    // The first bid should succeed since there's no current bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Verify that the bidder1 is now the frontrunner and has the bid amount
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const currentBid = await auctionInstance.currentBid();

    assert.equal(currentFrontrunner, bidder1, "bidder1 should be the current frontrunner");
    assert.equal(currentBid.toString(), bidAmount, "currentBid should match the bid amount");
  });

  it("should allow a higher bid from a different bidder", async () => {
    // First bidder makes a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder makes a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Verify that bidder2 is now the frontrunner and has the higher bid amount
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    const currentBid = await auctionInstance.currentBid();

    assert.equal(currentFrontrunner, bidder2, "bidder2 should be the current frontrunner");
    assert.equal(currentBid.toString(), secondBidAmount, "currentBid should match the second bid amount");
  });

  it("should fail if the bid is not higher than the current bid", async () => {
    // First bidder makes a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder tries to bid the same amount (should fail)
    try {
      await auctionInstance.bid({ from: bidder2, value: firstBidAmount });
      assert.fail("Bid should have failed because it's not higher than current bid");
    } catch (error) {
      // Expected to fail due to require statement
      assert.ok(error.message.includes("revert"), "Should have reverted due to insufficient bid");
    }
  });
});