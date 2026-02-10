const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auction;
  const [alice, bob, charlie] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auction = await SecureAuction.new();
  });

  it("should allow the first bid and set the current frontrunner", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Check that Alice is now the frontrunner
    const currentFrontrunner = await auction.currentFrontrunner();
    const currentBid = await auction.currentBid();

    assert.equal(currentFrontrunner, alice, "Alice should be the current frontrunner");
    assert.equal(currentBid, 100, "Current bid should be 100 wei");
  });

  it("should refund the previous frontrunner when a higher bid is made", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 200 wei
    await auction.bid({ from: bob, value: 200 });

    // Check that Alice's refund is set to 100 wei
    const aliceRefund = await auction.refunds(alice);
    assert.equal(aliceRefund, 100, "Alice should have a refund of 100 wei");

    // Check that Bob is now the frontrunner with 200 wei bid
    const currentFrontrunner = await auction.currentFrontrunner();
    const currentBid = await auction.currentBid();
    assert.equal(currentFrontrunner, bob, "Bob should be the current frontrunner");
    assert.equal(currentBid, 200, "Current bid should be 200 wei");
  });

  it("should reject bids that are not higher than the current bid", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Try to make a bid that is not higher (90 wei)
    try {
      await auction.bid({ from: bob, value: 90 });
      assert.fail("Should have rejected the bid");
    } catch (error) {
      assert.include(error.message, "revert", "Should revert on invalid bid");
    }
  });

  it("should allow withdrawal of refunds", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 200 wei, triggering refund for Alice
    await auction.bid({ from: bob, value: 200 });

    // Check initial balance of Alice
    const initialBalance = await web3.eth.getBalance(alice);

    // Withdraw Alice's refund
    await auction.withdraw({ from: alice });

    // Check that Alice's balance increased by 100 wei (refund)
    const finalBalance = await web3.eth.getBalance(alice);
    const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
    assert.equal(balanceDiff.toString(), "100", "Alice should receive her refund of 100 wei");
  });
});