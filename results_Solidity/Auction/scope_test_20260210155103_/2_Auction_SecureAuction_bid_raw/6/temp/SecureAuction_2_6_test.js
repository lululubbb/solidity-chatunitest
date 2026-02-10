const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bidder to place a bid", async () => {
    // The first bid should succeed since there's no current bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Check that the current bid and frontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("1", "ether"));
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bidder places a higher bid
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    // Check that the new frontrunner is set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should refund the previous frontrunner when a new bid is placed", async () => {
    // First bidder places a bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Check that refund is initially zero
    const initialRefund = await auctionInstance.refunds(bidder1);
    assert.equal(initialRefund.toString(), "0");
    
    // Second bidder places a higher bid
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    // Check that the previous frontrunner (bidder1) now has a refund
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), web3.utils.toWei("1", "ether"));
  });

  it("should fail if the bid is not higher than the current bid", async () => {
    // First bidder places a bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to place a lower or equal bid
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("0.5", "ether") });
      assert.fail("Should have thrown an error");
    } catch (error) {
      // Expect the require statement to fail
      assert.include(error.message, "revert");
    }
  });
});