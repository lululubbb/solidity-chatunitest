const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auction;
  const [alice, bob, charlie] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of SecureAuction before each test
    auction = await SecureAuction.new();
  });

  it("should allow the first bid and set the current bidder", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Check that Alice is now the frontrunner
    const frontrunner = await auction.currentFrontrunner();
    const bidAmount = await auction.currentBid();

    assert.equal(frontrunner, alice, "Alice should be the current frontrunner");
    assert.equal(bidAmount.toNumber(), 100, "Bid amount should be 100");
  });

  it("should allow a higher bid and refund the previous bidder", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 150 wei
    await auction.bid({ from: bob, value: 150 });

    // Check that Bob is now the frontrunner
    const frontrunner = await auction.currentFrontrunner();
    const bidAmount = await auction.currentBid();

    assert.equal(frontrunner, bob, "Bob should be the current frontrunner");
    assert.equal(bidAmount.toNumber(), 150, "Bid amount should be 150");

    // Check that Alice's refund was updated
    const aliceRefund = await auction.refunds(alice);
    assert.equal(aliceRefund.toNumber(), 100, "Alice should have a refund of 100");
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob tries to bid 50 wei (lower than current bid)
    try {
      await auction.bid({ from: bob, value: 50 });
      assert.fail("Should have rejected the bid");
    } catch (error) {
      assert.include(error.message, "revert", "Should have reverted due to insufficient bid");
    }
  });

  it("should allow withdrawal of refunds", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 150 wei
    await auction.bid({ from: bob, value: 150 });

    // Bob attempts to withdraw his refund (should be 0 since he is the current bidder)
    const initialBalance = await web3.eth.getBalance(bob);
    await auction.withdraw({ from: bob });
    const finalBalance = await web3.eth.getBalance(bob);

    // Bob's balance should not change since he has no refund
    assert.equal(initialBalance, finalBalance, "Bob should have no refund to withdraw");

    // Alice withdraws her refund
    const aliceInitialBalance = await web3.eth.getBalance(alice);
    await auction.withdraw({ from: alice });
    const aliceFinalBalance = await web3.eth.getBalance(alice);

    // Alice should receive her refund of 100 wei
    assert.equal(
      BigInt(aliceFinalBalance) - BigInt(aliceInitialBalance),
      100,
      "Alice should receive her refund of 100 wei"
    );
  });
});