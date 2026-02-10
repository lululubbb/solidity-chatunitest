const DosAuction = artifacts.require("DosAuction");

contract("DosAuction", (accounts) => {
  let auctionInstance;
  const [owner, bidder1, bidder2] = accounts;

  beforeEach(async () => {
    // Deploy a new instance of DosAuction before each test
    auctionInstance = await DosAuction.new();
  });

  it("should allow the first bid with a valid amount", async () => {
    // The first bid should succeed since there's no current bid
    const bidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: bidAmount });

    // Check that the current bid and frontrunner are set correctly
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), bidAmount);
    assert.equal(currentFrontrunner, bidder1);
  });

  it("should allow a higher bid to replace the current frontrunner", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Check that the current bid and frontrunner are updated
    const currentBid = await auctionInstance.currentBid();
    const currentFrontrunner = await auctionInstance.currentFrontrunner();
    
    assert.equal(currentBid.toString(), secondBidAmount);
    assert.equal(currentFrontrunner, bidder2);
  });

  it("should fail if the bid amount is not higher than current bid", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Second bidder tries to place a lower or equal bid
    const secondBidAmount = web3.utils.toWei("0.5", "ether");
    
    try {
      await auctionInstance.bid({ from: bidder2, value: secondBidAmount });
      assert.fail("Expected revert not received");
    } catch (error) {
      assert.include(error.message, "revert");
    }
  });

  it("should refund the previous frontrunner when a new bid is placed", async () => {
    // First bidder places a bid
    const firstBidAmount = web3.utils.toWei("1", "ether");
    await auctionInstance.bid({ from: bidder1, value: firstBidAmount });

    // Get initial balance of the first bidder
    const initialBalance = await web3.eth.getBalance(bidder1);

    // Second bidder places a higher bid
    const secondBidAmount = web3.utils.toWei("2", "ether");
    await auctionInstance.bid({ from: bidder2, value: secondBidAmount });

    // Get final balance of the first bidder
    const finalBalance = await web3.eth.getBalance(bidder1);

    // The first bidder should have received a refund of their bid
    // Note: This assumes no gas costs for simplicity, but in reality gas would be deducted
    assert.isTrue(web3.utils.toBN(finalBalance).gt(web3.utils.toBN(initialBalance)));
  });
});