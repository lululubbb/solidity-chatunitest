const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auction = await SecureAuction.new();
  });

  it("should allow first bid with valid amount", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auction.bid({ from: bidder1, value: initialBid });
    
    // Check that currentBid and currentFrontrunner are set correctly
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow higher bid from different bidder", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auction.bid({ from: bidder1, value: firstBid });
    
    // Second bid should succeed and refund previous bidder
    await auction.bid({ from: bidder2, value: secondBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that refund was recorded for previous bidder
    const refund = await auction.refunds(bidder1);
    assert.equal(refund.toString(), firstBid);
  });

  it("should reject bid with lower amount", async () => {
    const firstBid = web3.utils.toWei("2", "ether");
    const lowerBid = web3.utils.toWei("1", "ether");
    
    // First bid
    await auction.bid({ from: bidder1, value: firstBid });
    
    // Second bid with lower amount should fail
    try {
      await auction.bid({ from: bidder2, value: lowerBid });
      assert.fail("Bid with lower amount should have been rejected");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should allow withdrawal of refund", async () => {
    const firstBid = web3.utils.toWei("1", "ether");
    const secondBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auction.bid({ from: bidder1, value: firstBid });
    
    // Second bid to trigger refund
    await auction.bid({ from: bidder2, value: secondBid });
    
    // Withdraw refund
    const initialBalance = await web3.eth.getBalance(bidder1);
    await auction.withdraw({ from: bidder1 });
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // Check that refund was received
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    assert.isTrue(balanceDiff.gt(web3.utils.toBN("0")));
  });
});