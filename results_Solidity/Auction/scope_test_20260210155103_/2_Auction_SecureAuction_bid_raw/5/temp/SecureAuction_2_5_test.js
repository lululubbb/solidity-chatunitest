const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2, bidder3] = accounts;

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
    
    // Check that the new frontrunner is bidder2 and the bid amount is updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should refund the previous frontrunner when a new bid is placed", async () => {
    // First bidder places a bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Check the refund balance of the first bidder (should be 0 initially)
    const initialRefund = await auctionInstance.refunds(bidder1);
    assert.equal(initialRefund.toString(), "0");
    
    // Second bidder places a higher bid
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    // Check that the refund balance of the first bidder is updated
    const refundAmount = await auctionInstance.refunds(bidder1);
    assert.equal(refundAmount.toString(), web3.utils.toWei("1", "ether"));
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // First bidder places a bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to place a lower bid - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("0.5", "ether") });
      assert.fail("Expected revert not received");
    } catch (error) {
      assert(error.message.includes("revert"), "Expected revert");
    }
  });
});