# A window that behaves like Path of Exile 2 in what the overlay needs: its
# title, a borderless full screen, and copying the item with Ctrl + C.
param([string]$Picture, [string]$Item, [string]$Log)

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public static class Display {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
    public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
    public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels;
    public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
    public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
  }
  [DllImport("user32.dll")] static extern bool EnumDisplaySettings(string device, int mode, ref DEVMODE result);
  [DllImport("user32.dll")] static extern int ChangeDisplaySettings(ref DEVMODE mode, int flags);

  public static int Resize(int width, int height) {
    DEVMODE mode = new DEVMODE();
    mode.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    EnumDisplaySettings(null, -1, ref mode);
    mode.dmPelsWidth = width;
    mode.dmPelsHeight = height;
    mode.dmFields = 0x80000 | 0x100000;
    return ChangeDisplaySettings(ref mode, 0);
  }
}

public class Game : Form {
  readonly Image picture;
  readonly string item, log;

  public Game(string picturePath, string itemPath, string logPath) {
    picture = Image.FromFile(picturePath);
    item = File.ReadAllText(itemPath, Encoding.UTF8);
    log = logPath;
    Text = "Path of Exile 2";
    FormBorderStyle = FormBorderStyle.None;
    StartPosition = FormStartPosition.Manual;
    Bounds = Screen.PrimaryScreen.Bounds;
    KeyPreview = true;
  }

  void Write(string line) { File.AppendAllText(log, line + "\n", Encoding.UTF8); }

  protected override void OnShown(EventArgs e) {
    base.OnShown(e);
    Activate();
    Write("ready " + Width + "x" + Height);
  }

  protected override void OnPaint(PaintEventArgs e) {
    e.Graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
    // As in the game, the height sets the scale.
    int width = picture.Width * Height / picture.Height;
    e.Graphics.DrawImage(picture, (Width - width) / 2, 0, width, Height);
  }

  protected override void OnKeyDown(KeyEventArgs e) {
    if (e.KeyData == (Keys.Control | Keys.C)) { Clipboard.SetText(item); Write("copy"); }
    else if (e.KeyData == (Keys.Control | Keys.V)) Write("paste " + Clipboard.GetText());
    else if (e.KeyCode == Keys.Enter) Write("enter");
    base.OnKeyDown(e);
  }
}
"@

[Display]::Resize(1920, 1080) | Out-Null
[System.Windows.Forms.Application]::Run((New-Object Game $Picture, $Item, $Log))
