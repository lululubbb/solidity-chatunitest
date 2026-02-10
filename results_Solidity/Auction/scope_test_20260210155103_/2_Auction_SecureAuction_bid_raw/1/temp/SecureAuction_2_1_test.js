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
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that the current bid and frontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Second bidder places a higher bid
    const secondBid = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBid });

    // Check that the new frontrunner is set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should store refund for previous frontrunner", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Second bidder places a higher bid
    const secondBid = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBid });

    // Check that the refund for the first bidder is stored
    const refund = await auctionInstance.refunds(bidder1);
    
    assert.equal(refund.toString(), firstBid);
  });

  it("should reject a bid that is not higher than current bid", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBid });

    // Second bidder tries to place a lower bid (should fail)
    const secondBid = web3.utils.toWei("0.5", "ether");
    
    try {
      await auctionInstance.bid({ from: bidder2, value: secondBid });
      assert.fail("Should have rejected the bid");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert");
    }
  });
});