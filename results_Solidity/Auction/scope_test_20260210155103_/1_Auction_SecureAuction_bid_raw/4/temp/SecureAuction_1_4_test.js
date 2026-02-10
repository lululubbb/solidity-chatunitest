```java
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.mockito.Mockito;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

import java.math.BigInteger;
import java.lang.reflect.Method;

public class SecureAuctionTest {
    
    private SecureAuction auctionInstance;
    private static final String OWNER = "0x1234567890123456789012345678901234567890";
    private static final String BIDDER1 = "0x1111111111111111111111111111111