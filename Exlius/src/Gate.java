package games.exlius.launcher;

final class Gate {
 static boolean current(String installed,String remote){
  return remote!=null && !remote.isEmpty() && remote.equals(installed);
 }
}
