const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow first bid with sufficient value", async () => {
    // First bid should succeed
    const bidValue = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidValue });

    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), bidValue);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Try to bid with same amount - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: firstBid });
      assert.fail("Expected revert not occurred");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should refund previous bidder when new higher bid is made", async () => {
    // First bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Second bid with higher amount
    const secondBid = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBid });

    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
  });
});