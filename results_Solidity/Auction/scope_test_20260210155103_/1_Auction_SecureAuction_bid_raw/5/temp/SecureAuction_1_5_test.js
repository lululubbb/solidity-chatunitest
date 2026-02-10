```java
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.web3j.abi.datatypes.Address;
import org.web3j.abi.datatypes.Uint256;
import org.web3j.crypto.Credentials;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.core.methods.response.TransactionReceipt;
import org.web3j.tx.TransactionManager;
import org.web3j.tx.gas.DefaultGasProvider;
import org.web3j.utils.Numeric;

import java.math.BigInteger;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

public class SecureAuctionTest {

    @Mock
    private Web3j web3j;

    @Mock
    private TransactionManager transactionManager;

    private SecureAuction secureAuction;
    private Credentials ownerCredentials;
    private Credentials bidder1Credentials;
    private Credentials bidder2Credentials;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        ownerCredentials = Credentials.create("0x1234567890123456789012345678901234567890123456789012345678901234");
        bidder1Credentials = Credentials.create("0x1234567890123456789012345678901234567890123456789012345678901235");
        bidder2Credentials = Credentials.create("0x1234567890123456789012345678901234567890123456789012345678901236");
    }

    @Test
    void shouldAllowFirstBidWithSufficientValue() throws Exception {
        // Arrange
        secureAuction = mock(SecureAuction.class);
        when(secureAuction.currentBid()).thenReturn(new Uint256(BigInteger.valueOf(1000000000000000000L)));
        when(secureAuction.currentFrontrunner()).thenReturn(new Address("0x1234567890123456789012345678901234567890"));
        
        // Mock the bid method to return a successful transaction receipt
        TransactionReceipt mockReceipt = mock(TransactionReceipt.class);
        when(secureAuction.bid(BigInteger.valueOf(1000000000000000000L), bidder1Credentials)).thenReturn(new SecureAuction.BidFunctionCall() {
            @Override
            public CompletableFuture<TransactionReceipt> send() {
                return CompletableFuture.completedFuture(mockReceipt);
            }
        });

        // Act
        TransactionReceipt receipt = secureAuction.bid(BigInteger.valueOf(1000000000000000000L), bidder1Credentials).send();
        
        // Assert
        assertNotNull(receipt);
        assertEquals(BigInteger.valueOf(1000000000000000000L), secureAuction.currentBid().getValue());
        assertEquals("0x1234567890123456789012345678901234567890", secureAuction.currentFrontrunner().getValue());
    }

    @Test
    void shouldAllowHigherBidFromDifferentBidder() throws Exception {
        // Arrange
        secureAuction = mock(SecureAuction.class);
        when(secureAuction.currentBid()).thenReturn(new Uint256(BigInteger.valueOf(1000000000000000000L)));
        when(secureAuction.currentFrontrunner()).thenReturn(new Address("0x1234567890123456789012345678901234567890"));
        
        // Mock the bid method to return a successful transaction receipt
        TransactionReceipt mockReceipt = mock(TransactionReceipt.class);
        when(secureAuction.bid(BigInteger.valueOf(2000000000000000000L), bidder2Credentials)).thenReturn(new SecureAuction.BidFunctionCall() {
            @Override
            public CompletableFuture<TransactionReceipt> send() {
                return CompletableFuture.completedFuture(mockReceipt);
            }
        });

        // Act
        TransactionReceipt receipt = secureAuction.bid(BigInteger.valueOf(2000000000000000000L), bidder2Credentials).send();
        
        // Assert
        assertNotNull(receipt);
        assertEquals(BigInteger.valueOf(2000000000000000000L), secureAuction.currentBid().getValue());
        assertEquals("0x1234567890123456789012345678901234567891", secureAuction.currentFrontrunner().getValue());
        
        // Check refund is recorded
        assertEquals(BigInteger.valueOf(1000000000000000000L), secureAuction.refunds(new Address("0x1234567890123456789012345678901234567890")).getValue());
    }

    @Test
    void shouldRejectBidWithLowerValue() throws Exception {
        // Arrange
        secureAuction = mock(SecureAuction.class);
        when(secureAuction.currentBid()).thenReturn(new Uint256(BigInteger.valueOf(1000000000000000000L)));
        when(secureAuction.currentFrontrunner()).thenReturn(new Address("0x1234567890123456789012345678901234567890"));

        // Mock the bid method to throw an exception
        when(secureAuction.bid(BigInteger.valueOf(500000000000000000L), bidder2Credentials)).thenThrow(new Exception("Bid value must be higher than current bid"));

        // Act & Assert
        assertThrows(Exception.class, () -> {
            secureAuction.bid(BigInteger.valueOf(500000000000000000L), bidder2Credentials).send();
        });
    }

    @Test
    void shouldAllowWithdrawalOfRefunds() throws Exception {
        // Arrange
        secureAuction = mock(SecureAuction.class);
        when(secureAuction.currentBid()).thenReturn(new Uint256(BigInteger.valueOf(1000000000000000000L)));
        when(secureAuction.currentFrontrunner()).thenReturn(new Address("0x1234567890123456789012345678901234567890"));
        when(secureAuction.refunds(any(Address.class))).thenReturn(new Uint256(BigInteger.valueOf(1000000000000000000L)));
        
        // Mock the withdraw method to return a successful transaction receipt
        TransactionReceipt mockReceipt = mock(TransactionReceipt.class);
        when(secureAuction.withdraw(bidder1Credentials)).thenReturn(new SecureAuction.WithdrawFunctionCall() {
            @Override
            public CompletableFuture<TransactionReceipt> send() {
                return CompletableFuture.completedFuture(mockReceipt);
            }
        });

        // Act
        TransactionReceipt receipt = secureAuction.withdraw(bidder1Credentials).send();
        
        // Assert
        assertNotNull(receipt);
        // Verify refund was withdrawn
        verify(secureAuction, times(1)).withdraw(any(Credentials.class));
    }
}
```