```java
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import java.math.BigInteger;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

public class SecureAuctionTest {

    @Mock
    private SecureAuction auctionInstance;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
    }

    @Test
    void shouldAllowFirstBidWithValidAmount() throws Exception {
        // Mock the contract instance
        when(auctionInstance.currentBid()).thenReturn(BigInteger.ZERO);
        when(auctionInstance.currentFrontrunner()).thenReturn("0x0000000000000000000000000000000