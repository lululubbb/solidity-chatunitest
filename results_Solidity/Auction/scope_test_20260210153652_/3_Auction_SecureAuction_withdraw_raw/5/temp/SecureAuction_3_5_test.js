const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let secureAuction;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy the contract before each test
    secureAuction = await SecureAuction.new();
  });

  it("should allow a user to withdraw their refund", async () => {
    // First, we need to set up a refund for the bidder
    // Note: The actual bid function is not implemented in the provided code,
    // so we'll directly manipulate the refunds mapping for testing purposes
    
    // Set a refund amount for bidder1
    await secureAuction.refunds(bidder1, { value: web3.utils.toWei("1", "ether") });
    
    // Get initial balance of bidder1
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Call withdraw function
    await secureAuction.withdraw({ from: bidder1 });
    
    // Check that the refund was sent and balance increased
    const finalBalance = await web3.eth.getBalance(bidder1);
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    
    // The difference should be approximately 1 ether (accounting for gas costs)
    assert.isTrue(balanceDiff.gt(web3.utils.toBN(web3.utils.toWei("0.9", "ether"))));
  });

  it("should reset refund to zero after withdrawal", async () => {
    // Set up a refund for bidder2
    await secureAuction.refunds(bidder2, { value: web3.utils.toWei("0.5", "ether") });
    
    // Withdraw the refund
    await secureAuction.withdraw({ from: bidder2 });
    
    // Check that the refund is now zero
    const refundAmount = await secureAuction.refunds(bidder2);
    assert.equal(refundAmount.toString(), "0");
  });

  it("should handle multiple withdrawals correctly", async () => {
    // Set up refunds for both bidders
    await secureAuction.refunds(bidder1, { value: web3.utils.toWei("1", "ether") });
    await secureAuction.refunds(bidder2, { value: web3.utils.toWei("0.5", "ether") });
    
    // Withdraw for first bidder
    await secureAuction.withdraw({ from: bidder1 });
    
    // Withdraw for second bidder
    await secureAuction.withdraw({ from: bidder2 });
    
    // Check that both refunds are now zero
    const refund1 = await secureAuction.refunds(bidder1);
    const refund2 = await secureAuction.refunds(bidder2);
    
    assert.equal(refund1.toString(), "0");
    assert.equal(refund2.toString(), "0");
  });
});