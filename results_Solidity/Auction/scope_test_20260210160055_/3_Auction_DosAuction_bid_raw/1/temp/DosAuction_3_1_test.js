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

  it("should revert if bid value is not greater than current bid", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid with same value should fail
    try {
      await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("1", "ether") });
      assert.fail("Should have reverted");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should refund previous frontrunner on successful bid", async () => {
    // First bid
    await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("1", "ether") });
    
    // Second bid should refund bidder1
    const initialBalance = await web3.eth.getBalance(bidder1);
    await auctionInstance.bid({ from: bidder2, value: web3.utils.toWei("2", "ether") });
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // bidder1 should have received refund of 1 ether
    assert.isTrue(BigInt(finalBalance) > BigInt(initialBalance));
  });

  it("should fail to refund if previous frontrunner's fallback function reverts", async () => {
    // Deploy a contract that reverts in fallback function
    const TestRevertingContract = artifacts.require("TestRevertingContract");
    const revertingContract = await TestRevertingContract.new();
    
    // First bid from reverting contract (this will set it as frontrunner)
    await auctionInstance.bid({ from: revertingContract.address, value: web3.utils.toWei("1", "ether") });
    
    // Second bid should fail because refund to reverting contract will fail
    try {
      await auctionInstance.bid({ from: bidder1, value: web3.utils.toWei("2", "ether") });
      assert.fail("Should have reverted due to failed refund");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });
});