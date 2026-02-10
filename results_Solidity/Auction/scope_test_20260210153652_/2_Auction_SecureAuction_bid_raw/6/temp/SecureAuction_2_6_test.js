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

  it("should allow a higher bid and refund the previous frontrunner", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 150 wei
    await auction.bid({ from: bob, value: 150 });

    // Check that Bob is now the frontrunner
    const currentFrontrunner = await auction.currentFrontrunner();
    const currentBid = await auction.currentBid();

    assert.equal(currentFrontrunner, bob, "Bob should be the current frontrunner");
    assert.equal(currentBid, 150, "Current bid should be 150 wei");

    // Check that Alice's refund balance was updated
    const aliceRefund = await auction.refunds(alice);
    assert.equal(aliceRefund, 100, "Alice should have a refund of 100 wei");
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob tries to make a bid that is not higher (90 wei)
    try {
      await auction.bid({ from: bob, value: 90 });
      assert.fail("Should have rejected the bid");
    } catch (error) {
      assert.include(error.message, "revert", "Should have reverted due to insufficient bid");
    }
  });
});