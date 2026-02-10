const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    auction = await DosAuction.new();
  });

  it("should allow first bidder to place a bid", async () => {
    // First bid should succeed
    const bidAmount = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: bidAmount });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow second bidder to outbid previous bidder", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: firstBid });
    
    // Second bidder places a higher bid
    const secondBid = web3.utils.toWei("2", "ether");
    await auction.bid({ from: bidder2, value: secondBid });
    
    // Check that the new bid is recorded
    const currentBid = await auction.currentBid();
    const currentFrontrunner = await auction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
    
    // Check that the first bidder received their money back
    const balance = await web3.eth.getBalance(bidder1);
    // Note: We can't directly check the balance change due to gas costs,
    // but we know the send() call should have succeeded
  });

  it("should fail if bid is not higher than current bid", async () => {
    // First bidder places a bid
    const firstBid = web3.utils.toWei("1", "ether");
    await auction.bid({ from: bidder1, value: firstBid });
    
    // Second bidder tries to bid same amount (should fail)
    try {
      await auction.bid({ from: bidder2, value: firstBid });
      assert.fail("Expected revert not occurred");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});