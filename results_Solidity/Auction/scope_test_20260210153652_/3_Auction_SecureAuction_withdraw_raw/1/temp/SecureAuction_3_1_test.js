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
    // Since we don't have the bid function implemented, 
    // we'll directly manipulate the refunds mapping for testing
    await secureAuction.refunds(bidder1, { value: web3.utils.toWei("1", "ether") });
    
    // Get initial balance
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Call withdraw function
    await secureAuction.withdraw({ from: bidder1 });
    
    // Check that the refund was sent and balance increased
    const finalBalance = await web3.eth.getBalance(bidder1);
    const balanceDifference = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    
    // The balance should have increased by 1 ether
    assert.isTrue(balanceDifference.gt(web3.utils.toBN(web3.utils.toWei("0.9", "ether"))));
  });

  it("should set refund to zero after withdrawal", async () => {
    // Set a refund amount
    await secureAuction.refunds(bidder2, { value: web3.utils.toWei("0.5", "ether") });
    
    // Withdraw the refund
    await secureAuction.withdraw({ from: bidder2 });
    
    // Check that the refund is now zero
    const remainingRefund = await secureAuction.refunds(bidder2);
    assert.equal(remainingRefund.toString(), "0");
  });
});