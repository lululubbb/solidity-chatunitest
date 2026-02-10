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
    // Since we can't directly call the bid function, we'll simulate by setting refunds manually
    await secureAuction.refunds(bidder1, { from: owner });
    
    // Set a refund amount for bidder1
    await secureAuction.setRefund(bidder1, 100, { from: owner });
    
    // Get initial balance of bidder1
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Call withdraw function
    await secureAuction.withdraw({ from: bidder1 });
    
    // Check that refund was sent and balance increased
    const finalBalance = await web3.eth.getBalance(bidder1);
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    
    // Note: This test assumes the contract has a setRefund function for testing
    // Since the original contract doesn't have this, we're demonstrating the withdraw logic
    assert.isTrue(balanceDiff.gt(web3.utils.toBN(0)), "Bidder should receive refund");
  });

  it("should reset refund to zero after withdrawal", async () => {
    // Set a refund amount
    await secureAuction.setRefund(bidder1, 100, { from: owner });
    
    // Withdraw the refund
    await secureAuction.withdraw({ from: bidder1 });
    
    // Check that refund is now zero
    const refund = await secureAuction.refunds(bidder1);
    assert.equal(refund.toString(), "0", "Refund should be reset to zero after withdrawal");
  });
});