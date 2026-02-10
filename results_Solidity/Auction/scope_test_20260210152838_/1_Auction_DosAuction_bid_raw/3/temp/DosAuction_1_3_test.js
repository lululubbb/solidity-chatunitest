const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let dosAuction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    dosAuction = await DosAuction.new();
  });

  it("should allow the first bidder to place a bid", async () => {
    // The first bid should succeed since currentBid is 0 by default
    const bidAmount = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: bidAmount });
    
    // Check that the bid was recorded correctly
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBidAmount });
    
    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: secondBidAmount });
    
    // Check that the second bidder is now the frontrunner
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if the bid is not higher than the current bid", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBidAmount });
    
    // Second bidder tries to place a lower bid
    const secondBidAmount = web3.utils.toWei("0.5", "ether");
    
    try {
      await dosAuction.bid({ from: bidder2, value: secondBidAmount });
      assert.fail("Should have thrown an error");
    } catch (error) {
      // Expect the transaction to fail due to require statement
      assert.include(error.message, "revert");
    }
  });

  it("should refund the previous frontrunner when a new bid is placed", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBidAmount });
    
    // Get initial balance of first bidder
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: secondBidAmount });
    
    // Get final balance of first bidder (should be higher due to refund)
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // The balance should have increased by the amount of the previous bid
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    assert.isTrue(balanceDiff.gte(web3.utils.toBN(firstBidAmount)));
  });
});