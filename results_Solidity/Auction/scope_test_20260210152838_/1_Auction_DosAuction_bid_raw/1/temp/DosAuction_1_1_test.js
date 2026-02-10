const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let dosAuction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    dosAuction = await DosAuction.new();
  });

  it("should allow the first bid with sufficient value", async () => {
    // First bid should succeed with value > 0
    const initialBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: initialBid });

    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid from a different account", async () => {
    // First bid
    await dosAuction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with higher value
    const higherBid = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: higherBid });

    // Check that the new bid is accepted and previous bidder gets refunded
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), higherBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bid
    await dosAuction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to bid with lower value - should fail
    try {
      await dosAuction.bid({ from: bidder2, value: web3.utils.toWei("0.5", "ether") });
      assert.fail("Bid should have failed");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});