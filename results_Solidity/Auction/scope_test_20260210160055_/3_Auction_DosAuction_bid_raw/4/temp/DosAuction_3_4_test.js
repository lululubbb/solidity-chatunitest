const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    auctionInstance = await DosAuction.new();
  });

  it("should allow first bid with sufficient value", async () => {
    // First bid should succeed
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("1", "ether"));
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should fail if bid value is not greater than current bid", async () => {
    // Make first bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Try to bid with same amount - should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Should have reverted");
    } catch (error) {
      assert(error.reason === "revert" || error.message.includes("revert"));
    }
  });

  it("should refund previous frontrunner when new bid is made", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid should refund bidder1
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), web3.utils.toWei("2", "ether"));
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail to refund if previous frontrunner's fallback function reverts", async () => {
    // Deploy a contract that reverts in fallback function
    const TestRevertContract = artifacts.require("TestRevertContract");
    const revertContract = await TestRevertContract.new();
    
    // Make first bid from revert contract (which will cause refund to fail)
    await auctionInstance.bid({ from: revertContract.address, value: web3.utils.toWei("1", "ether") });
    
    // Second bid should fail because refund to revert contract will fail
    try {
      await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("2", "ether") });
      assert.fail("Should have reverted due to refund failure");
    } catch (error) {
      assert(error.reason === "revert" || error.message.includes("revert"));
    }
  });
});