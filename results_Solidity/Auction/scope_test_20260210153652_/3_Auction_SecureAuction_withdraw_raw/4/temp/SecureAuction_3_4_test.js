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
    // Since we can't directly call the bid function, we'll simulate a refund by 
    // sending ETH to the contract and then calling withdraw
    const refundAmount = web3.utils.toWei("1", "ether");
    
    // Send ETH to the contract to simulate a refund
    await web3.eth.sendTransaction({
      from: owner,
      to: secureAuction.address,
      value: refundAmount
    });
    
    // Set up a refund for bidder1
    await secureAuction.setRefund(bidder1, refundAmount, { from: owner });
    
    // Get initial balance
    const initialBalance = await web3.eth.getBalance(bidder1);
    
    // Call withdraw function
    await secureAuction.withdraw({ from: bidder1 });
    
    // Check that the refund was sent
    const finalBalance = await web3.eth.getBalance(bidder1);
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    
    // The difference should be approximately equal to the refund amount
    assert.isTrue(balanceDiff.gt(web3.utils.toBN(refundAmount)));
  });

  it("should not allow withdrawal of zero refund", async () => {
    // Call withdraw when there's no refund
    const initialBalance = await web3.eth.getBalance(bidder1);
    await secureAuction.withdraw({ from: bidder1 });
    const finalBalance = await web3.eth.getBalance(bidder1);
    
    // Balance should not change since there was no refund
    assert.equal(initialBalance, finalBalance);
  });
});