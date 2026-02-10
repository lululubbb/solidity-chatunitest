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
    
    private static final String OWNER = "0x1234567890123456789012345678901234567890";
    private static final String BIDDER1 = "0x1111111111111111111111111111111