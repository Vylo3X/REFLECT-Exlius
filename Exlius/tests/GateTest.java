package games.exlius.launcher;
public class GateTest {
 public static void main(String[] args) {
  if(Gate.current("a","b")||Gate.current("a",null)||Gate.current("a","")||Gate.current("","")||!Gate.current("a","a"))throw new AssertionError();
  System.out.println("Version checks passed");
 }
}
