package club.monkey.drive.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.*;
public class LinkedUnitsTest {
 @Test public void savedUnitsSurviveRoundTripAndAccountsAreIsolated()throws Exception{
  List<LinkedUnits.Link> units=List.of(new LinkedUnits.Link(-1001234567890L,"Monkey Series"),new LinkedUnits.Link(-1009876543210L,"Documentos"));
  assertEquals(units,new ArrayList<>(LinkedUnits.decode(LinkedUnits.encode(units)).values()));
  assertNotEquals(LinkedUnits.slot(10),LinkedUnits.slot(11));assertTrue(LinkedUnits.decode(null).isEmpty());
 }
 @Test public void rejectsDuplicateAndInvalidIds()throws Exception{
  LinkedUnits.Link a=new LinkedUnits.Link(-100123L,"A");
  assertThrows(org.json.JSONException.class,()->LinkedUnits.encode(List.of(a,a)));
  assertThrows(org.json.JSONException.class,()->LinkedUnits.encode(List.of(new LinkedUnits.Link(1,"A"))));
 }
}
