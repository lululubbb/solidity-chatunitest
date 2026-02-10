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
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that currentBid and currentFrontrunner are updated correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check that currentBid and currentFrontrunner are updated correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();

    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);

    // Check that the first bidder's refund is updated
    const refund = await auctionInstance.refunds(bidder1);
    assert.equal(refund.toString(), firstBidAmount);
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // First bidder places a bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Second bidder tries to place a lower bid
    const lowerBidAmount = web3.utils.toWei("0.5", "ether");
    
    try {
      await auctionInstance.bid({ from: bidder2, value: lowerBidAmount });
      assert.fail("Should have reverted due to insufficient bid amount");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });

  it("should allow withdrawal of refunds", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder places a higher bid, triggering refund for first bidder
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check initial refund balance
    const initialRefund = await auctionInstance.refunds(bidder1);
    assert.equal(initialRefund.toString(), firstBidAmount);

    // Withdraw the refund
    await auctionInstance.withdraw({ from: bidder1 });

    // Check that refund is now zero
    const finalRefund = await auctionInstance.refunds(bidder1);
    assert.equal(finalRefund.toString(), "0");
  });
});