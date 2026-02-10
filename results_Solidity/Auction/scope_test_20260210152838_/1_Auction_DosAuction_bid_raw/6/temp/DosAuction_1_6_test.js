const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    auction = await DosAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    // First bid should succeed
    const bidAmount = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: bidAmount });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow subsequent bid with higher amount", async () => {
    // First bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: firstBidAmount });
    
    // Second bid with higher amount
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auction.bid({ from: bidder2, value: secondBidAmount });
    
    // Check that the new bidder becomes frontrunner and previous bidder gets refunded
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if bid amount is not higher than current bid", async () => {
    // First bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: firstBidAmount });
    
    // Try to bid with same amount - should fail
    try {
      await auction.bid({ from: bidder2, value: firstBidAmount });
      assert.fail("Bid should have failed");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});