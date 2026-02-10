const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auctionInstance;
  const [account1, account2, account3] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auctionInstance = await SecureAuction.new();
  });

  it("should allow the first bid and set currentFrontrunner and currentBid", async () => {
    // First bid should succeed and set initial values
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: account1, value: bidAmount });

    // Check that currentFrontrunner is set to account1
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, account1, "Current frontrunner should be account1");

    // Check that currentBid is set to the bid amount
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toString(), bidAmount, "Current bid should match bid amount");
  });

  it("should allow a higher bid and refund the previous frontrunner", async () => {
    // First bid by account1
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: account1, value: firstBidAmount });

    // Second bid by account2 with higher amount
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: account2, value: secondBidAmount });

    // Check that account1 is now the frontrunner
    const frontrunner = await auctionInstance.currentFrontrunner();
    assert.equal(frontrunner, account2, "Current frontrunner should be account2");

    // Check that account2's bid is currentBid
    const currentBid = await auctionInstance.currentBid();
    assert.equal(currentBid.toString(), secondBidAmount, "Current bid should be second bid amount");

    // Check that account1's refund is set to the first bid amount
    const refund = await auctionInstance.refunds(account1);
    assert.equal(refund.toString(), firstBidAmount, "Account1 should have a refund equal to first bid");
  });

  it("should reject a bid that is not higher than current bid", async () => {
    // First bid by account1
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: account1, value: bidAmount });

    // Try to bid the same amount (should fail)
    try {
      await auctionInstance.bid({ from: account2, value: bidAmount });
      assert.fail("Should have rejected bid with same amount");
    } catch (error) {
      // Expected to fail
      assert.include(error.message, "revert", "Should have reverted due to insufficient bid");
    }
  });
});