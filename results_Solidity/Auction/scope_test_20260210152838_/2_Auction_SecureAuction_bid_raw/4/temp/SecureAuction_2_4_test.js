const SecureAuction = artifacts.require("SecureAuction");

contract("SecureAuction", (accounts) => {
  let auction;
  const [alice, bob, charlie] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of the SecureAuction contract before each test
    auction = await SecureAuction.new();
  });

  it("should allow the first bid and set the current frontrunner", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Check that Alice is now the current frontrunner
    const currentFrontrunner = await auction.currentFrontrunner();
    const currentBid = await auction.currentBid();

    assert.equal(currentFrontrunner, alice, "Alice should be the current frontrunner");
    assert.equal(currentBid, 100, "Current bid should be 100 wei");
  });

  it("should allow a higher bid and refund the previous frontrunner", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob makes a higher bid of 200 wei
    await auction.bid({ from: bob, value: 200 });

    // Check that Bob is now the current frontrunner
    const currentFrontrunner = await auction.currentFrontrunner();
    const currentBid = await auction.currentBid();

    assert.equal(currentFrontrunner, bob, "Bob should be the current frontrunner");
    assert.equal(currentBid, 200, "Current bid should be 200 wei");

    // Check that Alice's refund balance is updated (100 wei)
    const aliceRefund = await auction.refunds(alice);
    assert.equal(aliceRefund, 100, "Alice should have a refund of 100 wei");
  });

  it("should reject a bid that is not higher than the current bid", async () => {
    // Alice makes the first bid of 100 wei
    await auction.bid({ from: alice, value: 100 });

    // Bob tries to make a bid that is not higher (90 wei)
    try {
      await auction.bid({ from: bob, value: 90 });
      assert.fail("Bid should have been rejected");
    } catch (error) {
      // Expected to fail due to require statement
      assert.isTrue(error.message.includes("revert"));
    }
  });
});