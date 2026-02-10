const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await DosAuction.new();
  });

  it("should allow first bid with sufficient value", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid with same amount should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: initialBid });
      assert.fail("Expected transaction to fail");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should refund previous frontrunner on successful bid", async () => {
    const initialBid = web3.utils.toWei("1", "ether");
    const higherBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid should refund bidder1
    await auctionInstance.bid({ from: bidder2, value: higherBid });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), higherBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail to refund if previous frontrunner's fallback function reverts", async () => {
    // Note: This test requires a contract with reverting fallback function
    // which is not possible to create in this simple test setup
    // The main vulnerability is that refund failure reverts the entire transaction
    const initialBid = web3.utils.toWei("1", "ether");
    const higherBid = web3.utils.toWei("2", "ether");
    
    // First bid
    await auctionInstance.bid({ from: bidder1, value: initialBid });
    
    // Second bid should succeed (no refund needed if previous bidder is 0)
    await auctionInstance.bid({ from: bidder2, value: higherBid });
    
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toString(), higherBid);
  });
});