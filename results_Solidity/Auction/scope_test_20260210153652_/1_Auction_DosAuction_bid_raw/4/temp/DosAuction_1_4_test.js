const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of DosAuction before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow the first bid with sufficient value", async () => {
    // First bidder places a bid of 100 wei
    await auctionInstance.bid({ from: bidder1, value: 100 });

    // Check that the current bid is set to 100
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toNumber(), 100);

    // Check that the frontrunner is set to bidder1
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, bidder1);
  });

  it("should allow a higher bid from a different bidder", async () => {
    // First bidder places a bid of 100 wei
    await auctionInstance.bid({ from: bidder1, value: 100 });

    // Second bidder places a higher bid of 200 wei
    await auctionInstance.bid({ from: bidder2, value: 200 });

    // Check that the current bid is updated to 200
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toNumber(), 200);

    // Check that the frontrunner is updated to bidder2
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, bidder2);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bidder places a bid of 100 wei
    await auctionInstance.bid({ from: bidder1, value: 100 });

    // Second bidder tries to place a bid of 50 wei (less than current bid)
    try {
      await auctionInstance.bid({ from: bidder2, value: 50 });
      assert.fail("Expected revert not received");
    } catch (error) {
      // Expect the transaction to fail due to require statement
      assert.include(error.message, "revert");
    }
  });
});