param([Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference='Stop'
Add-Type -OutputAssembly $OutputPath -OutputType ConsoleApplication -TypeDefinition @'
public static class SyntheticSpeech {
  public static int Main(string[] args) {
    using (var reader = new System.IO.BinaryReader(System.Console.OpenStandardInput())) {
      if (new string(reader.ReadChars(4)) != "RIFF") return 2;
      int size = reader.ReadInt32();
      if (size < 3236 || size > 9600036 || reader.ReadBytes(size).Length != size) return 3;
      System.Console.WriteLine("Synthetic local transcript");
      return 0;
    }
  }
}
'@
