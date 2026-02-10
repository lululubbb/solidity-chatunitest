const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let dosAuction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    dosAuction = await DosAuction.new();
  });

  it("should allow first bid with sufficient value", async () => {
    // First bid should succeed
    const initialBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: initialBid });
    
    // Check that currentBid and currentFrontrunner are updated
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), initialBid);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow subsequent bid with higher value", async () => {
    // First bid
    const firstBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBid });
    
    // Second bid with higher value
    const secondBid = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: secondBid });
    
    // Check that the previous bidder is refunded and new frontrunner is set
    const currentBid = await dosAuction.currentBid();
    const currentFrontrunner = await dosAuction.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBid);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // First bid
    const firstBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBid });
    
    // Try to bid with lower value
    const lowerBid = web3.utils.toWei("0.5", "ether");
    try {
      await dosAuction.bid({ from: bidder2, value: lowerBid });
      assert.fail("Bid should have failed");
    } catch (error) {
      // Expected to fail
      assert.ok(error.message.includes("revert"));
    }
  });

  it("should refund previous frontrunner when new bid is made", async () => {
    // First bid
    const firstBid = web3.utils.toWei("1", "ether");
    await dosAuction.bid({ from: bidder1, value: firstBid });
    
    // Get initial balance of first bidder
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Second bid with higher value
    const secondBid = web3.utils.toWei("2", "ether");
    await dosAuction.bid({ from: bidder2, value: secondBid });
    
    // Get final balance of first bidder (should be refunded)
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // Balance should be higher due to refund
    assert.isTrue(BigInt(finalBalance) > BigInt(initialBalance));
  });
});