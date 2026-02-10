const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [account1, account2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of DosAuction before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow the first bid with sufficient value", async () => {
    // First bid should succeed with value greater than 0
    const bidValue = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: account1, value: bidValue });

    // Check that currentBid and currentFrontrunner are updated correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), bidValue);
    assert.equal(currentFrontrunner, account1);
  });

  it("should allow a higher bid from a different account", async () => {
    // First bid
    await auctionInstance.bid({ from: account1, value: web3.utils.toWei("1", "ether") });

    // Second bid with higher value from different account
    const higherBidValue = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: account2, value: higherBidValue });

    // Check that the bid was accepted and values updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), higherBidValue);
    assert.equal(currentFrontrunner, account2);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bid
    await auctionInstance.bid({ from: account1, value: web3.utils.toWei("1", "ether") });

    // Try to bid with same or lower value - should fail
    try {
      await auctionInstance.bid({ from: account2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Bid should have failed due to insufficient value");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});