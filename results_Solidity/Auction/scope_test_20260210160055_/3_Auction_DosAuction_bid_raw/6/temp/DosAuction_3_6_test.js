const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auction = await DosAuction.new();
  });

  it("should allow first bid", async () => {
    // First bid should succeed
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("1", "ether"));
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow higher bid", async () => {
    // Place initial bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Place higher bid
    await auction.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail with lower bid", async () => {
    // Place initial bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to place lower bid - should fail
    try {
      await auction.bid({ from: bidder2, value: web3.utils.toWei("0.5", "ether") });
      assert.fail("Lower bid should have failed");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should fail with equal bid", async () => {
    // Place initial bid
    await auction.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to place equal bid - should fail
    try {
      await auction.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Equal bid should have failed");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});