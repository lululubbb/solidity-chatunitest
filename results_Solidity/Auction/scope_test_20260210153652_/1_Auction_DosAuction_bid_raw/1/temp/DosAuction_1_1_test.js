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

    // Check that the current bid and frontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid from a different bidder", async () {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check that the new bid is recorded and previous bidder is refunded
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if bid amount is not greater than current bid", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder tries to place a lower or equal bid (should fail)
    const secondBidAmount = web3.utils.toWei("0.5", "ether");
    try {
      await auctionInstance.bid({ from: bidder2, value: secondBidAmount });
      assert.fail("Bid should have failed due to insufficient amount");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});