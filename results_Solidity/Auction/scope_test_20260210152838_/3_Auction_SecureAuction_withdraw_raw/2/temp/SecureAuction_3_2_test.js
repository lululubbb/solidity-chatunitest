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
    // Since we can't directly call the bid function in this test,
    // we'll simulate the state by directly setting a refund value
    await secureAuction.refunds(bidder1, { value: web3.utils.toWei('1', 'ether') });
    
    // Get initial balance
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Call withdraw function
    await secureAuction.withdraw({ from: bidder1 });
    
    // Get final balance
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // Check that the refund was sent (balance should increase)
    // Note: This is a simplified check; actual gas costs will affect the exact amount
    assert.isTrue(BigInt(finalBalance) > BigInt(initialBalance));
  });

  it("should reset refund to zero after withdrawal", async () => {
    // Set up a refund
    await secureAuction.refunds(bidder2, { value: web3.utils.toWei('0.5', 'ether') });
    
    // Withdraw the refund
    await secureAuction.withdraw({ from: bidder2 });
    
    // Check that refund is now zero
    const refundAmount = await secureAuction.refunds(bidder2);
    assert.equal(refundAmount.toString(), '0');
  });
});